-- PRISMAR SUITE · Empresas: creación segura, normalización y RLS
-- -----------------------------------------------------------------------------
-- Migración definitiva. Sustituye a 20261212000200_secure_empresas_rls.sql,
-- que solo configuraba RLS de forma condicional y no versionaba la tabla.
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
-- Si public.empresas ya existe, revisa y elimina manualmente la tabla vacía
-- antes de aplicarla, siguiendo la estrategia de consolidación del informe.

begin;

create table public.empresas (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now(),

  constraint empresas_pkey primary key (id),
  constraint empresas_nombre_unique unique (nombre),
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
