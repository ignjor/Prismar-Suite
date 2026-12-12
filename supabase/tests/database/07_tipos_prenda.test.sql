-- Tipos de prenda: normalización UPPERCASE, plantilla de medidas JSONB,
-- orden manual, RPC de reordenamiento y RLS por rol.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(59);

-- Aislamiento: los datos del stack local no alteran las aserciones. La
-- transacción termina en rollback y los restaura.
alter table public.users disable trigger users_enforce_last_admin;
delete from auth.users;
delete from public.tipo_prenda;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

-- Los valores se insertan con distinta capitalización y espacios a propósito.
insert into public.tipo_prenda (nombre, medidas) values
  ('falda', '["largo", " ancho "]'),
  ('Buzo Completo', '["LARGO", "ANCHO", "LARGO DE MANGA"]'),
  ('  polar  ', '[]');

-- Estructura y protecciones -------------------------------------------------

select has_table('public', 'tipo_prenda', 'Existe public.tipo_prenda');
select has_pk('public', 'tipo_prenda', 'public.tipo_prenda tiene clave primaria');
select col_not_null('public', 'tipo_prenda', 'nombre', 'nombre es obligatorio');
select col_not_null('public', 'tipo_prenda', 'medidas', 'medidas es obligatorio');
select col_not_null('public', 'tipo_prenda', 'order', '"order" es obligatorio');
select col_has_default('public', 'tipo_prenda', 'medidas', 'medidas tiene valor predeterminado');
select has_trigger(
  'public',
  'tipo_prenda',
  'tipo_prenda_normalize_nombre',
  'Existe el trigger de normalización del nombre'
);
select has_trigger(
  'public',
  'tipo_prenda',
  'tipo_prenda_normalize_medidas',
  'Existe el trigger de normalización de medidas'
);
select has_trigger(
  'public',
  'tipo_prenda',
  'tipo_prenda_assign_order',
  'Existe el trigger de asignación de orden'
);
select has_index(
  'public',
  'tipo_prenda',
  'tipo_prenda_nombre_unique',
  'El nombre normalizado es único'
);
select has_index(
  'public',
  'tipo_prenda',
  'tipo_prenda_order_unique',
  'La posición es única'
);
select has_function(
  'public',
  'tipo_prenda_medidas_canonical',
  array['jsonb'],
  'Existe el predicado canónico de medidas'
);
select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tipo_prenda'
  ),
  true,
  'RLS habilitado en public.tipo_prenda'
);
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tipo_prenda'
  ),
  4,
  'Existen exactamente cuatro políticas'
);
select ok(
  not has_table_privilege('anon', 'public.tipo_prenda', 'SELECT'),
  'anon no tiene privilegios sobre tipo_prenda'
);
select ok(
  has_table_privilege('authenticated', 'public.tipo_prenda', 'SELECT'),
  'authenticated puede consultar tipo_prenda (RLS filtra filas)'
);
select ok(
  has_table_privilege('authenticated', 'public.tipo_prenda', 'INSERT'),
  'authenticated conserva el privilegio INSERT (RLS decide por rol)'
);

-- Normalización del nombre --------------------------------------------------

select is(
  (select count(*) from public.tipo_prenda where nombre = 'FALDA'),
  1::bigint,
  'falda se almacena como FALDA'
);
select is(
  (select count(*) from public.tipo_prenda where nombre = 'BUZO COMPLETO'),
  1::bigint,
  'Buzo Completo se almacena como BUZO COMPLETO'
);
select is(
  (select count(*) from public.tipo_prenda where nombre = 'POLAR'),
  1::bigint,
  'polar con espacios se almacena como POLAR'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre) values ('FALDA') $$,
  '23505',
  null,
  'No se puede duplicar FALDA'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre) values (' falda ') $$,
  '23505',
  null,
  'No se puede duplicar falda con espacios y minúsculas'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre) values ('   ') $$,
  '23514',
  null,
  'No se puede insertar un nombre vacío o solo con espacios'
);
select lives_ok(
  $$ update public.tipo_prenda set nombre = 'falda' where nombre = 'FALDA' $$,
  'Se puede editar un tipo de prenda existente'
);
select is(
  (select count(*) from public.tipo_prenda where nombre = 'FALDA'),
  1::bigint,
  'La edición con minúsculas se normaliza a FALDA'
);
select is(
  (select "order" from public.tipo_prenda where nombre = 'FALDA'),
  1::bigint,
  'Editar el nombre conserva la posición'
);

-- Plantilla de medidas JSONB ------------------------------------------------

select is(
  (select medidas from public.tipo_prenda where nombre = 'FALDA'),
  '["LARGO","ANCHO"]'::jsonb,
  'Las medidas se normalizan a UPPERCASE y sin espacios externos'
);
select is(
  (select medidas from public.tipo_prenda where nombre = 'BUZO COMPLETO'),
  '["LARGO","ANCHO","LARGO DE MANGA"]'::jsonb,
  'Las medidas conservan el orden de ingreso'
);
select is(
  (select medidas from public.tipo_prenda where nombre = 'POLAR'),
  '[]'::jsonb,
  'Se permite guardar un array vacío'
);

insert into public.tipo_prenda (nombre, medidas) values
  ('chaqueta', '[" largo ", "ancho", "LARGO DE MANGA"]');

select is(
  (select medidas from public.tipo_prenda where nombre = 'CHAQUETA'),
  '["LARGO","ANCHO","LARGO DE MANGA"]'::jsonb,
  'Una nueva prenda normaliza cada medida sin alterar el orden'
);

delete from public.tipo_prenda where nombre = 'CHAQUETA';

select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('DUP', '["LARGO","largo"]') $$,
  '23514',
  null,
  'No se admiten medidas duplicadas con distinta capitalización'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('VACIA', '["LARGO","  "]') $$,
  '23514',
  null,
  'No se admiten medidas vacías'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('NUMERO', '[1]') $$,
  '23514',
  null,
  'No se admiten medidas que no sean textos'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('OBJETO', '{"LARGO":"30CM"}') $$,
  '23514',
  null,
  'No se admite un objeto en lugar de un array'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('ANIDADO', '[["LARGO"]]') $$,
  '23514',
  null,
  'No se admiten arrays dentro de las medidas'
);
select is(
  (
    select "order"
    from public.tipo_prenda
    where nombre = 'FALDA'
      and medidas = '["LARGO","ANCHO"]'::jsonb
  ),
  1::bigint,
  'Editar las medidas conserva la posición'
);

-- Orden manual: altas al final ----------------------------------------------

insert into public.tipo_prenda (nombre) values ('PANTALÓN');
select is(
  (select "order" from public.tipo_prenda where nombre = 'PANTALÓN'),
  4::bigint,
  'Un tipo de prenda nuevo recibe MAX("order") + 1'
);

insert into public.tipo_prenda (nombre, "order") values ('POLERA', 99);
select is(
  (select "order" from public.tipo_prenda where nombre = 'POLERA'),
  5::bigint,
  'El "order" enviado por el cliente se ignora'
);

-- Admin: los cuatro movimientos ---------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'PANTALÓN'), 'up') $$,
  'Admin puede subir un tipo de prenda'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tipo_prenda),
  'FALDA,BUZO COMPLETO,PANTALÓN,POLAR,POLERA',
  'Subir intercambia con el registro anterior'
);

select lives_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'PANTALÓN'), 'down') $$,
  'Admin puede bajar un tipo de prenda'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tipo_prenda),
  'FALDA,BUZO COMPLETO,POLAR,PANTALÓN,POLERA',
  'Bajar intercambia con el registro siguiente'
);

select lives_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'POLERA'), 'first') $$,
  'Admin puede subir un tipo de prenda al principio'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tipo_prenda),
  'POLERA,FALDA,BUZO COMPLETO,POLAR,PANTALÓN',
  'Subir al principio mueve el registro a la primera posición'
);

select lives_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'POLERA'), 'last') $$,
  'Admin puede bajar un tipo de prenda al final'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tipo_prenda),
  'FALDA,BUZO COMPLETO,POLAR,PANTALÓN,POLERA',
  'Bajar al final mueve el registro a la última posición'
);

reset role;

-- Manager puede reordenar ---------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'PANTALÓN'), 'up') $$,
  'Manager puede reordenar tipos de prenda'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.tipo_prenda),
  'FALDA,BUZO COMPLETO,PANTALÓN,POLAR,POLERA',
  'El reordenamiento de Manager persiste'
);

reset role;

-- Editar nombre y medidas no altera la posición -----------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ update public.tipo_prenda
     set nombre = 'falda editada', medidas = '["largo", "contorno de cintura"]'
     where nombre = 'FALDA' $$,
  'Admin puede editar el nombre y las medidas'
);
select is(
  (select "order" from public.tipo_prenda where nombre = 'FALDA EDITADA'),
  1::bigint,
  'Editar nombre y medidas conserva la posición'
);
select is(
  (select medidas from public.tipo_prenda where nombre = 'FALDA EDITADA'),
  '["LARGO","CONTORNO DE CINTURA"]'::jsonb,
  'La plantilla de medidas editada conserva el orden y se normaliza'
);

reset role;

-- User: solo lectura --------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*) from public.tipo_prenda),
  5::bigint,
  'User puede consultar los tipos de prenda'
);
select throws_ok(
  $$ insert into public.tipo_prenda (nombre) values ('USER PRENDA') $$,
  '42501',
  null,
  'User no puede insertar tipos de prenda'
);
select is_empty(
  $$ with changed as (
       update public.tipo_prenda set nombre = 'NO AUTORIZADO' where nombre = 'POLAR' returning id
     )
     select id from changed $$,
  'User no puede actualizar tipos de prenda (0 filas afectadas)'
);
select is_empty(
  $$ with removed as (
       delete from public.tipo_prenda where nombre = 'POLAR' returning id
     )
     select id from removed $$,
  'User no puede eliminar tipos de prenda (0 filas afectadas)'
);
select throws_ok(
  $$ select public.reorder_tipo_prenda((select id from public.tipo_prenda where nombre = 'POLAR'), 'up') $$,
  '42501',
  null,
  'User no puede ejecutar reorder_tipo_prenda'
);

reset role;

-- Anónimo: sin acceso -------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.tipo_prenda',
  '42501',
  null,
  'anon no puede leer tipos de prenda'
);
select throws_ok(
  $$ select public.reorder_tipo_prenda('00000000-0000-0000-0000-000000000000'::uuid, 'up') $$,
  '42501',
  null,
  'anon no puede ejecutar reorder_tipo_prenda'
);

reset role;

-- La restricción protege el invariante aunque los triggers no se ejecuten ----
-- `session_replication_role = replica` desactiva los triggers de usuario sin
-- ALTER TABLE (que no es posible con eventos diferidos pendientes).

set session_replication_role = replica;

select throws_ok(
  $$ insert into public.tipo_prenda (nombre, medidas, "order")
     values ('SIN TRIGGER', '["minusculas"]', 99) $$,
  '23514',
  null,
  'La restricción canónica rechaza medidas fuera de UPPERCASE'
);

set session_replication_role = origin;

select * from finish();
rollback;
