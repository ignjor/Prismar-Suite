-- PRISMAR SUITE · Empresas: creación segura, normalización y RLS
-- -----------------------------------------------------------------------------
-- Migración definitiva. Sustituye a 20261212000200_secure_empresas_rls.sql,
-- que solo configuraba RLS de forma condicional y no versionaba la tabla.
--
-- Incluye desde la creación:
--   * Tabla, clave primaria, restricciones e índices únicos.
--   * Normalización UPPERCASE y trim en INSERT/UPDATE mediante trigger.
--   * Rechazo de nombres vacíos o compuestos solo por espacios.
--   * Unicidad sobre el valor ya normalizado (segura ante concurrencia).
--   * Campo "order" con asignación automática MAX("order") + 1 y unicidad.
--   * RPC atómica de reordenamiento (up, down, first, last).
--   * RLS habilitado y políticas por rol.
--   * Privilegios SQL mínimos para authenticated; anon sin acceso.
--
-- Depende de 20261212000000_create_users_rbac.sql (public.current_app_role()).
--
-- Esta migración crea la tabla desde cero. No incluye DROP TABLE ni CASCADE.
-- Si public.empresas ya existe, revisa y elimina manualmente la tabla vacía
-- antes de aplicarla, siguiendo la estrategia de consolidación del informe.

begin;

create table public.empresas (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  "order" bigint not null,
  created_at timestamptz not null default now(),

  constraint empresas_pkey primary key (id),
  constraint empresas_nombre_unique unique (nombre),
  constraint empresas_order_unique unique ("order") deferrable initially deferred,
  constraint empresas_order_positive_check check ("order" >= 1),
  constraint empresas_nombre_not_blank check (
    char_length(btrim(nombre)) between 1 and 120
  ),
  constraint empresas_nombre_canonical_check check (
    nombre = upper(btrim(nombre))
  )
);

comment on table public.empresas is
  'Empresas con las que trabaja Prismar.';

comment on column public.empresas.nombre is
  'Nombre canónico: UPPERCASE, sin espacios externos, entre 1 y 120 caracteres.';

comment on column public.empresas."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_empresa.';

-- Normaliza el valor antes de que se comprueben las restricciones. La función
-- es SECURITY INVOKER: solo modifica NEW y no consulta otras tablas.
create function public.normalize_empresas_nombre()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  normalized_nombre text;
begin
  normalized_nombre := pg_catalog.upper(pg_catalog.btrim(new.nombre));

  if normalized_nombre is null or normalized_nombre = '' then
    raise exception 'El nombre de la empresa no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa un nombre con al menos un carácter distinto de espacios.';
  end if;

  new.nombre := normalized_nombre;
  return new;
end;
$$;

comment on function public.normalize_empresas_nombre() is
  'Normaliza public.empresas.nombre a UPPERCASE sin espacios externos y rechaza valores vacíos.';

create trigger empresas_normalize_nombre
  before insert or update of nombre on public.empresas
  for each row
  execute function public.normalize_empresas_nombre();

comment on trigger empresas_normalize_nombre on public.empresas is
  'Normaliza el nombre de la empresa antes de validar restricciones y unicidad.';

-- Las funciones de trigger no se invocan directamente. Se retira EXECUTE de los
-- roles de API; el trigger sigue ejecutándose con normalidad.
revoke all on function public.normalize_empresas_nombre() from public;
revoke all on function public.normalize_empresas_nombre() from anon;

-- Asignación automática de la última posición --------------------------------
-- El bloqueo por transacción serializa inserciones y reordenamientos de la
-- misma tabla. MAX("order") + 1 se calcula bajo el bloqueo, por lo que dos
-- inserciones concurrentes no pueden obtener la misma posición.

create function public.assign_empresas_order()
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

comment on function public.assign_empresas_order() is
  'Asigna MAX("order") + 1 a cada empresa nueva, bajo un bloqueo transaccional.';

create trigger empresas_assign_order
  before insert on public.empresas
  for each row
  execute function public.assign_empresas_order();

comment on trigger empresas_assign_order on public.empresas is
  'Ignora cualquier "order" enviado por el cliente y asigna la última posición.';

revoke all on function public.assign_empresas_order() from public;
revoke all on function public.assign_empresas_order() from anon;

-- Reordenamiento atómico ------------------------------------------------------
-- SECURITY INVOKER: la función respeta las políticas RLS de la tabla. El rol
-- se comprueba explícitamente con public.current_app_role().

create function public.reorder_empresa(p_empresa_id uuid, p_action text)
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

-- RLS y privilegios -----------------------------------------------------------

alter table public.empresas enable row level security;

revoke all on public.empresas from public;
revoke all on public.empresas from anon;
revoke all on public.empresas from authenticated;
grant select, insert, update, delete on public.empresas to authenticated;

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
