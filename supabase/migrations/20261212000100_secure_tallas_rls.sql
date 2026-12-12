-- PRISMAR SUITE · RLS de public.tallas por rol
-- -----------------------------------------------------------------------------
-- Corrige RLS-01: sustituye las políticas permisivas de
-- 20261211000000_create_tallas.sql (usando `using (true)` para cualquier
-- `authenticated`) por una matriz basada en public.current_app_role().
--
-- Matriz definitiva:
--   SELECT  admin, manager, user
--   INSERT  admin, manager
--   UPDATE  admin, manager
--   DELETE  admin, manager
--   anon    sin acceso
--
-- Se eliminan TODAS las políticas previas de la tabla (incluidas posibles
-- políticas creadas fuera de las migraciones) para no dejar reglas residuales
-- que amplíen permisos. No se edita la migración original.
--
-- Nota sobre PostgreSQL: el rol `authenticated` comparte privilegios de tabla y
-- la distinción real la aplica RLS. Sin una política que permita INSERT/
-- UPDATE/DELETE, la operación falla (INSERT) o afecta a 0 filas (UPDATE/DELETE).
-- No se activa FORCE ROW LEVEL SECURITY: el propietario sigue siendo postgres,
-- que es el rol usado por tareas internas de Supabase; los clientes entran como
-- anon/authenticated y sí quedan sujetos a RLS.

begin;

alter table public.tallas enable row level security;

revoke all on public.tallas from public;
revoke all on public.tallas from anon;
revoke all on public.tallas from authenticated;
grant select, insert, update, delete on public.tallas to authenticated;

do $$
declare
  existing_policy text;
begin
  for existing_policy in
    select p.polname
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'tallas'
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

commit;
