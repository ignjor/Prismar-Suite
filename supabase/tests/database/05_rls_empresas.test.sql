-- Normalización UPPERCASE, unicidad y RLS de public.empresas por rol:
-- Admin y Manager CRUD; User solo lectura; anon sin acceso.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(35);

-- Aislamiento: los datos previos del stack local no deben alterar las
-- aserciones. La transacción termina en rollback y los restaura.
alter table public.users disable trigger users_enforce_last_admin;
delete from auth.users;
delete from public.tallas;
delete from public.empresas;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

-- Los valores se insertan con distinto uso de mayúsculas a propósito.
insert into public.empresas (nombre) values
  ('Prismar'),
  ('Colegio San José'),
  ('empresa abc');

-- Estructura y protecciones -------------------------------------------------

select has_table('public', 'empresas', 'Existe public.empresas');
select has_pk('public', 'empresas', 'public.empresas tiene clave primaria');
select col_not_null('public', 'empresas', 'nombre', 'nombre es obligatorio');
select has_trigger(
  'public',
  'empresas',
  'empresas_normalize_nombre',
  'Existe el trigger de normalización'
);
select has_index(
  'public',
  'empresas',
  'empresas_nombre_unique',
  'El nombre normalizado es único'
);
select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'empresas'
  ),
  true,
  'RLS habilitado en public.empresas'
);
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'empresas'
  ),
  4,
  'Existen exactamente cuatro políticas'
);
select ok(
  not has_table_privilege('anon', 'public.empresas', 'SELECT'),
  'anon no tiene privilegios sobre empresas'
);
select ok(
  has_table_privilege('authenticated', 'public.empresas', 'SELECT'),
  'authenticated puede consultar empresas (RLS filtra filas)'
);
select ok(
  has_table_privilege('authenticated', 'public.empresas', 'INSERT'),
  'authenticated conserva el privilegio INSERT (RLS decide por rol)'
);

-- Normalización y unicidad --------------------------------------------------

select is(
  (select count(*) from public.empresas where nombre = 'PRISMAR'),
  1::bigint,
  'Prismar se almacena como PRISMAR'
);
select is(
  (select count(*) from public.empresas where nombre = 'COLEGIO SAN JOSÉ'),
  1::bigint,
  'Colegio San José se almacena como COLEGIO SAN JOSÉ'
);
select is(
  (select count(*) from public.empresas where nombre = 'EMPRESA ABC'),
  1::bigint,
  'empresa abc se almacena como EMPRESA ABC'
);
select throws_ok(
  $$ insert into public.empresas (nombre) values ('PRISMAR') $$,
  '23505',
  null,
  'No se puede duplicar PRISMAR'
);
select throws_ok(
  $$ insert into public.empresas (nombre) values ('prismar ') $$,
  '23505',
  null,
  'No se puede duplicar prismar con espacio final'
);
select throws_ok(
  $$ insert into public.empresas (nombre) values ('   ') $$,
  '23514',
  null,
  'No se puede insertar una empresa vacía o solo con espacios'
);
select lives_ok(
  $$ update public.empresas set nombre = ' prismar ' where nombre = 'PRISMAR' $$,
  'Se puede editar una empresa existente'
);
select is(
  (select count(*) from public.empresas where nombre = 'PRISMAR'),
  1::bigint,
  'La edición con minúsculas y espacios se normaliza a PRISMAR'
);
select lives_ok(
  $$ update public.empresas set nombre = 'colegio san jose' where nombre = 'COLEGIO SAN JOSÉ' $$,
  'La edición acepta un nombre con otra capitalización'
);
select is(
  (select count(*) from public.empresas where nombre = 'COLEGIO SAN JOSE'),
  1::bigint,
  'La edición se almacena en UPPERCASE'
);

-- Admin ---------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.empresas), 3::bigint, 'Admin lee las empresas');
select lives_ok(
  $$ insert into public.empresas (nombre) values ('admin empresa') $$,
  'Admin puede insertar empresas'
);
select lives_ok(
  $$ update public.empresas set nombre = 'admin empresa 2' where nombre = 'ADMIN EMPRESA' $$,
  'Admin puede actualizar empresas'
);
select lives_ok(
  $$ delete from public.empresas where nombre = 'ADMIN EMPRESA 2' $$,
  'Admin puede eliminar empresas'
);

reset role;

-- Manager -------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.empresas), 3::bigint, 'Manager lee las empresas');
select lives_ok(
  $$ insert into public.empresas (nombre) values ('manager empresa') $$,
  'Manager puede insertar empresas'
);
select lives_ok(
  $$ update public.empresas set nombre = 'manager empresa 2' where nombre = 'MANAGER EMPRESA' $$,
  'Manager puede actualizar empresas'
);
select lives_ok(
  $$ delete from public.empresas where nombre = 'MANAGER EMPRESA 2' $$,
  'Manager puede eliminar empresas'
);

reset role;

-- User ----------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.empresas), 3::bigint, 'User puede leer las empresas');
select is(
  (select count(*) from public.empresas where nombre = 'PRISMAR'),
  1::bigint,
  'User ve las empresas en UPPERCASE'
);
select throws_ok(
  $$ insert into public.empresas (nombre) values ('USER EMPRESA') $$,
  '42501',
  null,
  'User no puede insertar empresas'
);
select is_empty(
  $$ with changed as (
       update public.empresas set nombre = 'NO AUTORIZADO' where nombre = 'PRISMAR' returning id
     )
     select id from changed $$,
  'User no puede actualizar empresas (0 filas afectadas)'
);
select is_empty(
  $$ with removed as (
       delete from public.empresas where nombre = 'EMPRESA ABC' returning id
     )
     select id from removed $$,
  'User no puede eliminar empresas (0 filas afectadas)'
);
select is(
  (select count(*) from public.empresas),
  3::bigint,
  'El catálogo permanece intacto tras los intentos de escritura de User'
);

reset role;

-- Anónimo -------------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.empresas',
  '42501',
  null,
  'anon no puede leer empresas'
);

reset role;

select * from finish();
rollback;
