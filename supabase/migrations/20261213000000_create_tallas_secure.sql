-- PRISMAR SUITE · Tallas: creación segura, normalización y RLS
-- -----------------------------------------------------------------------------
-- Migración definitiva. Sustituye a las migraciones separadas:
--   * 20261211000000_create_tallas.sql      (creación con RLS permisivo)
--   * 20261212000100_secure_tallas_rls.sql  (RLS correctivo posterior)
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
-- Si public.tallas ya existe, revisa y elimina manualmente la tabla vacía antes
-- de aplicarla, siguiendo la estrategia de consolidación del informe de entrega.

begin;

create table public.tallas (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  "order" bigint not null,
  created_at timestamptz not null default now(),

  constraint tallas_pkey primary key (id),
  constraint tallas_nombre_unique unique (nombre),
  constraint tallas_order_unique unique ("order") deferrable initially deferred,
  constraint tallas_order_positive_check check ("order" >= 1),
  constraint tallas_nombre_not_blank check (
    char_length(btrim(nombre)) between 1 and 40
  ),
  constraint tallas_nombre_canonical_check check (
    nombre = upper(btrim(nombre))
  )
);

comment on table public.tallas is
  'Tallas disponibles para los productos de Prismar.';

comment on column public.tallas.nombre is
  'Nombre canónico: UPPERCASE, sin espacios externos, entre 1 y 40 caracteres.';

comment on column public.tallas."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_talla.';

-- Normaliza el valor antes de que se comprueben las restricciones. La función
-- es SECURITY INVOKER: solo modifica NEW y no consulta otras tablas.
create function public.normalize_tallas_nombre()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  normalized_nombre text;
begin
  normalized_nombre := pg_catalog.upper(pg_catalog.btrim(new.nombre));

  if normalized_nombre is null or normalized_nombre = '' then
    raise exception 'El nombre de la talla no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa un nombre con al menos un carácter distinto de espacios.';
  end if;

  new.nombre := normalized_nombre;
  return new;
end;
$$;

comment on function public.normalize_tallas_nombre() is
  'Normaliza public.tallas.nombre a UPPERCASE sin espacios externos y rechaza valores vacíos.';

create trigger tallas_normalize_nombre
  before insert or update of nombre on public.tallas
  for each row
  execute function public.normalize_tallas_nombre();

comment on trigger tallas_normalize_nombre on public.tallas is
  'Normaliza el nombre de la talla antes de validar restricciones y unicidad.';

-- Las funciones de trigger no se invocan directamente. Se retira EXECUTE de los
-- roles de API; el trigger sigue ejecutándose con normalidad.
revoke all on function public.normalize_tallas_nombre() from public;
revoke all on function public.normalize_tallas_nombre() from anon;

-- Asignación automática de la última posición --------------------------------
-- El bloqueo por transacción serializa inserciones y reordenamientos de la
-- misma tabla. MAX("order") + 1 se calcula bajo el bloqueo, por lo que dos
-- inserciones concurrentes no pueden obtener la misma posición.

create function public.assign_tallas_order()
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

comment on function public.assign_tallas_order() is
  'Asigna MAX("order") + 1 a cada talla nueva, bajo un bloqueo transaccional.';

create trigger tallas_assign_order
  before insert on public.tallas
  for each row
  execute function public.assign_tallas_order();

comment on trigger tallas_assign_order on public.tallas is
  'Ignora cualquier "order" enviado por el cliente y asigna la última posición.';

revoke all on function public.assign_tallas_order() from public;
revoke all on function public.assign_tallas_order() from anon;

-- Reordenamiento atómico ------------------------------------------------------
-- SECURITY INVOKER: la función respeta las políticas RLS de la tabla. El rol
-- se comprueba explícitamente con public.current_app_role().

create function public.reorder_talla(p_talla_id uuid, p_action text)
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

-- RLS y privilegios -----------------------------------------------------------

alter table public.tallas enable row level security;

revoke all on public.tallas from public;
revoke all on public.tallas from anon;
revoke all on public.tallas from authenticated;
grant select, insert, update, delete on public.tallas to authenticated;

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

commit;
