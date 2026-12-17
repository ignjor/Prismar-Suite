-- PRISMAR SUITE · Optimización del Dashboard financiero y módulo de gastos
-- -----------------------------------------------------------------------------
-- Migración persistente: índices de apoyo, tabla public.gastos con RLS y RPC
-- del Dashboard (dashboard_resumen, dashboard_ultimos_pedidos y
-- dashboard_gastos_mes). Mantener alineada con
-- supabase/snippets/optimizacion_dashboard.sql y con supabase/schema/.
-- Requiere: 01_users.sql, 07_pedidos.sql, 08_pedido_items.sql, 09_cuentas_bancarias.sql, 10_pagos.sql

begin;

-- Índices de apoyo al Dashboard ---------------------------------------------------

-- Dashboard: filtros por fecha de creación y paginación keyset de Últimos pedidos.
create index pedidos_created_at_id_idx
  on public.pedidos (created_at desc, id desc);

-- Dashboard: pagos por rango de fecha_pago (actividad mensual, variación y por cuenta).
create index pagos_fecha_pago_idx
  on public.pagos (fecha_pago);

-- Tabla public.gastos -------------------------------------------------------------

create table public.gastos (
  id uuid not null default gen_random_uuid(),
  cuenta_bancaria_id uuid,
  monto numeric not null,
  fecha_cargo date not null default ((now() at time zone 'America/Santiago')::date),
  motivo text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint gastos_pkey primary key (id),
  constraint gastos_cuenta_bancaria_id_fkey
    foreign key (cuenta_bancaria_id) references public.cuentas_bancarias (id)
    on delete set null,
  constraint gastos_monto_check check (
    monto > 0
    and monto = trunc(monto)
    and monto <= 999999999999
  ),
  constraint gastos_motivo_check check (
    char_length(motivo) between 1 and 200
    and motivo = btrim(motivo)
    and btrim(motivo) <> ''
  )
);

comment on table public.gastos is
  'Cargos o gastos realizados por el negocio. Son movimientos independientes de pedidos y pagos.';

comment on column public.gastos.cuenta_bancaria_id is
  'Cuenta bancaria asociada al gasto, opcional e informativa. ON DELETE SET NULL conserva el gasto histórico si la cuenta se elimina.';

comment on column public.gastos.monto is
  'Importe del gasto en pesos chilenos enteros, mayor que cero y de hasta 12 dígitos (equivalente a numeric(12,0)).';

comment on column public.gastos.fecha_cargo is
  'Fecha calendario del cargo (DATE, sin hora). El valor predeterminado usa America/Santiago.';

comment on column public.gastos.motivo is
  'Descripción del gasto (1–200 caracteres, sin espacios externos ni contenido solo de espacios).';

-- Índices respaldados por las consultas reales -----------------------------------
-- cuenta_bancaria_id: integridad de la FK ON DELETE SET NULL y filtros por cuenta.
-- fecha_cargo: filtro mensual y orden descendente estable de Gastos del mes.

create index gastos_cuenta_bancaria_id_idx
  on public.gastos (cuenta_bancaria_id);

create index gastos_fecha_cargo_idx
  on public.gastos (fecha_cargo desc, created_at desc, id desc);

-- Normalización y validaciones ---------------------------------------------------

create function public.normalize_gastos_datos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.motivo := pg_catalog.btrim(coalesce(new.motivo, ''));

  if new.motivo = '' then
    raise exception 'El motivo del gasto es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(new.motivo) > 200 then
    raise exception 'El motivo del gasto admite como máximo 200 caracteres.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.normalize_gastos_datos() is
  'Normaliza public.gastos.motivo: elimina espacios externos y exige entre 1 y 200 caracteres.';

create trigger gastos_normalize_datos
  before insert or update of motivo on public.gastos
  for each row
  execute function public.normalize_gastos_datos();

revoke all on function public.normalize_gastos_datos() from public;
revoke all on function public.normalize_gastos_datos() from anon;

-- Fechas -------------------------------------------------------------------------

create function public.set_gastos_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_gastos_timestamps() is
  'Mantiene created_at y updated_at de public.gastos sin confiar en el cliente.';

create trigger gastos_set_timestamps
  before insert or update on public.gastos
  for each row
  execute function public.set_gastos_timestamps();

revoke all on function public.set_gastos_timestamps() from public;
revoke all on function public.set_gastos_timestamps() from anon;

-- RLS y privilegios --------------------------------------------------------------

alter table public.gastos enable row level security;

revoke all on public.gastos from public;
revoke all on public.gastos from anon;
revoke all on public.gastos from authenticated;
grant select, insert, update, delete on public.gastos to authenticated;

create policy "gastos_select_admins_managers"
  on public.gastos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_insert_admins_managers"
  on public.gastos
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_update_admins_managers"
  on public.gastos
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_delete_admins_managers"
  on public.gastos
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

-- RPC del Dashboard ---------------------------------------------------------------

create function public.dashboard_resumen(p_mes text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_mes text := pg_catalog.btrim(coalesce(p_mes, ''));
  v_inicio_mes date;
  v_fin_mes date;
  v_inicio_ts timestamptz;
  v_fin_ts timestamptz;
  v_inicio_5meses date;
  v_inicio_5meses_ts timestamptz;
  v_inicio_anterior date;
  v_pagos numeric;
  v_pagos_anterior numeric;
  v_pedidos bigint;
  v_valor numeric;
  v_variacion numeric;
  v_saldo_mes numeric;
  v_saldo_anteriores numeric;
  v_meses jsonb;
  v_pagos_por_cuenta jsonb;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar el dashboard.'
      using errcode = '42501';
  end if;

  if v_mes !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'El mes debe tener formato YYYY-MM.'
      using errcode = '22023';
  end if;

  v_inicio_mes := (v_mes || '-01')::date;
  v_fin_mes := (v_inicio_mes + interval '1 month')::date;
  v_inicio_ts := v_inicio_mes::timestamp at time zone 'America/Santiago';
  v_fin_ts := v_fin_mes::timestamp at time zone 'America/Santiago';
  v_inicio_5meses := (v_inicio_mes - interval '4 months')::date;
  v_inicio_5meses_ts := v_inicio_5meses::timestamp at time zone 'America/Santiago';
  v_inicio_anterior := (v_inicio_mes - interval '1 month')::date;

  -- Indicadores del mes seleccionado -------------------------------------------
  -- Pagos recibidos y variación: fecha_pago (fecha calendario de Santiago).
  -- Pedidos creados y valor oficial: created_at del pedido convertido a Santiago.

  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_pagos
  from public.pagos pa
  where pa.fecha_pago >= v_inicio_mes
    and pa.fecha_pago < v_fin_mes;

  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_pagos_anterior
  from public.pagos pa
  where pa.fecha_pago >= v_inicio_anterior
    and pa.fecha_pago < v_inicio_mes;

  with mes_pedidos as (
    select p.id
    from public.pedidos p
    where p.created_at >= v_inicio_ts
      and p.created_at < v_fin_ts
  )
  select
    (select pg_catalog.count(*) from mes_pedidos),
    coalesce(
      (
        select pg_catalog.sum(i.precio * i.cantidad)
        from mes_pedidos mp
        join public.pedido_items i on i.pedido_id = mp.id
      ),
      0
    )
  into v_pedidos, v_valor;

  if v_pagos_anterior > 0 then
    v_variacion := pg_catalog.round(
      ((v_pagos - v_pagos_anterior) / v_pagos_anterior) * 100,
      4
    );
  else
    v_variacion := null;
  end if;

  -- Cuentas por cobrar ----------------------------------------------------------
  -- Saldo individual = total oficial del pedido − todos los pagos asociados
  -- (cualquier fecha). Solo se suman saldos positivos. Los pedidos inactivos
  -- participan igual que antes.
  --   * saldoMesSeleccionado: pedidos creados en el mes seleccionado.
  --   * saldoMesesAnteriores: pedidos creados antes del mes seleccionado.

  with pedidos_hasta_mes as (
    select p.id, p.created_at
    from public.pedidos p
    where p.created_at < v_fin_ts
  ),
  items_por_pedido as (
    select i.pedido_id, pg_catalog.sum(i.precio * i.cantidad) as total
    from pedidos_hasta_mes pm
    join public.pedido_items i on i.pedido_id = pm.id
    group by i.pedido_id
  ),
  pagos_por_pedido as (
    select pa.pedido_id, pg_catalog.sum(pa.monto) as pagado
    from pedidos_hasta_mes pm
    join public.pagos pa on pa.pedido_id = pm.id
    group by pa.pedido_id
  ),
  saldos as (
    select
      pm.created_at,
      case
        when coalesce(ip.total, 0) - coalesce(pp.pagado, 0) > 0
          then coalesce(ip.total, 0) - coalesce(pp.pagado, 0)
        else 0
      end as saldo
    from pedidos_hasta_mes pm
    left join items_por_pedido ip on ip.pedido_id = pm.id
    left join pagos_por_pedido pp on pp.pedido_id = pm.id
  )
  select
    coalesce(pg_catalog.sum(s.saldo) filter (where s.created_at >= v_inicio_ts), 0),
    coalesce(pg_catalog.sum(s.saldo) filter (where s.created_at < v_inicio_ts), 0)
  into v_saldo_mes, v_saldo_anteriores
  from saldos s
  where s.saldo > 0;

  -- Actividad mensual: exactamente cinco meses consecutivos --------------------
  -- Pedidos por created_at, pagos por fecha_pago y gastos por fecha_cargo.
  -- Cada fuente se agrupa por su propio mes calendario de America/Santiago.

  with meses as (
    select
      (v_inicio_mes - (n || ' months')::interval)::date as inicio
    from pg_catalog.generate_series(0, 4) as n
  ),
  meses_rango as (
    select
      m.inicio,
      pg_catalog.to_char(m.inicio, 'YYYY-MM') as mes
    from meses m
  ),
  pedidos_mes as (
    select
      pg_catalog.to_char(
        pg_catalog.date_trunc('month', p.created_at at time zone 'America/Santiago'),
        'YYYY-MM'
      ) as mes,
      pg_catalog.count(*) as pedidos
    from public.pedidos p
    where p.created_at >= v_inicio_5meses_ts
      and p.created_at < v_fin_ts
    group by 1
  ),
  pagos_mes as (
    select
      pg_catalog.to_char(pg_catalog.date_trunc('month', pa.fecha_pago), 'YYYY-MM') as mes,
      pg_catalog.sum(pa.monto) as pagos
    from public.pagos pa
    where pa.fecha_pago >= v_inicio_5meses
      and pa.fecha_pago < v_fin_mes
    group by 1
  ),
  gastos_mes as (
    select
      pg_catalog.to_char(pg_catalog.date_trunc('month', g.fecha_cargo), 'YYYY-MM') as mes,
      pg_catalog.sum(g.monto) as gastos
    from public.gastos g
    where g.fecha_cargo >= v_inicio_5meses
      and g.fecha_cargo < v_fin_mes
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'mes', mr.mes,
        'pedidos', coalesce(pm.pedidos, 0),
        'pagosRecibidos', coalesce(pa.pagos, 0),
        'gastos', coalesce(ga.gastos, 0)
      )
      order by mr.inicio
    ),
    '[]'::jsonb
  )
  into v_meses
  from meses_rango mr
  left join pedidos_mes pm on pm.mes = mr.mes
  left join pagos_mes pa on pa.mes = mr.mes
  left join gastos_mes ga on ga.mes = mr.mes;

  -- Pagos por cuenta del mes seleccionado (fecha_pago) --------------------------

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'cuentaBancariaId', t.cuenta_bancaria_id,
        'nombre', t.nombre,
        'monto', t.monto
      )
      order by t.monto desc, t.nombre asc
    ),
    '[]'::jsonb
  )
  into v_pagos_por_cuenta
  from (
    select
      pa.cuenta_bancaria_id,
      coalesce(c.nombre, 'Cuenta no disponible') as nombre,
      pg_catalog.sum(pa.monto) as monto
    from public.pagos pa
    left join public.cuentas_bancarias c on c.id = pa.cuenta_bancaria_id
    where pa.fecha_pago >= v_inicio_mes
      and pa.fecha_pago < v_fin_mes
    group by pa.cuenta_bancaria_id, c.nombre
  ) t;

  return pg_catalog.jsonb_build_object(
    'mes', v_mes,
    'indicadores', pg_catalog.jsonb_build_object(
      'pagosRecibidos', v_pagos,
      'pedidosCreados', v_pedidos,
      'valorPedidos', v_valor,
      'pagosMesAnterior', v_pagos_anterior,
      'variacionPorcentaje', v_variacion
    ),
    'meses', v_meses,
    'cuentasPorCobrar', pg_catalog.jsonb_build_object(
      'saldoMesSeleccionado', v_saldo_mes,
      'saldoMesesAnteriores', v_saldo_anteriores
    ),
    'pagosPorCuenta', v_pagos_por_cuenta
  );
end;
$$;

comment on function public.dashboard_resumen(text) is
  'Resumen financiero del Dashboard para un mes YYYY-MM: indicadores, cinco meses de actividad (pedidos, pagos y gastos), cuentas por cobrar separadas y pagos por cuenta. SECURITY INVOKER con RLS vigente.';

revoke all on function public.dashboard_resumen(text) from public;
revoke all on function public.dashboard_resumen(text) from anon;
grant execute on function public.dashboard_resumen(text) to authenticated;


-- Últimos pedidos del mes con filtro de saldo en PostgreSQL y paginación keyset --

create function public.dashboard_ultimos_pedidos(
  p_mes text,
  p_filtro text,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 5
)
returns table (
  id uuid,
  numero_pedido bigint,
  total numeric,
  saldo_pendiente numeric,
  created_at timestamptz,
  hay_mas boolean
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_mes text := pg_catalog.btrim(coalesce(p_mes, ''));
  v_filtro text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_filtro, '')));
  v_limit integer := coalesce(p_limit, 5);
  v_inicio_mes date;
  v_fin_mes date;
  v_inicio_ts timestamptz;
  v_fin_ts timestamptz;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar pedidos del dashboard.'
      using errcode = '42501';
  end if;

  if v_mes !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'El mes debe tener formato YYYY-MM.'
      using errcode = '22023';
  end if;

  if v_filtro not in ('con-saldo', 'sin-saldo', 'todos') then
    raise exception 'El filtro de saldo no es válido.'
      using errcode = '22023';
  end if;

  if v_limit < 1 or v_limit > 50 then
    raise exception 'El tamaño de página debe estar entre 1 y 50.'
      using errcode = '22023';
  end if;

  if (p_cursor_created_at is null) <> (p_cursor_id is null) then
    raise exception 'El cursor debe incluir fecha de creación e identificador.'
      using errcode = '22023';
  end if;

  v_inicio_mes := (v_mes || '-01')::date;
  v_fin_mes := (v_inicio_mes + interval '1 month')::date;
  v_inicio_ts := v_inicio_mes::timestamp at time zone 'America/Santiago';
  v_fin_ts := v_fin_mes::timestamp at time zone 'America/Santiago';

  return query
  with pedidos_mes as (
    select p.id, p.numero_pedido, p.created_at
    from public.pedidos p
    where p.created_at >= v_inicio_ts
      and p.created_at < v_fin_ts
  ),
  items_por_pedido as (
    select i.pedido_id, pg_catalog.sum(i.precio * i.cantidad) as total
    from pedidos_mes pm
    join public.pedido_items i on i.pedido_id = pm.id
    group by i.pedido_id
  ),
  pagos_por_pedido as (
    select pa.pedido_id, pg_catalog.sum(pa.monto) as pagado
    from pedidos_mes pm
    join public.pagos pa on pa.pedido_id = pm.id
    group by pa.pedido_id
  ),
  con_saldo as (
    select
      pm.id,
      pm.numero_pedido,
      pm.created_at,
      coalesce(ip.total, 0)::numeric as total,
      case
        when coalesce(ip.total, 0) - coalesce(pp.pagado, 0) > 0
          then coalesce(ip.total, 0) - coalesce(pp.pagado, 0)
        else 0
      end::numeric as saldo_pendiente
    from pedidos_mes pm
    left join items_por_pedido ip on ip.pedido_id = pm.id
    left join pagos_por_pedido pp on pp.pedido_id = pm.id
  ),
  filtrados as (
    select cs.*
    from con_saldo cs
    where (
      v_filtro = 'todos'
      or (v_filtro = 'con-saldo' and cs.saldo_pendiente > 0)
      or (v_filtro = 'sin-saldo' and cs.saldo_pendiente = 0)
    )
      and (
        p_cursor_created_at is null
        or (cs.created_at, cs.id) < (p_cursor_created_at, p_cursor_id)
      )
  ),
  pagina as (
    select
      f.*,
      pg_catalog.row_number() over (
        order by f.created_at desc, f.id desc
      ) as rn
    from filtrados f
    order by f.created_at desc, f.id desc
    limit v_limit + 1
  )
  select
    pg.id,
    pg.numero_pedido,
    pg.total,
    pg.saldo_pendiente,
    pg.created_at,
    exists (
      select 1
      from pagina p2
      where p2.rn = v_limit + 1
    ) as hay_mas
  from pagina pg
  where pg.rn <= v_limit
  order by pg.rn;
end;
$$;

comment on function public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer) is
  'Pedidos del mes seleccionado con saldo pendiente calculado en PostgreSQL, filtro de saldo aplicado antes de paginar y paginación keyset por created_at + id.';

revoke all on function public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer) from public;
revoke all on function public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer) from anon;
grant execute on function public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer) to authenticated;


-- Gastos del mes con paginación keyset --------------------------------------------

create function public.dashboard_gastos_mes(
  p_mes text,
  p_cursor_fecha date default null,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 5
)
returns table (
  id uuid,
  motivo text,
  monto numeric,
  fecha_cargo date,
  cuenta_bancaria_id uuid,
  created_at timestamptz,
  hay_mas boolean
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_mes text := pg_catalog.btrim(coalesce(p_mes, ''));
  v_limit integer := coalesce(p_limit, 5);
  v_inicio_mes date;
  v_fin_mes date;
  v_tiene_cursor boolean;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar gastos del dashboard.'
      using errcode = '42501';
  end if;

  if v_mes !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'El mes debe tener formato YYYY-MM.'
      using errcode = '22023';
  end if;

  if v_limit < 1 or v_limit > 50 then
    raise exception 'El tamaño de página debe estar entre 1 y 50.'
      using errcode = '22023';
  end if;

  v_tiene_cursor := p_cursor_fecha is not null;

  if (p_cursor_fecha is null) <> (p_cursor_created_at is null)
    or (p_cursor_fecha is null) <> (p_cursor_id is null) then
    raise exception 'El cursor debe incluir fecha del cargo, fecha de creación e identificador.'
      using errcode = '22023';
  end if;

  v_inicio_mes := (v_mes || '-01')::date;
  v_fin_mes := (v_inicio_mes + interval '1 month')::date;

  return query
  with gastos_mes as (
    select
      g.id,
      g.motivo,
      g.monto,
      g.fecha_cargo,
      g.cuenta_bancaria_id,
      g.created_at
    from public.gastos g
    where g.fecha_cargo >= v_inicio_mes
      and g.fecha_cargo < v_fin_mes
      and (
        not v_tiene_cursor
        or (
          g.fecha_cargo,
          g.created_at,
          g.id
        ) < (p_cursor_fecha, p_cursor_created_at, p_cursor_id)
      )
  ),
  pagina as (
    select
      gm.*,
      pg_catalog.row_number() over (
        order by gm.fecha_cargo desc, gm.created_at desc, gm.id desc
      ) as rn
    from gastos_mes gm
    order by gm.fecha_cargo desc, gm.created_at desc, gm.id desc
    limit v_limit + 1
  )
  select
    pg.id,
    pg.motivo,
    pg.monto,
    pg.fecha_cargo,
    pg.cuenta_bancaria_id,
    pg.created_at,
    exists (
      select 1
      from pagina p2
      where p2.rn = v_limit + 1
    ) as hay_mas
  from pagina pg
  where pg.rn <= v_limit
  order by pg.rn;
end;
$$;

comment on function public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer) is
  'Gastos del mes seleccionado por fecha_cargo con paginación keyset estable (fecha_cargo, created_at, id).';

revoke all on function public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer) from public;
revoke all on function public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer) from anon;
grant execute on function public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer) to authenticated;

commit;
