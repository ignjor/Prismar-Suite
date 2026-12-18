-- PRISMAR SUITE · RPC del Dashboard financiero (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Centraliza en PostgreSQL los cálculos del Dashboard:
--   * dashboard_resumen: indicadores del mes, actividad de cinco meses, cuentas
--     por cobrar separadas (mes seleccionado / meses anteriores) y pagos por cuenta.
--     Pagos, deudas, pedidos creados y valor de pedidos contabilizan solo pedidos
--     activos (pedidos.activo = true).
--   * dashboard_ultimos_pedidos: pedidos activos del mes con nombre del cliente,
--     filtro de saldo aplicado en PostgreSQL y paginación keyset por created_at + id.
--   * dashboard_gastos_mes: gastos del mes con paginación keyset por
--     fecha_cargo + created_at + id.
-- Requiere: 07_pedidos.sql, 08_pedido_items.sql, 09_cuentas_bancarias.sql,
--           10_pagos.sql, 13_gastos.sql

begin;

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
  -- Pedidos creados y valor oficial: pedidos activos por created_at convertido a
  -- Santiago, con el total oficial SUM(precio × cantidad).
  -- Pagos y pedidos inactivos (pedidos.activo = false) se excluyen.

  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_pagos
  from public.pagos pa
  join public.pedidos p on p.id = pa.pedido_id
  where p.activo
    and pa.fecha_pago >= v_inicio_mes
    and pa.fecha_pago < v_fin_mes;

  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_pagos_anterior
  from public.pagos pa
  join public.pedidos p on p.id = pa.pedido_id
  where p.activo
    and pa.fecha_pago >= v_inicio_anterior
    and pa.fecha_pago < v_inicio_mes;

  with mes_pedidos as (
    select p.id
    from public.pedidos p
    where p.activo
      and p.created_at >= v_inicio_ts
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
  -- (pedidos.activo = false) quedan excluidos por completo.
  --   * saldoMesSeleccionado: pedidos creados en el mes seleccionado.
  --   * saldoMesesAnteriores: pedidos creados antes del mes seleccionado.

  with pedidos_hasta_mes as (
    select p.id, p.created_at
    from public.pedidos p
    where p.activo
      and p.created_at < v_fin_ts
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
  -- Los pagos de pedidos inactivos quedan excluidos de los cinco meses.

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
    join public.pedidos p on p.id = pa.pedido_id
    where p.activo
      and pa.fecha_pago >= v_inicio_5meses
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
    join public.pedidos p on p.id = pa.pedido_id
    left join public.cuentas_bancarias c on c.id = pa.cuenta_bancaria_id
    where p.activo
      and pa.fecha_pago >= v_inicio_mes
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
  'Resumen financiero del Dashboard para un mes YYYY-MM: indicadores, cinco meses de actividad (pedidos, pagos y gastos), cuentas por cobrar separadas y pagos por cuenta. Pedidos creados y valor de pedidos contabilizan solo pedidos activos; los pagos y las deudas de pedidos inactivos (pedidos.activo = false) también se excluyen. SECURITY INVOKER con RLS vigente.';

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
  nombre_cliente text,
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
    select p.id, p.numero_pedido, p.nombre_cliente, p.created_at
    from public.pedidos p
    where p.activo
      and p.created_at >= v_inicio_ts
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
      pm.nombre_cliente,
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
    pg.nombre_cliente,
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
  'Últimos pedidos activos (pedidos.activo = true) del mes seleccionado con nombre del cliente y saldo pendiente calculado en PostgreSQL, filtro de saldo aplicado antes de paginar y paginación keyset por created_at + id.';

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

