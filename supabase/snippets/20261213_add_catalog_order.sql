-- PRISMAR SUITE · Actualización de bases existentes
-- -----------------------------------------------------------------------------
-- Añade el campo "order" a public.tallas y public.empresas, inicializa las
-- posiciones existentes, crea las restricciones, los triggers de asignación y
-- las funciones RPC de reordenamiento.
--
-- Características:
--   * No elimina tablas, columnas ni datos.
--   * No sobrescribe posiciones ya asignadas.
--   * Inicializa únicamente registros con "order" NULL usando created_at ASC
--     e id ASC como desempate. No usa el nombre.
--   * Es idempotente: puede ejecutarse de nuevo sin recrear objetos existentes.
--   * Normaliza las políticas RLS de tallas/empresas a la matriz del proyecto:
--     SELECT admin/manager/user; INSERT/UPDATE/DELETE admin/manager; anon sin acceso.
--
-- Requisitos:
--   * Las tablas public.tallas y public.empresas deben existir.
--   * public.current_app_role() debe existir (RBAC de 20261212000000).
--
-- ADVERTENCIA: el bloque de políticas elimina todas las políticas actuales de
-- public.tallas y public.empresas y crea las cuatro políticas del proyecto. Si
-- otra aplicación depende de políticas personalizadas en estas tablas, revísalo
-- antes de ejecutar el script.
--
-- Ejecutar manualmente en el SQL Editor con un rol administrativo.
-- No se ejecutó contra el proyecto remoto.

begin;

-- =============================================================================
-- TALLAS
-- =============================================================================

alter table public.tallas
  add column if not exists "order" bigint;

-- Si una instalación previa creó la columna con otro tipo, convertirla
-- conservando los valores existentes.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tallas'
      and column_name = 'order'
      and data_type <> 'bigint'
  ) then
    alter table public.tallas
      alter column "order" type bigint using "order"::bigint;
  end if;
end;
$$;

-- Inicialización única de los registros sin posición.
-- Los registros con "order" ya asignado no se modifican.
with pendientes as (
  select
    id,
    row_number() over (order by created_at asc, id asc) as posicion
  from public.tallas
  where "order" is null
),
base as (
  select coalesce(max("order"), 0) as max_order
  from public.tallas
)
update public.tallas t
set "order" = base.max_order + pendientes.posicion
from pendientes
cross join base
where t.id = pendientes.id;

alter table public.tallas
  alter column "order" set not null;

-- Validar duplicados antes de crear la restricción única.
do $$
begin
  if exists (
    select 1
    from public.tallas
    where "order" is not null
    group by "order"
    having count(*) > 1
  ) then
    raise exception 'Existen valores duplicados en public.tallas."order". Corrígelos antes de continuar.';
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tallas_order_unique'
      and conrelid = 'public.tallas'::regclass
  ) then
    alter table public.tallas
      add constraint tallas_order_unique
      unique ("order") deferrable initially deferred;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tallas_order_positive_check'
      and conrelid = 'public.tallas'::regclass
  ) then
    alter table public.tallas
      add constraint tallas_order_positive_check check ("order" >= 1);
  end if;
end;
$$;

comment on column public.tallas."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_talla.';

-- Asignación automática de la última posición.
create or replace function public.assign_tallas_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.tallas.order', 0)
  );

  select coalesce(max(t."order"), 0) + 1
    into new."order"
  from public.tallas t;

  return new;
end;
$$;

drop trigger if exists tallas_assign_order on public.tallas;
create trigger tallas_assign_order
  before insert on public.tallas
  for each row
  execute function public.assign_tallas_order();

revoke all on function public.assign_tallas_order() from public;
revoke all on function public.assign_tallas_order() from anon;

comment on function public.assign_tallas_order() is
  'Asigna MAX("order") + 1 a cada talla nueva, bajo un bloqueo transaccional.';

comment on trigger tallas_assign_order on public.tallas is
  'Ignora cualquier "order" enviado por el cliente y asigna la última posición.';

-- RPC atómica de reordenamiento.
create or replace function public.reorder_talla(p_talla_id uuid, p_action text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_current_order bigint;
  v_target_order bigint;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para reordenar tallas.'
      using errcode = '42501';
  end if;

  if p_action not in ('up', 'down', 'first', 'last') then
    raise exception 'Acción de reordenamiento no válida.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.tallas.order', 0)
  );

  select t."order"
    into v_current_order
  from public.tallas t
  where t.id = p_talla_id;

  if v_current_order is null then
    raise exception 'La talla no existe.'
      using errcode = 'P0002';
  end if;

  if p_action = 'up' then
    select max(t."order") into v_target_order
    from public.tallas t
    where t."order" < v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.tallas set "order" = v_current_order where "order" = v_target_order;
    update public.tallas set "order" = v_target_order where id = p_talla_id;
  elsif p_action = 'down' then
    select min(t."order") into v_target_order
    from public.tallas t
    where t."order" > v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.tallas set "order" = v_current_order where "order" = v_target_order;
    update public.tallas set "order" = v_target_order where id = p_talla_id;
  elsif p_action = 'first' then
    select min(t."order") into v_target_order from public.tallas t;

    if v_target_order is null or v_current_order <= v_target_order then
      return;
    end if;

    update public.tallas set "order" = "order" + 1 where "order" < v_current_order;
    update public.tallas set "order" = v_target_order where id = p_talla_id;
  else
    select max(t."order") into v_target_order from public.tallas t;

    if v_target_order is null or v_current_order >= v_target_order then
      return;
    end if;

    update public.tallas set "order" = "order" - 1 where "order" > v_current_order;
    update public.tallas set "order" = v_target_order where id = p_talla_id;
  end if;
end;
$$;

comment on function public.reorder_talla(uuid, text) is
  'Mueve una talla con las acciones up, down, first o last dentro de una transacción.';

revoke all on function public.reorder_talla(uuid, text) from public;
revoke all on function public.reorder_talla(uuid, text) from anon;
grant execute on function public.reorder_talla(uuid, text) to authenticated;

-- RLS y grants existentes (idempotente).
alter table public.tallas enable row level security;
revoke all on public.tallas from anon;
grant select, insert, update, delete on public.tallas to authenticated;

-- Normalización de políticas: elimina posibles políticas antiguas/permisivas
-- y deja exactamente la matriz RBAC del proyecto.
do $$
declare
  existing_policy text;
begin
  for existing_policy in
    select p.polname
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tallas'
  loop
    execute format('drop policy %I on public.tallas', existing_policy);
  end loop;
end;
$$;

create policy "tallas_select_roles"
  on public.tallas
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager', 'user'));

create policy "tallas_insert_roles"
  on public.tallas
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "tallas_update_roles"
  on public.tallas
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "tallas_delete_roles"
  on public.tallas
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

-- =============================================================================
-- EMPRESAS
-- =============================================================================

alter table public.empresas
  add column if not exists "order" bigint;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'empresas'
      and column_name = 'order'
      and data_type <> 'bigint'
  ) then
    alter table public.empresas
      alter column "order" type bigint using "order"::bigint;
  end if;
end;
$$;

with pendientes as (
  select
    id,
    row_number() over (order by created_at asc, id asc) as posicion
  from public.empresas
  where "order" is null
),
base as (
  select coalesce(max("order"), 0) as max_order
  from public.empresas
)
update public.empresas e
set "order" = base.max_order + pendientes.posicion
from pendientes
cross join base
where e.id = pendientes.id;

alter table public.empresas
  alter column "order" set not null;

do $$
begin
  if exists (
    select 1
    from public.empresas
    where "order" is not null
    group by "order"
    having count(*) > 1
  ) then
    raise exception 'Existen valores duplicados en public.empresas."order". Corrígelos antes de continuar.';
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'empresas_order_unique'
      and conrelid = 'public.empresas'::regclass
  ) then
    alter table public.empresas
      add constraint empresas_order_unique
      unique ("order") deferrable initially deferred;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'empresas_order_positive_check'
      and conrelid = 'public.empresas'::regclass
  ) then
    alter table public.empresas
      add constraint empresas_order_positive_check check ("order" >= 1);
  end if;
end;
$$;

comment on column public.empresas."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_empresa.';

-- Asignación automática de la última posición.
create or replace function public.assign_empresas_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.empresas.order', 0)
  );

  select coalesce(max(t."order"), 0) + 1
    into new."order"
  from public.empresas t;

  return new;
end;
$$;

drop trigger if exists empresas_assign_order on public.empresas;
create trigger empresas_assign_order
  before insert on public.empresas
  for each row
  execute function public.assign_empresas_order();

revoke all on function public.assign_empresas_order() from public;
revoke all on function public.assign_empresas_order() from anon;

comment on function public.assign_empresas_order() is
  'Asigna MAX("order") + 1 a cada empresa nueva, bajo un bloqueo transaccional.';

comment on trigger empresas_assign_order on public.empresas is
  'Ignora cualquier "order" enviado por el cliente y asigna la última posición.';

-- RPC atómica de reordenamiento.
create or replace function public.reorder_empresa(p_empresa_id uuid, p_action text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_current_order bigint;
  v_target_order bigint;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para reordenar empresas.'
      using errcode = '42501';
  end if;

  if p_action not in ('up', 'down', 'first', 'last') then
    raise exception 'Acción de reordenamiento no válida.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.empresas.order', 0)
  );

  select t."order"
    into v_current_order
  from public.empresas t
  where t.id = p_empresa_id;

  if v_current_order is null then
    raise exception 'La empresa no existe.'
      using errcode = 'P0002';
  end if;

  if p_action = 'up' then
    select max(t."order") into v_target_order
    from public.empresas t
    where t."order" < v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.empresas set "order" = v_current_order where "order" = v_target_order;
    update public.empresas set "order" = v_target_order where id = p_empresa_id;
  elsif p_action = 'down' then
    select min(t."order") into v_target_order
    from public.empresas t
    where t."order" > v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.empresas set "order" = v_current_order where "order" = v_target_order;
    update public.empresas set "order" = v_target_order where id = p_empresa_id;
  elsif p_action = 'first' then
    select min(t."order") into v_target_order from public.empresas t;

    if v_target_order is null or v_current_order <= v_target_order then
      return;
    end if;

    update public.empresas set "order" = "order" + 1 where "order" < v_current_order;
    update public.empresas set "order" = v_target_order where id = p_empresa_id;
  else
    select max(t."order") into v_target_order from public.empresas t;

    if v_target_order is null or v_current_order >= v_target_order then
      return;
    end if;

    update public.empresas set "order" = "order" - 1 where "order" > v_current_order;
    update public.empresas set "order" = v_target_order where id = p_empresa_id;
  end if;
end;
$$;

comment on function public.reorder_empresa(uuid, text) is
  'Mueve una empresa con las acciones up, down, first o last dentro de una transacción.';

revoke all on function public.reorder_empresa(uuid, text) from public;
revoke all on function public.reorder_empresa(uuid, text) from anon;
grant execute on function public.reorder_empresa(uuid, text) to authenticated;

-- RLS y grants existentes (idempotente).
alter table public.empresas enable row level security;
revoke all on public.empresas from anon;
grant select, insert, update, delete on public.empresas to authenticated;

-- Normalización de políticas: elimina posibles políticas antiguas/permisivas
-- y deja exactamente la matriz RBAC del proyecto.
do $$
declare
  existing_policy text;
begin
  for existing_policy in
    select p.polname
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'empresas'
  loop
    execute format('drop policy %I on public.empresas', existing_policy);
  end loop;
end;
$$;

create policy "empresas_select_roles"
  on public.empresas
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager', 'user'));

create policy "empresas_insert_roles"
  on public.empresas
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "empresas_update_roles"
  on public.empresas
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "empresas_delete_roles"
  on public.empresas
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;

-- Verificación sugerida (ejecutar por separado, fuera de la transacción):
-- select table_name, column_name, data_type, is_nullable
-- from information_schema.columns
-- where table_schema = 'public' and column_name = 'order'
--   and table_name in ('tallas', 'empresas')
-- order by table_name;
--
-- select conrelid::regclass as tabla, conname, condeferrable, condeferred
-- from pg_catalog.pg_constraint
-- where conname in ('tallas_order_unique', 'empresas_order_unique',
--                   'tallas_order_positive_check', 'empresas_order_positive_check')
-- order by conname;
--
-- select tablename, policyname, cmd, roles
-- from pg_catalog.pg_policies
-- where schemaname = 'public' and tablename in ('tallas', 'empresas')
-- order by tablename, policyname;


