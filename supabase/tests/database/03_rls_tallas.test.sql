-- RLS de public.tallas por rol:
-- Admin y Manager CRUD; User solo lectura; anon sin acceso.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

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

insert into public.tallas (nombre) values ('S'), ('M');

-- Privilegios de tabla -----------------------------------------------------

select ok(
  has_table_privilege('authenticated', 'public.tallas', 'INSERT'),
  'authenticated conserva el privilegio INSERT (RLS decide por rol)'
);
select ok(
  not has_table_privilege('anon', 'public.tallas', 'SELECT'),
  'anon no tiene privilegios sobre tallas'
);

-- Admin --------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 2::bigint, 'Admin lee las tallas');
select lives_ok(
  $$ insert into public.tallas (nombre) values ('ADMIN-TEST') $$,
  'Admin puede insertar tallas'
);
select lives_ok(
  $$ update public.tallas set nombre = 'ADMIN-TEST-2' where nombre = 'ADMIN-TEST' $$,
  'Admin puede actualizar tallas'
);
select lives_ok(
  $$ delete from public.tallas where nombre = 'ADMIN-TEST-2' $$,
  'Admin puede eliminar tallas'
);

reset role;

-- Manager ------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 2::bigint, 'Manager lee las tallas');
select lives_ok(
  $$ insert into public.tallas (nombre) values ('MANAGER-TEST') $$,
  'Manager puede insertar tallas'
);
select lives_ok(
  $$ update public.tallas set nombre = 'MANAGER-TEST-2' where nombre = 'MANAGER-TEST' $$,
  'Manager puede actualizar tallas'
);
select lives_ok(
  $$ delete from public.tallas where nombre = 'MANAGER-TEST-2' $$,
  'Manager puede eliminar tallas'
);

reset role;

-- User ---------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.tallas), 2::bigint, 'User puede leer las tallas');
select is(
  (select count(*) from public.tallas where nombre in ('S', 'M')),
  2::bigint,
  'User ve los registros del catálogo'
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
  (select count(*) from public.tallas where nombre in ('S', 'M')),
  2::bigint,
  'El catálogo permanece intacto tras los intentos de escritura de User'
);

reset role;

-- Anónimo ------------------------------------------------------------------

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
