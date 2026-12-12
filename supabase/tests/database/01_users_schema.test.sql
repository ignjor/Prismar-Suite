-- Pruebas de esquema y privilegios de public.users.
-- Ejecutar con: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(41);

-- Estructura ---------------------------------------------------------------

select has_table('public', 'users', 'Existe public.users');
select has_pk('public', 'users', 'public.users tiene clave primaria');
select col_is_pk('public', 'users', 'id', 'id es la clave primaria');

select col_type_is('public', 'users', 'id', 'uuid', 'id es uuid');
select col_type_is('public', 'users', 'role', 'text', 'role es text');
select col_type_is('public', 'users', 'nombre', 'text', 'nombre es text');
select col_type_is('public', 'users', 'apellido', 'text', 'apellido es text');
select col_type_is('public', 'users', 'email', 'text', 'email es text');

select col_not_null('public', 'users', 'id', 'id es obligatorio');
select col_not_null('public', 'users', 'role', 'role es obligatorio');
select col_not_null('public', 'users', 'nombre', 'nombre es obligatorio');
select col_not_null('public', 'users', 'apellido', 'apellido es obligatorio');
select col_not_null('public', 'users', 'email', 'email es obligatorio');

-- Restricciones ------------------------------------------------------------

select ok(
  exists (
    select 1
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
      and con.conname = 'users_role_check' and con.contype = 'c'
  ),
  'Restringe los roles admitidos'
);
select ok(
  exists (
    select 1
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
      and con.conname = 'users_nombre_check' and con.contype = 'c'
  ),
  'Valida el nombre'
);
select ok(
  exists (
    select 1
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
      and con.conname = 'users_apellido_check' and con.contype = 'c'
  ),
  'Valida el apellido'
);
select ok(
  exists (
    select 1
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
      and con.conname = 'users_email_canonical_check' and con.contype = 'c'
  ),
  'Exige email normalizado'
);
select ok(
  exists (
    select 1
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
      and con.conname = 'users_email_format_check' and con.contype = 'c'
  ),
  'Valida el formato del email'
);
select has_index('public', 'users', 'users_email_unique', 'El correo es único');

select has_fk('public', 'users', 'public.users tiene clave foránea');
select fk_ok('public', 'users', 'id', 'auth', 'users', 'id', 'FK hacia auth.users(id)');
select is(
  (
    select con.confdeltype
    from pg_catalog.pg_constraint con
    where con.conname = 'users_id_fkey'
  ),
  'c'::"char",
  'La FK usa ON DELETE CASCADE'
);

-- Funciones ----------------------------------------------------------------

select is(
  (
    select count(*)::integer
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'current_app_role'
  ),
  1,
  'Existe public.current_app_role()'
);

select is(
  (
    select p.pronargs
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'current_app_role'
  ),
  0::smallint,
  'current_app_role no acepta parámetros'
);

select is(
  (
    select p.prosecdef
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'current_app_role'
  ),
  true,
  'current_app_role es SECURITY DEFINER'
);

select ok(
  (
    select exists (
      select 1
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      cross join lateral unnest(coalesce(p.proconfig, array[]::text[])) as cfg
      where n.nspname = 'public'
        and p.proname = 'current_app_role'
        and cfg like 'search_path=%'
    )
  ),
  'current_app_role fija un search_path seguro'
);

select is(
  (
    select p.prorettype::regtype::text
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'current_app_role'
  ),
  'text',
  'current_app_role devuelve text'
);

-- Triggers -----------------------------------------------------------------

select has_trigger(
  'public',
  'users',
  'users_enforce_last_admin',
  'Existe la protección del último administrador'
);
select has_trigger(
  'public',
  'users',
  'users_set_updated_at',
  'Existe el trigger de updated_at'
);

-- RLS, políticas y privilegios --------------------------------------------

select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
  ),
  true,
  'RLS habilitado en public.users'
);

select is(
  (
    select c.relforcerowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
  ),
  false,
  'FORCE RLS desactivado (necesario para la función SECURITY DEFINER)'
);

select is(
  (
    select array_agg(p.polname::text order by p.polname)
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
  ),
  array['users_select_own_or_admin']::text[],
  'Solo existe la política de lectura'
);

select is(
  (
    select p.polcmd
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
  ),
  'r'::"char",
  'La política es de SELECT'
);

select is(
  (
    select p.polroles
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'users'
  ),
  array(select r.oid from pg_catalog.pg_roles r where r.rolname = 'authenticated'),
  'La política aplica solo a authenticated'
);

select ok(
  has_table_privilege('authenticated', 'public.users', 'SELECT'),
  'authenticated puede consultar (RLS filtra filas)'
);
select ok(
  not has_table_privilege('authenticated', 'public.users', 'INSERT'),
  'authenticated no puede insertar perfiles'
);
select ok(
  not has_table_privilege('authenticated', 'public.users', 'UPDATE'),
  'authenticated no puede actualizar perfiles'
);
select ok(
  not has_table_privilege('authenticated', 'public.users', 'DELETE'),
  'authenticated no puede eliminar perfiles'
);
select ok(
  not has_table_privilege('anon', 'public.users', 'SELECT'),
  'anon no puede leer perfiles'
);

select ok(
  has_function_privilege('authenticated', 'public.current_app_role()', 'EXECUTE'),
  'authenticated puede ejecutar current_app_role'
);
select ok(
  not has_function_privilege('anon', 'public.current_app_role()', 'EXECUTE'),
  'anon no puede ejecutar current_app_role'
);

select * from finish();
rollback;
