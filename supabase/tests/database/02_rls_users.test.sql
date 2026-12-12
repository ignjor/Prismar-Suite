-- RLS de public.users por rol: lectura propia, lectura global de Admin y
-- denegación total de escrituras desde el cliente.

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
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'sin-perfil@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

-- Admin --------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is(public.current_app_role(), 'admin', 'Admin obtiene su rol desde public.users');
select is((select count(*) from public.users), 3::bigint, 'Admin puede leer todos los perfiles');

reset role;

-- Manager ------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is(public.current_app_role(), 'manager', 'Manager obtiene su rol');
select is((select count(*) from public.users), 1::bigint, 'Manager solo ve su propio perfil');
select is(
  (select count(*) from public.users where id = '11111111-1111-1111-1111-111111111111'),
  0::bigint,
  'Manager no ve el perfil del Admin'
);
select is(
  (select count(*) from public.users where id = '33333333-3333-3333-3333-333333333333'),
  0::bigint,
  'Manager no ve el perfil de otro usuario'
);

reset role;

-- Usuario ------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(public.current_app_role(), 'user', 'User obtiene su rol');
select is((select count(*) from public.users), 1::bigint, 'User solo ve su propio perfil');
select is(
  (select count(*) from public.users where id = '11111111-1111-1111-1111-111111111111'),
  0::bigint,
  'User no ve el perfil del Admin'
);

reset role;

-- Cuenta autenticada sin perfil -------------------------------------------

select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
set local role authenticated;

select is(public.current_app_role(), null, 'Una cuenta sin perfil no tiene rol');
select is((select count(*) from public.users), 0::bigint, 'Una cuenta sin perfil no ve ningún perfil');

reset role;

-- Escrituras directas denegadas -------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('55555555-5555-5555-5555-555555555555', 'admin', 'Eva', 'Elevada', 'eva@prismar.test') $$,
  '42501',
  null,
  'Admin no puede insertar perfiles directamente desde el cliente'
);
select throws_ok(
  $$ update public.users set role = 'admin' where id = '33333333-3333-3333-3333-333333333333' $$,
  '42501',
  null,
  'Admin no puede actualizar perfiles directamente'
);
select throws_ok(
  $$ delete from public.users where id = '33333333-3333-3333-3333-333333333333' $$,
  '42501',
  null,
  'Admin no puede eliminar perfiles directamente'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('66666666-6666-6666-6666-666666666666', 'user', 'Nuevo', 'Usuario', 'nuevo@prismar.test') $$,
  '42501',
  null,
  'Manager no puede insertar perfiles'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ update public.users set role = 'admin' where id = '33333333-3333-3333-3333-333333333333' $$,
  '42501',
  null,
  'User no puede elevar su propio rol'
);

reset role;

-- Anónimo ------------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.users',
  '42501',
  null,
  'anon no puede leer public.users'
);

reset role;

select * from finish();
rollback;
