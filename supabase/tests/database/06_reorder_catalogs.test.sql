-- Orden manual de Tallas/Empresas:
-- asignación automática al final, RPC atómicas y permisos por rol.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(38);

-- Aislamiento transaccional.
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

insert into public.tallas (nombre) values ('S'), ('M'), ('L'), ('XL');
insert into public.empresas (nombre) values ('A'), ('B'), ('C'), ('D');

-- Estructura ---------------------------------------------------------------

select col_not_null('public', 'tallas', 'order', 'tallas."order" es obligatorio');
select has_index(
  'public',
  'tallas',
  'tallas_order_unique',
  'tallas."order" es único'
);
select has_trigger(
  'public',
  'tallas',
  'tallas_assign_order',
  'Existe el trigger de asignación de orden en tallas'
);
select col_not_null('public', 'empresas', 'order', 'empresas."order" es obligatorio');
select has_index(
  'public',
  'empresas',
  'empresas_order_unique',
  'empresas."order" es único'
);
select has_trigger(
  'public',
  'empresas',
  'empresas_assign_order',
  'Existe el trigger de asignación de orden en empresas'
);

-- Un registro nuevo siempre queda al final --------------------------------

insert into public.tallas (nombre) values ('NEW');
select is(
  (select "order" from public.tallas where nombre = 'NEW'),
  5::bigint,
  'Una talla nueva recibe MAX("order") + 1'
);
delete from public.tallas where nombre = 'NEW';

insert into public.empresas (nombre) values ('E');
select is(
  (select "order" from public.empresas where nombre = 'E'),
  5::bigint,
  'Una empresa nueva recibe MAX("order") + 1'
);
delete from public.empresas where nombre = 'E';

-- Admin: los cuatro movimientos en Tallas --------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'M'), 'up') $$,
  'Admin puede subir una talla'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'M,S,L,XL',
  'Subir intercambia con la talla anterior'
);

select lives_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'M'), 'down') $$,
  'Admin puede bajar una talla'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'S,M,L,XL',
  'Bajar intercambia con la talla siguiente'
);

select lives_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'XL'), 'first') $$,
  'Admin puede subir una talla al principio'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'XL,S,M,L',
  'Subir al principio mueve la talla a la primera posición'
);

select lives_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'XL'), 'last') $$,
  'Admin puede bajar una talla al final'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'S,M,L,XL',
  'Bajar al final mueve la talla a la última posición'
);

reset role;

-- Manager: los cuatro movimientos en Empresas ----------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'B'), 'up') $$,
  'Manager puede subir una empresa'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'B,A,C,D',
  'Subir intercambia con la empresa anterior'
);

select lives_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'B'), 'down') $$,
  'Manager puede bajar una empresa'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'A,B,C,D',
  'Bajar intercambia con la empresa siguiente'
);

select lives_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'D'), 'first') $$,
  'Manager puede subir una empresa al principio'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'D,A,B,C',
  'Subir al principio mueve la empresa a la primera posición'
);

select lives_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'D'), 'last') $$,
  'Manager puede bajar una empresa al final'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'A,B,C,D',
  'Bajar al final mueve la empresa a la última posición'
);

reset role;

-- Admin y Manager pueden reordenar ambas tablas ---------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'B'), 'up') $$,
  'Admin puede reordenar empresas'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'B,A,C,D',
  'El reordenamiento de Admin persiste en empresas'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'M'), 'up') $$,
  'Manager puede reordenar tallas'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'M,S,L,XL',
  'El reordenamiento de Manager persiste en tallas'
);

reset role;

-- Editar el nombre no cambia la posición ----------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

update public.tallas set nombre = 'M-EDIT' where nombre = 'M';
select is(
  (select "order" from public.tallas where nombre = 'M-EDIT'),
  1::bigint,
  'Editar el nombre de una talla conserva su posición'
);
update public.tallas set nombre = 'M' where nombre = 'M-EDIT';

update public.empresas set nombre = 'B-EDIT' where nombre = 'B';
select is(
  (select "order" from public.empresas where nombre = 'B-EDIT'),
  1::bigint,
  'Editar el nombre de una empresa conserva su posición'
);
update public.empresas set nombre = 'B' where nombre = 'B-EDIT';

-- Límites: primera no sube y última no baja -------------------------------

select public.reorder_talla(
  (select id from public.tallas where nombre = 'M'),
  'up'
);
select public.reorder_empresa(
  (select id from public.empresas where nombre = 'D'),
  'down'
);

select is(
  (select string_agg(nombre, ',' order by "order") from public.tallas),
  'M,S,L,XL',
  'Subir la primera talla no cambia el orden'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.empresas),
  'B,A,C,D',
  'Bajar la última empresa no cambia el orden'
);

reset role;

-- User: solo lectura, sin RPC de reordenamiento ---------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*) from public.tallas),
  4::bigint,
  'User puede consultar tallas'
);
select is(
  (select count(*) from public.empresas),
  4::bigint,
  'User puede consultar empresas'
);
select throws_ok(
  $$ select public.reorder_talla((select id from public.tallas where nombre = 'M'), 'up') $$,
  '42501',
  null,
  'User no puede ejecutar reorder_talla'
);
select throws_ok(
  $$ select public.reorder_empresa((select id from public.empresas where nombre = 'B'), 'up') $$,
  '42501',
  null,
  'User no puede ejecutar reorder_empresa'
);

reset role;

-- Anónimo: sin EXECUTE sobre las RPC ---------------------------------------

set local role anon;

select throws_ok(
  $$ select public.reorder_talla('00000000-0000-0000-0000-000000000000'::uuid, 'up') $$,
  '42501',
  null,
  'anon no puede ejecutar reorder_talla'
);
select throws_ok(
  $$ select public.reorder_empresa('00000000-0000-0000-0000-000000000000'::uuid, 'up') $$,
  '42501',
  null,
  'anon no puede ejecutar reorder_empresa'
);

reset role;

select * from finish();
rollback;

