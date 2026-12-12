-- PRISMAR SUITE · Tallas: creación segura, normalización y RLS
-- -----------------------------------------------------------------------------
-- Migración definitiva. Sustituye a las migraciones separadas:
--   * 20261211000000_create_tallas.sql      (creación con RLS permisivo)
--   * 20261212000100_secure_tallas_rls.sql  (RLS correctivo posterior)
--
-- Incluye desde la creación:
--   * Tabla, clave primaria, restricciones e índice único.
--   * Normalización UPPERCASE y trim en INSERT/UPDATE mediante trigger.
--   * Rechazo de nombres vacíos o compuestos solo por espacios.
--   * Unicidad sobre el valor ya normalizado (segura ante concurrencia).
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
  created_at timestamptz not null default now(),

  constraint tallas_pkey primary key (id),
  constraint tallas_nombre_unique unique (nombre),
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
