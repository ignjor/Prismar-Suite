-- Normalización UPPERCASE, unicidad y RLS de public.tallas por rol:
-- Admin y Manager CRUD; User solo lectura; anon sin acceso.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(33);

-- Aislamiento: los datos previos del stack local no deben alterar las
-- aserciones. La transacción termina en rollback y los restaura.
alter table public.users disable trigger users_enforce_last_admin;
delete from auth.users;
delete from public.tallas;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

-- Los valores se insertan en minúsculas a propósito: el trigger debe
-- almacenarlos en UPPERCASE.
insert into public.tallas (nombre) values ('s'), ('m'), ('xl');

-- Estructura y protecciones -------------------------------------------------

select has_table('public', 'tallas', 'Existe public.tallas');
select has_pk('public', 'tallas', 'public.tallas tiene clave primaria');
select col_not_null('public', 'tallas', 'nombre', 'nombre es obligatorio');
select has_trigger(
  'public',
  'tallas',
  'tallas_normalize_nombre',
  'Existe el trigger de normalización'
);
select has_index(
  'public',
  'tallas',
  'tallas_nombre_unique',
  'El nombre normalizado es único'
);
select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tallas'
  ),
  true,
  'RLS habilitado en public.tallas'
);
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tallas'
  ),
  4,
  'Existen exactamente cuatro políticas'
);
select ok(
  not has_table_privilege('anon', 'public.tallas', 'SELECT'),
  'anon no tiene privilegios sobre tallas'
);
select ok(
  has_table_privilege('authenticated', 'public.tallas', 'INSERT'),
  'authenticated conserva el privilegio INSERT (RLS decide por rol)'
);

-- Normalización y unicidad --------------------------------------------------

select is(
  (select count(*) from public.tallas where nombre = 'S'),
  1::bigint,
  'La talla insertada como s se almacena como S'
);
select is(
  (select count(*) from public.tallas where nombre = 'M'),
  1::bigint,
  'La talla insertada como m se almacena como M'
);
select is(
  (select count(*) from public.tallas where nombre = 'XL'),
  1::bigint,
  'La talla insertada como xl se almacena como XL'
);
select throws_ok(
  $$ insert into public.tallas (nombre) values ('S') $$,
  '23505',
  null,
  'No se puede duplicar S'
);
select throws_ok(
  $$ insert into public.tallas (nombre) values ('s ') $$,
  '23505',
  null,
  'No se puede duplicar s con espacio final'
);
select throws_ok(
  $$ insert into public.tallas (nombre) values ('   ') $$,
  '23514',
  null,
  'No se puede insertar una talla vacía o solo con espacios'
);
select lives_ok(
  $$ update public.tallas set nombre = '  xl  ' where nombre = 'XL' $$,
  'Se puede editar una talla existente'
);
select is(
  (select count(*) from public.tallas where nombre = 'XL'),
  1::bigint,
  'La edición con minúsculas y espacios se normaliza a XL'
);
select throws_ok(
  $$ update public.tallas set nombre = 's' where nombre = 'M' $$,
  '23505',
  null,
  'La edición no permite duplicar una talla existente'
);

-- Admin ---------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 3::bigint, 'Admin lee las tallas');
select lives_ok(
  $$ insert into public.tallas (nombre) values ('admin-test') $$,
  'Admin puede insertar tallas'
);
select lives_ok(
  $$ update public.tallas set nombre = 'admin-test-2' where nombre = 'ADMIN-TEST' $$,
  'Admin puede actualizar tallas'
);
select lives_ok(
  $$ delete from public.tallas where nombre = 'ADMIN-TEST-2' $$,
  'Admin puede eliminar tallas'
);

reset role;

-- Manager -------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 3::bigint, 'Manager lee las tallas');
select lives_ok(
  $$ insert into public.tallas (nombre) values ('manager-test') $$,
  'Manager puede insertar tallas'
);
select lives_ok(
  $$ update public.tallas set nombre = 'manager-test-2' where nombre = 'MANAGER-TEST' $$,
  'Manager puede actualizar tallas'
);
select lives_ok(
  $$ delete from public.tallas where nombre = 'MANAGER-TEST-2' $$,
  'Manager puede eliminar tallas'
);

reset role;

-- User ----------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 3::bigint, 'User puede leer las tallas');
select is(
  (select count(*) from public.tallas where nombre in ('S', 'M', 'XL')),
  3::bigint,
  'User ve los registros del catálogo en UPPERCASE'
);
select throws_ok(
  $$ insert into public.tallas (nombre) values ('USER-TEST') $$,
  '42501',
  null,
  'User no puede insertar tallas'
);
select is_empty(
  $$ with changed as (
       update public.tallas set nombre = 'NO-AUTORIZADO' where nombre = 'S' returning id
     )
     select id from changed $$,
  'User no puede actualizar tallas (0 filas afectadas)'
);
select is_empty(
  $$ with removed as (
       delete from public.tallas where nombre = 'M' returning id
     )
     select id from removed $$,
  'User no puede eliminar tallas (0 filas afectadas)'
);
select is(
  (select count(*) from public.tallas where nombre in ('S', 'M', 'XL')),
  3::bigint,
  'El catálogo permanece intacto tras los intentos de escritura de User'
);

reset role;

-- Anónimo -------------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.tallas',
  '42501',
  null,
  'anon no puede leer tallas'
);

reset role;

select * from finish();
rollback;
