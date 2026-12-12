-- PRISMAR SUITE · RLS de public.empresas por rol
-- -----------------------------------------------------------------------------
-- Matriz solicitada: Admin CRUD, Manager CRUD, User sin acceso.
--
-- BLOQUEO CONOCIDO: la estructura real de public.empresas no pudo verificarse
-- (sin acceso administrativo al proyecto remoto). Estas políticas no dependen de
-- columnas: solo del rol del perfil, por lo que no se inventan columnas ni
-- relaciones. Antes de aplicarlas en remoto, revisa las políticas existentes y
-- confirma que ninguna otra aplicación depende de ellas.
--
-- La migración es un no-op si la tabla no existe (por ejemplo, en un entorno
-- local creado solo con las migraciones versionadas). La migración base de
-- empresas sigue pendiente (MEJORAS.md DATA-05).

begin;

do $$
declare
  existing_policy text;
begin
  if pg_catalog.to_regclass('public.empresas') is null then
    raise notice 'public.empresas no existe: se omite la configuración de RLS.';
    return;
  end if;

  execute 'alter table public.empresas enable row level security';
  execute 'revoke all on public.empresas from public';
  execute 'revoke all on public.empresas from anon';
  execute 'revoke all on public.empresas from authenticated';
  execute 'grant select, insert, update, delete on public.empresas to authenticated';

  for existing_policy in
    select p.polname
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'empresas'
  loop
    execute format('drop policy %I on public.empresas', existing_policy);
  end loop;

  execute $policy$
    create policy "empresas_select_roles"
      on public.empresas
      for select
      to authenticated
      using (public.current_app_role() in ('admin', 'manager'))
  $policy$;

  execute $policy$
    create policy "empresas_insert_roles"
      on public.empresas
      for insert
      to authenticated
      with check (public.current_app_role() in ('admin', 'manager'))
  $policy$;

  execute $policy$
    create policy "empresas_update_roles"
      on public.empresas
      for update
      to authenticated
      using (public.current_app_role() in ('admin', 'manager'))
      with check (public.current_app_role() in ('admin', 'manager'))
  $policy$;

  execute $policy$
    create policy "empresas_delete_roles"
      on public.empresas
      for delete
      to authenticated
      using (public.current_app_role() in ('admin', 'manager'))
  $policy$;
end;
$$;

commit;
