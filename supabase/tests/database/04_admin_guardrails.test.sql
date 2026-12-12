-- Integridad y protecciones administrativas de public.users.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(15);

-- Aislamiento: los datos previos del stack local no deben alterar las
-- aserciones. La transacción termina en rollback y los restaura.
alter table public.users disable trigger users_enforce_last_admin;
delete from auth.users;
delete from public.tallas;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin1@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'libre@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin1@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

-- Unicidad y validación ----------------------------------------------------

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', 'Duplicado', 'Correo', 'admin1@prismar.test') $$,
  '23505',
  null,
  'No se puede duplicar un correo electrónico'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', 'Mayus', 'Correo', 'ADMIN2@PRISMAR.TEST') $$,
  '23514',
  null,
  'El correo debe estar normalizado en minúsculas'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', 'Espacio', 'Correo', ' nuevo@prismar.test ') $$,
  '23514',
  null,
  'El correo no admite espacios alrededor'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'owner', 'Rol', 'Invalido', 'rol@prismar.test') $$,
  '23514',
  null,
  'Solo se admiten los roles admin, manager y user'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', '   ', 'Vacio', 'vacio@prismar.test') $$,
  '23514',
  null,
  'El nombre no puede estar vacío'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', repeat('a', 81), 'Largo', 'largo@prismar.test') $$,
  '23514',
  null,
  'El nombre tiene una longitud máxima'
);

select throws_ok(
  $$ insert into public.users (id, role, nombre, apellido, email)
     values ('44444444-4444-4444-4444-444444444444', 'user', 'Correo', 'Invalido', 'sin-arroba') $$,
  '23514',
  null,
  'El formato del correo se valida en la base de datos'
);

-- Protección del último administrador -------------------------------------

select throws_ok(
  $$ delete from public.users where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514',
  'No se puede eliminar ni degradar al último administrador.',
  'No se puede eliminar al último Admin'
);

select throws_ok(
  $$ update public.users set role = 'user' where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514',
  'No se puede eliminar ni degradar al último administrador.',
  'No se puede degradar al último Admin'
);

select lives_ok(
  $$ update public.users set role = 'admin' where id = '22222222-2222-2222-2222-222222222222' $$,
  'Se puede promover un segundo Admin'
);

select lives_ok(
  $$ delete from public.users where id = '11111111-1111-1111-1111-111111111111' $$,
  'Con dos administradores se puede eliminar uno'
);

select throws_ok(
  $$ update public.users set role = 'manager' where id = '22222222-2222-2222-2222-222222222222' $$,
  '23514',
  'No se puede eliminar ni degradar al último administrador.',
  'El nuevo Admin queda protegido como último administrador'
);

-- Cascada desde Supabase Auth ---------------------------------------------

select lives_ok(
  $$ delete from auth.users where id = '33333333-3333-3333-3333-333333333333' $$,
  'Al eliminar una cuenta Auth se elimina su perfil'
);

select is(
  (select count(*) from public.users where id = '33333333-3333-3333-3333-333333333333'),
  0::bigint,
  'El perfil de la cuenta eliminada ya no existe'
);

select throws_ok(
  $$ delete from auth.users where id = '22222222-2222-2222-2222-222222222222' $$,
  '23514',
  'No se puede eliminar ni degradar al último administrador.',
  'La cascada de Auth tampoco puede eliminar al último Admin'
);

select * from finish();
rollback;
