-- PRISMAR SUITE · Pedidos (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a:
--   * supabase/migrations/20261213000500_create_pedidos_secure.sql (tabla, triggers, RPC y RLS)
--   * supabase/migrations/20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql (nombre del cliente)
--   * supabase/migrations/20261215000000_pedido_entregado_independiente.sql (entrega independiente)
--   * supabase/migrations/20261216000000_pedidos_filtro_todos.sql (categoría todos)
-- Requiere: 01_users.sql, 03_empresas.sql

begin;

create function public.validate_pedido_nombre_cliente(p_nombre text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_nombre text;
begin
  v_nombre := pg_catalog.upper(
    pg_catalog.regexp_replace(
      pg_catalog.btrim(coalesce(p_nombre, '')),
      '\s+',
      ' ',
      'g'
    )
  );

  if v_nombre = '' then
    raise exception 'El nombre del cliente no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa el nombre de la persona que recibe el pedido.';
  end if;

  if pg_catalog.char_length(v_nombre) > 120 then
    raise exception 'El nombre del cliente admite como máximo 120 caracteres.'
      using errcode = '23514';
  end if;

  return v_nombre;
end;
$$;

comment on function public.validate_pedido_nombre_cliente(text) is
  'Normaliza el nombre del cliente: sin espacios externos, espacios internos simples, en MAYÚSCULAS y entre 1 y 120 caracteres.';

create function public.validate_pedido_telefono(p_telefono text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_telefono text;
begin
  v_telefono := pg_catalog.btrim(coalesce(p_telefono, ''));

  if v_telefono !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'El teléfono del cliente debe tener formato internacional E.164.'
      using errcode = '23514',
            hint = 'Ejemplo: +56912345678.';
  end if;

  return v_telefono;
end;
$$;

comment on function public.validate_pedido_telefono(text) is
  'Valida la estructura E.164 del teléfono (+ y entre 7 y 15 dígitos, sin empezar en 0).';

revoke all on function public.validate_pedido_nombre_cliente(text) from public;
revoke all on function public.validate_pedido_nombre_cliente(text) from anon;
revoke all on function public.validate_pedido_telefono(text) from public;
revoke all on function public.validate_pedido_telefono(text) from anon;

grant execute on function public.validate_pedido_nombre_cliente(text) to authenticated;
grant execute on function public.validate_pedido_telefono(text) to authenticated;

create table public.pedidos (
  id uuid not null default gen_random_uuid(),
  numero_pedido bigint
    generated always as identity (start with 100001 increment by 1 minvalue 100001 no cycle),
  nombre_cliente text not null,
  telefono_cliente text not null,
  fecha_entrega date not null,
  entregado boolean not null default false,
  empresa_id uuid,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint pedidos_pkey primary key (id),
  constraint pedidos_numero_pedido_unique unique (numero_pedido),
  constraint pedidos_empresa_id_fkey
    foreign key (empresa_id) references public.empresas (id) on delete restrict,
  constraint pedidos_nombre_cliente_check check (
    nombre_cliente = pg_catalog.upper(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(nombre_cliente),
        '\s+',
        ' ',
        'g'
      )
    )
    and pg_catalog.char_length(nombre_cliente) between 1 and 120
  ),
  constraint pedidos_telefono_cliente_check check (
    telefono_cliente = btrim(telefono_cliente)
    and telefono_cliente ~ '^\+[1-9][0-9]{6,14}$'
  )
);

comment on table public.pedidos is
  'Pedido de un cliente de Prismar. Mantiene el número comercial permanente y el estado de entrega.';

comment on column public.pedidos.numero_pedido is
  'Número comercial permanente asignado por PostgreSQL (IDENTITY). Empieza en 100001, incrementa de 1 y no cicla ni reutiliza números.';

comment on column public.pedidos.telefono_cliente is
  'Teléfono en formato internacional E.164, por ejemplo +56912345678.';

comment on column public.pedidos.fecha_entrega is
  'Fecha calendario de entrega (DATE, sin hora). Los cálculos usan la zona America/Santiago.';

comment on column public.pedidos.empresa_id is
  'Empresa o colegio opcional del pedido. ON DELETE RESTRICT: no se puede eliminar una empresa usada en pedidos.';

comment on column public.pedidos.entregado is
  'Entrega global del pedido. Es independiente del estado completo de sus líneas.';

comment on column public.pedidos.activo is
  'false desactiva el pedido sin borrar datos ni productos; se usa para desactivar y reactivar.';

comment on constraint pedidos_nombre_cliente_check on public.pedidos is
  'El nombre del cliente debe estar en MAYÚSCULAS, sin espacios externos ni espacios internos duplicados, entre 1 y 120 caracteres.';

create index pedidos_categoria_idx
  on public.pedidos (activo, entregado, fecha_entrega);

create index pedidos_orden_idx
  on public.pedidos (fecha_entrega asc, numero_pedido desc);

create index pedidos_empresa_id_idx
  on public.pedidos (empresa_id);

-- Dashboard: filtros por fecha de creación y paginación keyset de Últimos pedidos.
create index pedidos_created_at_id_idx
  on public.pedidos (created_at desc, id desc);


create function public.set_pedidos_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- clock_timestamp() refleja el instante real (now() no cambia dentro de una
  -- misma transacción).
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_pedidos_timestamps() is
  'Mantiene created_at y updated_at de public.pedidos; ignora los valores enviados por el cliente.';

create trigger pedidos_set_timestamps
  before insert or update on public.pedidos
  for each row
  execute function public.set_pedidos_timestamps();

create function public.normalize_pedidos_datos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nombre_cliente := public.validate_pedido_nombre_cliente(new.nombre_cliente);
  new.telefono_cliente := public.validate_pedido_telefono(new.telefono_cliente);
  return new;
end;
$$;

comment on function public.normalize_pedidos_datos() is
  'Normaliza nombre y teléfono del pedido antes de las restricciones.';

create trigger pedidos_normalize_datos
  before insert or update of nombre_cliente, telefono_cliente on public.pedidos
  for each row
  execute function public.normalize_pedidos_datos();

create function public.prevent_pedido_numero_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.numero_pedido is distinct from old.numero_pedido then
    raise exception 'El número de pedido es permanente y no puede modificarse.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.prevent_pedido_numero_update() is
  'Impide modificar public.pedidos.numero_pedido.';

create trigger pedidos_prevent_numero_update
  before update of numero_pedido on public.pedidos
  for each row
  execute function public.prevent_pedido_numero_update();

create function public.guard_pedido_entregado_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.entregado then
    if new.entregado = false then
      raise exception 'Un pedido entregado no puede reabrirse.'
        using errcode = '23514';
    end if;

    if new.nombre_cliente is distinct from old.nombre_cliente
      or new.telefono_cliente is distinct from old.telefono_cliente
      or new.fecha_entrega is distinct from old.fecha_entrega
      or new.empresa_id is distinct from old.empresa_id then
      raise exception 'Un pedido entregado ya no puede modificarse; solo puede desactivarse o reactivarse.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.guard_pedido_entregado_update() is
  'Bloquea la reapertura y la edición de los datos de un pedido entregado.';

create trigger pedidos_guard_entregado
  before update on public.pedidos
  for each row
  execute function public.guard_pedido_entregado_update();

create function public.assert_pedido_integridad(p_pedido_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_pedido_id is null then
    return;
  end if;

  -- Sin pedido no hay nada que comprobar (borrado en cascada).
  if not exists (
    select 1
    from public.pedidos p
    where p.id = p_pedido_id
  ) then
    return;
  end if;

  if not exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
  ) then
    raise exception 'El pedido debe tener al menos un producto.'
      using errcode = '23514',
            hint = 'Agrega productos antes de guardar el pedido.';
  end if;
end;
$$;

comment on function public.assert_pedido_integridad(uuid) is
  'Verifica que el pedido conserva al menos una línea. La entrega global es independiente del estado completo de sus líneas.';

create function public.check_pedido_integridad()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pedido_id uuid;
begin
  if tg_table_name = 'pedidos' then
    v_pedido_id := new.id;
  elsif tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;
  end if;

  perform public.assert_pedido_integridad(v_pedido_id);
  return null;
end;
$$;

comment on function public.check_pedido_integridad() is
  'Constraint trigger diferido sobre pedido_items: mantiene los invariantes del pedido padre.';

create constraint trigger pedidos_integridad
  after insert or update on public.pedidos
  deferrable initially deferred
  for each row
  execute function public.check_pedido_integridad();

revoke all on function public.set_pedidos_timestamps() from public;
revoke all on function public.set_pedidos_timestamps() from anon;
revoke all on function public.normalize_pedidos_datos() from public;
revoke all on function public.normalize_pedidos_datos() from anon;
revoke all on function public.prevent_pedido_numero_update() from public;
revoke all on function public.prevent_pedido_numero_update() from anon;
revoke all on function public.guard_pedido_entregado_update() from public;
revoke all on function public.guard_pedido_entregado_update() from anon;
revoke all on function public.assert_pedido_integridad(uuid) from public;
revoke all on function public.assert_pedido_integridad(uuid) from anon;
grant execute on function public.assert_pedido_integridad(uuid) to authenticated;
revoke all on function public.check_pedido_integridad() from public;
revoke all on function public.check_pedido_integridad() from anon;

create function public.set_pedido_activo(p_pedido_id uuid, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_actualizado uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para cambiar el estado de pedidos.'
      using errcode = '42501';
  end if;

  if p_activo is null then
    raise exception 'El estado activo del pedido es obligatorio.'
      using errcode = '23514';
  end if;

  update public.pedidos p
     set activo = p_activo
   where p.id = p_pedido_id
   returning p.id into v_actualizado;

  if v_actualizado is null then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.set_pedido_activo(uuid, boolean) is
  'Desactiva o reactiva un pedido sin borrar datos ni modificar sus productos.';

revoke all on function public.set_pedido_activo(uuid, boolean) from public;
revoke all on function public.set_pedido_activo(uuid, boolean) from anon;
grant execute on function public.set_pedido_activo(uuid, boolean) to authenticated;

create function public.delete_pedido(p_pedido_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_eliminado uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role <> 'admin' then
    raise exception 'Solo un administrador puede eliminar pedidos.'
      using errcode = '42501';
  end if;

  -- Autoriza el borrado en cascada de las líneas de un pedido entregado.
  perform pg_catalog.set_config('prismar.autoriza_borrado_pedido', 'on', true);

  delete from public.pedidos p
  where p.id = p_pedido_id
  returning p.id into v_eliminado;

  perform pg_catalog.set_config('prismar.autoriza_borrado_pedido', 'off', true);

  if v_eliminado is null then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.delete_pedido(uuid) is
  'Elimina definitivamente un pedido y sus líneas en cascada. Solo Admin.';

revoke all on function public.delete_pedido(uuid) from public;
revoke all on function public.delete_pedido(uuid) from anon;
grant execute on function public.delete_pedido(uuid) to authenticated;

create function public.set_pedido_entregado(p_pedido_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_entregado boolean;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para entregar pedidos.'
      using errcode = '42501';
  end if;

  select p.entregado into v_entregado
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  if v_entregado then
    return;
  end if;

  update public.pedidos p
     set entregado = true
   where p.id = p_pedido_id;
end;
$$;

comment on function public.set_pedido_entregado(uuid) is
  'Marca la entrega global del pedido sin modificar pedido_items ni pagos. Mantiene los bloqueos de un pedido ya entregado.';

revoke all on function public.set_pedido_entregado(uuid) from public;
revoke all on function public.set_pedido_entregado(uuid) from anon;
grant execute on function public.set_pedido_entregado(uuid) to authenticated;

create function public.pedidos_resumen(p_fecha_referencia date)
returns table (activos bigint, atrasados bigint, entregados bigint, inactivos bigint)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar pedidos.'
      using errcode = '42501';
  end if;

  if p_fecha_referencia is null then
    raise exception 'La fecha de referencia es obligatoria.'
      using errcode = '23514';
  end if;

  return query
  select
    count(*) filter (
      where p.activo and not p.entregado and p.fecha_entrega >= p_fecha_referencia
    )::bigint as activos,
    count(*) filter (
      where p.activo and not p.entregado and p.fecha_entrega < p_fecha_referencia
    )::bigint as atrasados,
    count(*) filter (
      where p.activo and p.entregado
    )::bigint as entregados,
    count(*) filter (
      where not p.activo
    )::bigint as inactivos
  from public.pedidos p;
end;
$$;

comment on function public.pedidos_resumen(date) is
  'Cuenta los pedidos de cada categoría con una sola consulta agregada y una fecha de referencia de Santiago.';

revoke all on function public.pedidos_resumen(date) from public;
revoke all on function public.pedidos_resumen(date) from anon;
grant execute on function public.pedidos_resumen(date) to authenticated;

create function public.list_pedidos(
  p_categoria text,
  p_busqueda text,
  p_fecha_referencia date,
  p_page integer,
  p_page_size integer
)
returns table (
  id uuid,
  numero_pedido bigint,
  nombre_cliente text,
  telefono_cliente text,
  fecha_entrega date,
  entregado boolean,
  activo boolean,
  empresa_nombre text,
  total numeric,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_categoria text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_categoria, '')));
  v_busqueda text := pg_catalog.btrim(coalesce(p_busqueda, ''));
  v_patron text;
  v_numero bigint := null;
  v_page integer := coalesce(p_page, 1);
  v_page_size integer := coalesce(p_page_size, 25);
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar pedidos.'
      using errcode = '42501';
  end if;

  if v_categoria not in ('activos', 'atrasados', 'entregados', 'todos', 'inactivos') then
    raise exception 'La categoría de pedidos no es válida.'
      using errcode = '22023';
  end if;

  if p_fecha_referencia is null then
    raise exception 'La fecha de referencia es obligatoria.'
      using errcode = '23514';
  end if;

  if v_page < 1 then
    raise exception 'La página debe ser mayor o igual a 1.'
      using errcode = '22023';
  end if;

  if v_page_size < 1 or v_page_size > 50 then
    raise exception 'El tamaño de página debe estar entre 1 y 50.'
      using errcode = '22023';
  end if;

  if v_busqueda ~* '^PED-[0-9]{1,18}$' then
    v_numero := pg_catalog.substring(v_busqueda, 5)::bigint;
  elsif v_busqueda ~ '^[0-9]{1,18}$' then
    v_numero := v_busqueda::bigint;
  end if;

  v_patron := '%' || pg_catalog.replace(
    pg_catalog.replace(
      pg_catalog.replace(v_busqueda, '\', '\\'),
      '%',
      '\%'
    ),
    '_',
    '\_'
  ) || '%';

  return query
  select
    p.id,
    p.numero_pedido,
    p.nombre_cliente,
    p.telefono_cliente,
    p.fecha_entrega,
    p.entregado,
    p.activo,
    e.nombre as empresa_nombre,
    coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)::numeric as total,
    pg_catalog.count(*) over ()::bigint as total_count
  from public.pedidos p
  left join public.empresas e on e.id = p.empresa_id
  left join public.pedido_items i on i.pedido_id = p.id
  where (
      (v_categoria = 'inactivos' and not p.activo)
      or (v_categoria = 'entregados' and p.activo and p.entregado)
      or (
        v_categoria = 'atrasados'
        and p.activo and not p.entregado and p.fecha_entrega < p_fecha_referencia
      )
      or (
        v_categoria = 'activos'
        and p.activo and not p.entregado and p.fecha_entrega >= p_fecha_referencia
      )
      or (v_categoria = 'todos' and p.activo)
    )
    and (
      v_busqueda = ''
      or (v_numero is not null and p.numero_pedido = v_numero)
      or (
        v_numero is null
        and (
          p.nombre_cliente ilike v_patron escape '\'
          or coalesce(e.nombre, '') ilike v_patron escape '\'
        )
      )
    )
  group by p.id, e.nombre
  order by p.fecha_entrega asc, p.numero_pedido desc
  offset ((v_page - 1) * v_page_size)
  limit v_page_size;
end;
$$;

comment on function public.list_pedidos(text, text, date, integer, integer) is
  'Listado paginado por categoría, con búsqueda por cliente, empresa o número y total SUM(precio × cantidad) sin consultas N+1.';

revoke all on function public.list_pedidos(text, text, date, integer, integer) from public;
revoke all on function public.list_pedidos(text, text, date, integer, integer) from anon;
grant execute on function public.list_pedidos(text, text, date, integer, integer) to authenticated;

-- RLS y privilegios de public.pedidos
alter table public.pedidos enable row level security;

revoke all on public.pedidos from public;
revoke all on public.pedidos from anon;
revoke all on public.pedidos from authenticated;
grant select on public.pedidos to authenticated;

create policy "pedidos_select_admins_managers"
  on public.pedidos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_insert_admins_managers"
  on public.pedidos
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_update_admins_managers"
  on public.pedidos
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_delete_admin"
  on public.pedidos
  for delete
  to authenticated
  using (public.current_app_role() = 'admin');

commit;
