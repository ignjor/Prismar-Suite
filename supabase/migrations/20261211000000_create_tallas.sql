-- PRISMAR SUITE · Módulo Tallas
-- -----------------------------------------------------------------------------
-- ESTADO: PENDIENTE DE REVISIÓN. Este archivo NO se ha ejecutado.
--
-- Motivo: en el proyecto Supabase conectado no existe la tabla public.tallas
-- (la API responde PGRST205: "Could not find the table 'public.tallas'"), por lo
-- que tampoco existen sus políticas RLS. El frontend ya espera esta estructura:
--   * id         -> clave primaria usada para identificar cada registro.
--   * nombre     -> único dato funcional de la talla.
--   * created_at -> marca de creación, misma convención que public.empresas.
--
-- Revisar y ejecutar manualmente en el SQL Editor de Supabase con un rol
-- administrativo. No se ha aplicado ningún cambio automáticamente.

begin;

create table if not exists public.tallas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now(),
  constraint tallas_nombre_unique unique (nombre),
  constraint tallas_nombre_not_blank check (length(btrim(nombre)) > 0)
);

comment on table public.tallas is 'Tallas disponibles para los productos de Prismar.';

alter table public.tallas enable row level security;

-- Todas las operaciones del módulo se ejecutan con la sesión del usuario
-- autenticado (rol authenticated). El rol anon no recibe ningún privilegio.
revoke all on public.tallas from anon;
grant select, insert, update, delete on public.tallas to authenticated;

-- NOTA DE REVISIÓN SOBRE ROLES:
-- El proyecto todavía no tiene un modelo de roles en la base de datos (no existen
-- tablas de perfiles, usuarios ni roles). Mientras ese modelo no exista, estas
-- políticas limitan el acceso a usuarios autenticados sin distinguir rol.
-- Cuando se implemente el RBAC, deben restringirse según la matriz de permisos
-- del README (Admin y Manager administran catálogos; Tienda solo lee productos)
-- y revisarse antes de pasar a producción.

drop policy if exists "tallas_select_authenticated" on public.tallas;
create policy "tallas_select_authenticated"
  on public.tallas for select
  to authenticated
  using (true);

drop policy if exists "tallas_insert_authenticated" on public.tallas;
create policy "tallas_insert_authenticated"
  on public.tallas for insert
  to authenticated
  with check (true);

drop policy if exists "tallas_update_authenticated" on public.tallas;
create policy "tallas_update_authenticated"
  on public.tallas for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "tallas_delete_authenticated" on public.tallas;
create policy "tallas_delete_authenticated"
  on public.tallas for delete
  to authenticated
  using (true);

commit;
