-- Cuentas bancarias, cuenta EFECTIVO y pagos de pedidos:
-- estructura, normalización, protecciones, orden, RLS, reglas financieras,
-- eliminación física de pagos y transacciones conjuntas con Pedidos.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(193);

-- Aislamiento transaccional: la transacción termina en rollback.
alter table public.users disable trigger users_enforce_last_admin;
delete from public.pagos;
delete from public.pedidos;
delete from public.productos;
delete from public.tallas;
delete from public.empresas;
delete from public.tipo_prenda;
delete from public.cuentas_bancarias where not es_efectivo;
delete from auth.users;
alter table public.users enable trigger users_enforce_last_admin;

-- Posición determinista para que el orden de las cuentas de prueba sea predecible.
update public.cuentas_bancarias set "order" = 1 where es_efectivo;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

insert into public.tallas (nombre) values ('S');
insert into public.empresas (nombre) values ('COLEGIO TEST');
insert into public.tipo_prenda (nombre, medidas) values ('FALDA', '["LARGO"]');

insert into public.productos (nombre, tipo_prenda_id, empresa_id) values (
  'FALDA TEST',
  (select id from public.tipo_prenda where nombre = 'FALDA'),
  (select id from public.empresas where nombre = 'COLEGIO TEST')
);

insert into public.producto_variantes (producto_id, talla_id, precio)
select p.id, t.id, 50000
from public.productos p
cross join public.tallas t
where p.nombre = 'FALDA TEST';

create temp table pagos_pedidos (clave text primary key, id uuid);
grant select, insert, update on pagos_pedidos to authenticated;

-- Estructura ------------------------------------------------------------------

select has_table('public', 'cuentas_bancarias', 'Existe public.cuentas_bancarias');
select has_table('public', 'pagos', 'Existe public.pagos');
select has_pk('public', 'cuentas_bancarias', 'cuentas_bancarias tiene clave primaria');
select has_pk('public', 'pagos', 'pagos tiene clave primaria');
select has_index('public', 'cuentas_bancarias', 'cuentas_bancarias_nombre_unique', 'El nombre de cuenta es único');
select has_index('public', 'cuentas_bancarias', 'cuentas_bancarias_order_unique', 'El orden de cuentas es único');
select has_index('public', 'cuentas_bancarias', 'cuentas_bancarias_efectivo_unique', 'Existe índice único parcial de EFECTIVO');
select has_index('public', 'pagos', 'pagos_pedido_id_idx', 'Existe índice por pedido en pagos');
select has_index('public', 'pagos', 'pagos_cuenta_bancaria_id_idx', 'Existe índice por cuenta bancaria en pagos');
select ok(
  not exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'pagos' and indexname = 'pagos_activos_pedido_idx'
  ),
  'No existe índice parcial de pagos anulados'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pagos' and column_name = 'anulado'
  ),
  'public.pagos no tiene columna anulado'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pagos' and column_name = 'anulado_at'
  ),
  'public.pagos no tiene columna anulado_at'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pagos' and column_name = 'anulado_by'
  ),
  'public.pagos no tiene columna anulado_by'
);

select col_not_null('public', 'cuentas_bancarias', 'nombre', 'cuentas_bancarias.nombre es obligatorio');
select col_not_null('public', 'cuentas_bancarias', 'activo', 'cuentas_bancarias.activo es obligatorio');
select col_not_null('public', 'cuentas_bancarias', 'es_efectivo', 'cuentas_bancarias.es_efectivo es obligatorio');
select col_not_null('public', 'cuentas_bancarias', 'order', 'cuentas_bancarias.order es obligatorio');
select col_has_default('public', 'cuentas_bancarias', 'activo', 'cuentas_bancarias.activo tiene valor predeterminado');
select col_has_default('public', 'cuentas_bancarias', 'es_efectivo', 'cuentas_bancarias.es_efectivo tiene valor predeterminado');
select col_not_null('public', 'pagos', 'pedido_id', 'pagos.pedido_id es obligatorio');
select col_not_null('public', 'pagos', 'cuenta_bancaria_id', 'pagos.cuenta_bancaria_id es obligatorio');
select col_not_null('public', 'pagos', 'monto', 'pagos.monto es obligatorio');
select col_not_null('public', 'pagos', 'fecha_pago', 'pagos.fecha_pago es obligatorio');
select col_has_default('public', 'pagos', 'fecha_pago', 'pagos.fecha_pago tiene valor predeterminado');
select is(
  (select data_type from information_schema.columns
   where table_schema = 'public' and table_name = 'cuentas_bancarias' and column_name = 'numero_cuenta'),
  'text',
  'numero_cuenta se almacena como texto para conservar ceros iniciales'
);
select is(
  (select data_type from information_schema.columns
   where table_schema = 'public' and table_name = 'cuentas_bancarias' and column_name = 'rut_titular'),
  'text',
  'rut_titular se almacena como texto'
);

select has_fk('public', 'pagos', 'pagos declara claves foráneas');
select is(
  (select confdeltype from pg_catalog.pg_constraint where conname = 'pagos_pedido_id_fkey'),
  'r'::"char",
  'La FK de pagos.pedido_id usa ON DELETE RESTRICT'
);
select is(
  (select confdeltype from pg_catalog.pg_constraint where conname = 'pagos_cuenta_bancaria_id_fkey'),
  'r'::"char",
  'La FK de pagos.cuenta_bancaria_id usa ON DELETE RESTRICT'
);
select is(
  (select data_type from information_schema.columns
   where table_schema = 'public' and table_name = 'pagos' and column_name = 'fecha_pago'),
  'date',
  'fecha_pago es DATE sin hora'
);
select is(
  (select numeric_precision || ',' || numeric_scale from information_schema.columns
   where table_schema = 'public' and table_name = 'pagos' and column_name = 'monto'),
  '12,0',
  'monto es numeric(12,0) en pesos enteros'
);

select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'cuentas_bancarias'),
  'RLS habilitado en public.cuentas_bancarias'
);
select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pagos'),
  'RLS habilitado en public.pagos'
);
select is(
  (select count(*)::integer from pg_catalog.pg_policy p
   join pg_catalog.pg_class c on c.oid = p.polrelid
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'cuentas_bancarias'),
  4,
  'cuentas_bancarias tiene exactamente cuatro políticas'
);
select is(
  (select count(*)::integer from pg_catalog.pg_policy p
   join pg_catalog.pg_class c on c.oid = p.polrelid
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pagos'),
  1,
  'pagos tiene exactamente una política de lectura'
);

select ok(not has_table_privilege('anon', 'public.cuentas_bancarias', 'SELECT'), 'anon no tiene privilegios sobre cuentas_bancarias');
select ok(not has_table_privilege('anon', 'public.pagos', 'SELECT'), 'anon no tiene privilegios sobre pagos');
select ok(has_table_privilege('authenticated', 'public.cuentas_bancarias', 'SELECT'), 'authenticated conserva SELECT sobre cuentas_bancarias');
select ok(has_table_privilege('authenticated', 'public.cuentas_bancarias', 'INSERT'), 'authenticated puede insertar cuentas bancarias (RLS por rol)');
select ok(has_table_privilege('authenticated', 'public.cuentas_bancarias', 'UPDATE'), 'authenticated puede actualizar cuentas bancarias (RLS por rol)');
select ok(has_table_privilege('authenticated', 'public.cuentas_bancarias', 'DELETE'), 'authenticated puede eliminar cuentas bancarias (RLS por rol)');
select ok(has_table_privilege('authenticated', 'public.pagos', 'SELECT'), 'authenticated conserva SELECT sobre pagos');
select ok(not has_table_privilege('authenticated', 'public.pagos', 'INSERT'), 'authenticated no puede insertar pagos directamente');
select ok(not has_table_privilege('authenticated', 'public.pagos', 'UPDATE'), 'authenticated no puede actualizar pagos directamente');
select ok(not has_table_privilege('authenticated', 'public.pagos', 'DELETE'), 'authenticated no puede eliminar pagos directamente');

select has_function('public', 'reorder_cuenta_bancaria', array['uuid', 'text'], 'Existe la RPC de reordenamiento de cuentas');
select has_function('public', 'cuentas_bancarias_con_pagos', array[]::text[], 'Existe la RPC de cuentas con pagos');
select has_function(
  'public',
  'create_pedido_with_items',
  array['text', 'text', 'date', 'uuid', 'boolean', 'jsonb', 'jsonb'],
  'Existe la RPC de creación de pedidos con pagos'
);
select has_function(
  'public',
  'update_pedido_with_items',
  array['uuid', 'text', 'text', 'date', 'uuid', 'boolean', 'jsonb', 'jsonb', 'uuid[]'],
  'Existe la RPC de actualización de pedidos con eliminación física de pagos'
);
select ok(
  not exists (
    select 1
    from pg_catalog.pg_proc pr
    join pg_catalog.pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public'
      and pr.proname = 'create_pedido_with_items'
      and pr.pronargs = 6
  ),
  'La firma antigua sin pagos de create_pedido_with_items fue retirada'
);
select ok(
  not exists (
    select 1
    from pg_catalog.pg_proc pr
    join pg_catalog.pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public'
      and pr.proname = 'update_pedido_with_items'
      and pr.pronargs = 7
  ),
  'La firma antigua sin pagos de update_pedido_with_items fue retirada'
);
select ok(
  not exists (
    select 1
    from pg_catalog.pg_proc pr
    join pg_catalog.pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public'
      and pr.proname = 'update_pedido_with_items'
      and pr.pronargs = 8
  ),
  'La firma sin eliminación física de update_pedido_with_items fue retirada'
);

select has_trigger('public', 'cuentas_bancarias', 'cuentas_bancarias_assign_order', 'Existe el trigger de orden de cuentas');
select has_trigger('public', 'cuentas_bancarias', 'cuentas_bancarias_guard_efectivo', 'Existe la protección de EFECTIVO');
select has_trigger('public', 'pagos', 'pagos_guard_update', 'Existe la protección de actualización de pagos');
select ok(
  not exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.pagos'::regclass and t.tgname = 'pagos_prevent_delete'
  ),
  'No existe el trigger que bloqueaba el borrado físico de pagos'
);
select ok(
  not exists (
    select 1
    from pg_catalog.pg_proc pr
    join pg_catalog.pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public' and pr.proname = 'prevent_pagos_delete'
  ),
  'No existe la función obsoleta de bloqueo de borrado de pagos'
);
select ok(
  not exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = 'public.pagos'::regclass
      and c.conname in ('pagos_anulado_check', 'pagos_anulado_by_fkey')
  ),
  'No existen restricciones de anulación en public.pagos'
);

select ok(
  has_function_privilege('authenticated', 'public.reorder_cuenta_bancaria(uuid, text)', 'EXECUTE'),
  'authenticated puede ejecutar reorder_cuenta_bancaria'
);
select ok(
  not has_function_privilege('anon', 'public.reorder_cuenta_bancaria(uuid, text)', 'EXECUTE'),
  'anon no puede ejecutar reorder_cuenta_bancaria'
);
select ok(
  has_function_privilege('authenticated', 'public.cuentas_bancarias_con_pagos()', 'EXECUTE'),
  'authenticated puede ejecutar cuentas_bancarias_con_pagos'
);
select ok(
  not has_function_privilege('anon', 'public.cuentas_bancarias_con_pagos()', 'EXECUTE'),
  'anon no puede ejecutar cuentas_bancarias_con_pagos'
);
select ok(
  not has_function_privilege('anon', 'public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb)', 'EXECUTE'),
  'anon no puede ejecutar la RPC de creación de pedidos con pagos'
);

-- Cuenta EFECTIVO predeterminada ------------------------------------------------

select is(
  (select count(*)::integer from public.cuentas_bancarias where es_efectivo),
  1,
  'Existe exactamente una cuenta EFECTIVO'
);
select ok(
  (
    select c.nombre = 'EFECTIVO'
      and c.banco is null
      and c.tipo_cuenta is null
      and c.numero_cuenta is null
      and c.rut_titular is null
      and c.nombre_titular is null
      and c.correo is null
      and c.activo = true
    from public.cuentas_bancarias c
    where c.es_efectivo
  ),
  'EFECTIVO tiene todos sus datos bancarios en NULL y permanece activo'
);
select is(
  (select "order" from public.cuentas_bancarias where es_efectivo),
  1::bigint,
  'EFECTIVO recibe la primera posición automáticamente'
);

-- Cuentas bancarias: normalización, validaciones y permisos ---------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.cuentas_bancarias
  (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular, correo)
values (
  ' cuenta rut juan ',
  'Banco del Estado de Chile (BancoEstado)',
  'Cuenta RUT',
  '000123456',
  '12.345.678-9',
  'Juan Perez',
  ''
);

select is(
  (select nombre from public.cuentas_bancarias where rut_titular = '12.345.678-9'),
  'CUENTA RUT JUAN',
  'El nombre de la cuenta se normaliza a UPPERCASE y sin espacios externos'
);
select is(
  (select correo from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
  null,
  'Un correo vacío se guarda como NULL'
);
select is(
  (select numero_cuenta from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
  '000123456',
  'numero_cuenta conserva los ceros iniciales como texto'
);
select is(
  (select "order" from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
  2::bigint,
  'Una cuenta nueva recibe MAX("order") + 1'
);
select ok(
  (select activo = true and es_efectivo = false from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
  'Una cuenta nueva comienza activa y no es EFECTIVO'
);

select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values ('Cuenta Rut Juan', 'Banco de Chile', 'Cuenta Corriente', '1', '1-9', 'Titular') $$,
  '23505',
  null,
  'No se puede repetir un nombre de cuenta aunque cambie la capitalización'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values ('   ', 'Banco de Chile', 'Cuenta Corriente', '1', '1-9', 'Titular') $$,
  '23514',
  null,
  'Se rechaza un nombre de cuenta vacío'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values ('BANCO INVALIDO', 'Banco Fantasma', 'Cuenta Corriente', '1', '1-9', 'Titular') $$,
  '23514',
  null,
  'Se rechaza un banco fuera de la lista de Chile'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values ('TIPO INVALIDO', 'Banco de Chile', 'Cuenta Extranjera', '1', '1-9', 'Titular') $$,
  '23514',
  null,
  'Se rechaza un tipo de cuenta fuera de la lista'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular, correo)
     values ('CORREO INVALIDO', 'Banco de Chile', 'Cuenta Corriente', '1', '1-9', 'Titular', 'correo@') $$,
  '23514',
  null,
  'Se rechaza un correo con formato inválido'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values (repeat('A', 121), 'Banco de Chile', 'Cuenta Corriente', '1', '1-9', 'Titular') $$,
  '23514',
  null,
  'Se rechaza un nombre de cuenta de más de 120 caracteres'
);

insert into public.cuentas_bancarias
  (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular, correo)
values (
  'Cuenta Corriente Empresa',
  'Banco de Chile',
  'Cuenta Corriente',
  '123456789',
  '76.543.210-K',
  'Empresa Prismar SpA',
  'TESORERIA@PRISMAR.TEST'
);

select is(
  (select correo from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA'),
  'tesoreria@prismar.test',
  'El correo se normaliza a minúsculas'
);
select is(
  (select "order" from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA'),
  3::bigint,
  'La segunda cuenta ocupa la siguiente posición'
);

-- Manager puede crear, editar y reordenar --------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

insert into public.cuentas_bancarias
  (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
values ('Cuenta Ahorro Manager', 'Banco BICE', 'Cuenta de Ahorro', '999', '11.111.111-1', 'Marta Manager');

select is(
  (select "order" from public.cuentas_bancarias where nombre = 'CUENTA AHORRO MANAGER'),
  4::bigint,
  'Manager puede crear cuentas bancarias'
);

update public.cuentas_bancarias
   set activo = false
 where nombre = 'CUENTA CORRIENTE EMPRESA';

select is(
  (select activo from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA'),
  false,
  'Manager puede desactivar una cuenta bancaria'
);

select lives_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'), 'down') $$,
  'Manager puede reordenar cuentas bancarias'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.cuentas_bancarias),
  'EFECTIVO,CUENTA CORRIENTE EMPRESA,CUENTA RUT JUAN,CUENTA AHORRO MANAGER',
  'Bajar una cuenta la intercambia con la siguiente'
);

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'), 'up') $$,
  'Admin puede subir una cuenta bancaria'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.cuentas_bancarias),
  'EFECTIVO,CUENTA RUT JUAN,CUENTA CORRIENTE EMPRESA,CUENTA AHORRO MANAGER',
  'Subir intercambia con la cuenta anterior'
);

select lives_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'), 'last') $$,
  'Admin puede bajar una cuenta al final'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.cuentas_bancarias),
  'EFECTIVO,CUENTA CORRIENTE EMPRESA,CUENTA AHORRO MANAGER,CUENTA RUT JUAN',
  'Bajar al final mueve la cuenta a la última posición'
);

select lives_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'), 'first') $$,
  'Admin puede subir una cuenta al principio'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.cuentas_bancarias),
  'CUENTA RUT JUAN,EFECTIVO,CUENTA CORRIENTE EMPRESA,CUENTA AHORRO MANAGER',
  'Subir al principio mueve la cuenta a la primera posición'
);

select lives_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where es_efectivo), 'first') $$,
  'EFECTIVO puede reordenarse con las acciones normales'
);
select is(
  (select string_agg(nombre, ',' order by "order") from public.cuentas_bancarias),
  'EFECTIVO,CUENTA RUT JUAN,CUENTA CORRIENTE EMPRESA,CUENTA AHORRO MANAGER',
  'Reordenar EFECTIVO lo devuelve a la primera posición'
);

select throws_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'), 'sideways') $$,
  '22023',
  null,
  'Se rechaza una acción de reordenamiento no válida'
);
select throws_ok(
  $$ select public.reorder_cuenta_bancaria('00000000-0000-4000-8000-000000000000'::uuid, 'up') $$,
  'P0002',
  null,
  'Reordenar una cuenta inexistente devuelve P0002'
);

-- Protecciones de EFECTIVO ------------------------------------------------------

select throws_ok(
  $$ update public.cuentas_bancarias set nombre = 'OTRO' where es_efectivo $$,
  '23514',
  null,
  'EFECTIVO no puede cambiar de nombre'
);
select throws_ok(
  $$ update public.cuentas_bancarias set activo = false where es_efectivo $$,
  '23514',
  null,
  'EFECTIVO no puede desactivarse'
);
select throws_ok(
  $$ update public.cuentas_bancarias set banco = 'Banco de Chile' where es_efectivo $$,
  '23514',
  null,
  'EFECTIVO no admite datos bancarios'
);
select throws_ok(
  $$ update public.cuentas_bancarias set es_efectivo = false where es_efectivo $$,
  '23514',
  null,
  'EFECTIVO no puede convertirse en una cuenta normal'
);
select throws_ok(
  $$ delete from public.cuentas_bancarias where es_efectivo $$,
  '23514',
  null,
  'EFECTIVO no puede eliminarse'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, activo, es_efectivo) values ('EFECTIVO', true, true) $$,
  '23505',
  null,
  'No puede existir una segunda cuenta EFECTIVO'
);
select throws_ok(
  $$ update public.cuentas_bancarias set es_efectivo = true where nombre = 'CUENTA RUT JUAN' $$,
  '23514',
  null,
  'Una cuenta normal no puede convertirse en EFECTIVO'
);
select ok(
  (
    select c.nombre = 'EFECTIVO' and c.activo = true and c.banco is null and c.es_efectivo = true
    from public.cuentas_bancarias c
    where c.es_efectivo
  ),
  'EFECTIVO conserva intactos sus datos tras los intentos rechazados'
);

-- Eliminación de cuentas sin pagos ---------------------------------------------

delete from public.cuentas_bancarias where nombre = 'CUENTA AHORRO MANAGER';

select is_empty(
  $$ select 1 from public.cuentas_bancarias where nombre = 'CUENTA AHORRO MANAGER' $$,
  'Una cuenta sin pagos asociados puede eliminarse'
);

-- User y anon sin acceso --------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

select is(
  (select count(*)::integer from public.cuentas_bancarias),
  0,
  'User no puede ver cuentas bancarias por RLS'
);
select throws_ok(
  $$ insert into public.cuentas_bancarias (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
     values ('CUENTA USER', 'Banco de Chile', 'Cuenta Corriente', '1', '1-9', 'Titular') $$,
  '42501',
  null,
  'User no puede crear cuentas bancarias'
);
with actualizadas as (
  update public.cuentas_bancarias set activo = true where nombre = 'CUENTA RUT JUAN' returning 1
)
select is((select count(*)::integer from actualizadas), 0, 'User no puede editar cuentas bancarias');

with eliminadas as (
  delete from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN' returning 1
)
select is((select count(*)::integer from eliminadas), 0, 'User no puede eliminar cuentas bancarias');

select throws_ok(
  $$ select public.reorder_cuenta_bancaria((select id from public.cuentas_bancarias limit 1), 'up') $$,
  '42501',
  null,
  'User no puede reordenar cuentas bancarias'
);

reset role;
set local role anon;

select throws_ok(
  $$ select count(*) from public.cuentas_bancarias $$,
  '42501',
  null,
  'anon no puede consultar cuentas bancarias'
);
select throws_ok(
  $$ select public.reorder_cuenta_bancaria('00000000-0000-4000-8000-000000000000'::uuid, 'up') $$,
  '42501',
  null,
  'anon no puede ejecutar reorder_cuenta_bancaria'
);

reset role;

-- Pagos: creación transaccional junto al pedido ---------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into pagos_pedidos (clave, id)
select 'pedido1', public.create_pedido_with_items(
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
    'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
    'precio', 50000,
    'cantidad', 2
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
    'monto', 20000,
    'fecha_pago', '2026-12-10'
  ))
);

select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  1,
  'Crear un pedido con un pago guarda el pedido y su pago en la misma transacción'
);
select is(
  (select monto from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  20000::numeric,
  'El pago guarda el monto en pesos enteros'
);
select is(
  (select fecha_pago from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  '2026-12-10'::date,
  'El pago persiste la fecha seleccionada'
);
select is(
  (select created_by from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'El pago registra el usuario que lo creó'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pagos' and column_name like 'anulado%'
  ),
  'Un pago nuevo existe sin estados ni columnas de anulación'
);

-- Segundo pago (EFECTIVO) y tercer pago (abono parcial múltiple)
select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido1'),
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
    'precio', 50000,
    'cantidad', 2
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
    'monto', 15000,
    'fecha_pago', '2026-12-11'
  ))
);

select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido1'),
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
    'precio', 50000,
    'cantidad', 2
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
    'monto', 50000,
    'fecha_pago', '2026-12-12'
  ))
);

select is(
  (select count(*)::integer from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  3,
  'Un pedido admite varios pagos registrados y no se fusionan'
);
select is(
  (select count(distinct cuenta_bancaria_id)::integer from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  2,
  'Los pagos conservan su cuenta bancaria individual, incluida EFECTIVO'
);
select is(
  (select coalesce(sum(monto), 0) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  85000::numeric,
  'El total abonado es SUM(pagos.monto) de los pagos registrados'
);
select is(
  (select coalesce(sum(i.precio * i.cantidad), 0) from public.pedido_items i
   where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  100000::numeric,
  'El total oficial del pedido sigue siendo SUM(precio × cantidad)'
);
select is(
  100000 - (select coalesce(sum(monto), 0) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  15000::numeric,
  'El saldo pendiente es el total del pedido menos el total abonado'
);

-- Sobrepago: rechazado y sin efectos parciales
select throws_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO',
    '+56912345678',
    current_date + 3,
    null,
    false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000,
      'cantidad', 2
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'insert',
      'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
      'monto', 15001,
      'fecha_pago', '2026-12-12'
    ))
  )
  $$,
  '23514',
  null,
  'Un pago que supera el saldo pendiente se rechaza en PostgreSQL'
);
select is(
  (select coalesce(sum(monto), 0) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  85000::numeric,
  'El intento de sobrepago no altera el total abonado'
);
select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  3,
  'El intento de sobrepago no inserta pagos parciales'
);

select throws_ok(
  $$
  select public.create_pedido_with_items(
    'CLIENTE SOBREPAGO', '+56912345678', current_date, null, false,
    jsonb_build_array(jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
      'precio', 10000,
      'cantidad', 1
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'insert',
      'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
      'monto', 20000,
      'fecha_pago', '2026-12-10'
    ))
  )
  $$,
  '23514',
  null,
  'Crear un pedido con un pago mayor al total se rechaza'
);
select is_empty(
  $$ select 1 from public.pedidos where nombre_cliente = 'CLIENTE SOBREPAGO' $$,
  'Si falla el pago, no queda un pedido creado parcialmente'
);

-- Pago completo
insert into pagos_pedidos (clave, id)
select 'pedido2', public.create_pedido_with_items(
  'CLIENTE PAGO COMPLETO',
  '+56912345678',
  current_date + 1,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
    'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
    'precio', 30000,
    'cantidad', 1
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
    'monto', 30000,
    'fecha_pago', '2026-12-10'
  ))
);

select is(
  (select coalesce(sum(pa.monto), 0) from public.pagos pa
   where pa.pedido_id = (select id from pagos_pedidos where clave = 'pedido2')),
  (select coalesce(sum(i.precio * i.cantidad), 0) from public.pedido_items i
   where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido2')),
  'Un pago completo deja el saldo pendiente en cero'
);

-- Pedido histórico sin pagos y fecha predeterminada de Santiago
insert into pagos_pedidos (clave, id)
select 'pedido3', public.create_pedido_with_items(
  'CLIENTE SIN PAGOS',
  '+56912345678',
  current_date + 5,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
    'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
    'precio', 10000,
    'cantidad', 1
  )),
  '[]'::jsonb
);

select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido3')),
  0,
  'Un pedido sin pagos continúa funcionando normalmente'
);

reset role;

insert into public.pagos (pedido_id, cuenta_bancaria_id, monto)
select
  (select id from pagos_pedidos where clave = 'pedido3'),
  (select id from public.cuentas_bancarias where es_efectivo),
  1000;

select is(
  (select fecha_pago from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido3')),
  (now() at time zone 'America/Santiago')::date,
  'La fecha predeterminada del pago corresponde al día actual de America/Santiago'
);

set local role authenticated;

-- Validaciones de montos, fechas y payload --------------------------------------

select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE MONTO CERO', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 0, 'fecha_pago', '2026-12-10'))) $$,
  '23514', null, 'Se rechaza un pago de monto cero'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE MONTO NEGATIVO', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', -100, 'fecha_pago', '2026-12-10'))) $$,
  '23514', null, 'Se rechaza un pago de monto negativo'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE MONTO DECIMAL', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 100.5, 'fecha_pago', '2026-12-10'))) $$,
  '23514', null, 'Se rechaza un pago con decimales'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE MONTO TEXTO', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', '100', 'fecha_pago', '2026-12-10'))) $$,
  '22023', null, 'Se rechaza un monto que no sea numérico'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE FECHA INVALIDA', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 1000, 'fecha_pago', '10-12-2026'))) $$,
  '22023', null, 'Se rechaza una fecha de pago con formato inválido'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE FECHA AUSENTE', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 1000))) $$,
  '22023', null, 'Se rechaza un pago sin fecha'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE PAYLOAD INVALIDO', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       '{}'::jsonb) $$,
  '22023', null, 'El payload de pagos debe ser un array JSON'
);

-- Cuentas inexistentes, inactivas y operaciones no permitidas -------------------

select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE CUENTA INEXISTENTE', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', '00000000-0000-4000-8000-000000000000'::uuid,
         'monto', 1000, 'fecha_pago', '2026-12-10'))) $$,
  '23503', null, 'Se rechaza un pago con una cuenta bancaria inexistente'
);
select is_empty(
  $$ select 1 from public.pedidos where nombre_cliente in ('CLIENTE CUENTA INEXISTENTE', 'CLIENTE MONTO CERO') $$,
  'Los pagos inválidos no dejan pedidos parciales'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE CUENTA INACTIVA', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'insert', 'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA'),
         'monto', 1000, 'fecha_pago', '2026-12-10'))) $$,
  '23514', null, 'Se rechaza una cuenta inactiva para pagos nuevos'
);
select is_empty(
  $$ select 1 from public.pedidos where nombre_cliente = 'CLIENTE CUENTA INACTIVA' $$,
  'El rechazo por cuenta inactiva no deja un pedido parcial'
);
select throws_ok(
  $$ select public.create_pedido_with_items('CLIENTE OPERACION EXISTENTE', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1)),
       jsonb_build_array(jsonb_build_object('op', 'update', 'id', (select id from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido2')),
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo), 'monto', 1000, 'fecha_pago', '2026-12-10'))) $$,
  '22023', null, 'Al crear un pedido no se admiten operaciones sobre pagos existentes'
);

-- Edición de pagos --------------------------------------------------------------

select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido1'),
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
    'precio', 50000,
    'cantidad', 2
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'update',
    'id', (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 20000),
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
    'monto', 25000,
    'fecha_pago', '2026-12-09'
  ))
);

select is(
  (select count(*)::integer from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and monto = 25000 and fecha_pago = '2026-12-09'),
  1,
  'Editar un pago actualiza monto y fecha sin duplicar el registro'
);
select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  3,
  'Editar un pago conserva la cantidad total de registros'
);
select is(
  (select coalesce(sum(monto), 0) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  90000::numeric,
  'El total abonado refleja el monto editado'
);

-- Cuenta inactiva histórica -----------------------------------------------------

update public.cuentas_bancarias set activo = false where nombre = 'CUENTA RUT JUAN';

select is(
  (select activo from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
  false,
  'Una cuenta con pagos históricos puede desactivarse'
);

select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido1'),
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
    'precio', 50000,
    'cantidad', 2
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'update',
    'id', (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 25000),
    'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
    'monto', 24000,
    'fecha_pago', '2026-12-09'
  ))
);

select is(
  (select count(*)::integer from public.pagos p
   where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')
     and p.monto = 24000
     and p.cuenta_bancaria_id = (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN')),
  1,
  'Editar un pago conserva su cuenta actual aunque esté inactiva'
);

select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'update',
      'id', (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 24000),
      'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA'),
      'monto', 24000, 'fecha_pago', '2026-12-09'
    ))
  ) $$,
  '23514', null, 'No se puede cambiar un pago a una cuenta inactiva'
);
select is(
  (select count(*)::integer from public.pagos p
   where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')
     and p.cuenta_bancaria_id = (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN')),
  2,
  'El intento rechazado por cuenta inactiva no altera el pago'
);

-- Eliminación física de pagos (Guardar pedido) ---------------------------------

create temp table pagos_eliminados_ids as
select p.id
from public.pagos p
where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')
  and p.monto = 50000;

select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  3,
  'Un pago permanece en PostgreSQL hasta que la RPC de edición indica su eliminación'
);

select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido1'),
  'CLIENTE PAGOS UNO',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
    'precio', 50000,
    'cantidad', 2
  )),
  '[]'::jsonb,
  (select array_agg(id) from pagos_eliminados_ids)
);

select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  2,
  'Guardar el pedido elimina físicamente el pago indicado'
);
select is_empty(
  $$ select 1 from public.pagos p join pagos_eliminados_ids e on e.id = p.id $$,
  'El UUID eliminado deja de existir en public.pagos'
);
select is(
  (select coalesce(sum(monto), 0) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  39000::numeric,
  'El total abonado excluye el pago eliminado físicamente'
);
select is(
  (select array_agg(monto order by monto) from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  array[15000, 24000]::numeric[],
  'Los pagos restantes permanecen intactos'
);

select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    '[]'::jsonb,
    array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido2') limit 1)]::uuid[]
  ) $$,
  '22023', null, 'No se puede eliminar un pago de otro pedido'
);
select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido2')),
  1,
  'El intento con un pago de otro pedido no elimina nada'
);

select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    '[]'::jsonb,
    array['00000000-0000-4000-8000-000000000001'::uuid]
  ) $$,
  '22023', null, 'No se puede eliminar un pago inexistente'
);
select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    '[]'::jsonb,
    array[
      (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 24000),
      (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 24000)
    ]::uuid[]
  ) $$,
  '22023', null, 'No se admiten identificadores repetidos en la lista de eliminación'
);
select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'update',
      'id', (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 24000),
      'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN'),
      'monto', 24000, 'fecha_pago', '2026-12-09'
    )),
    array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 24000)]::uuid[]
  ) $$,
  '22023', null, 'Un pago no puede modificarse y eliminarse en la misma solicitud'
);
select throws_ok(
  $$ select public.create_pedido_with_items(
    'CLIENTE OP ANULAR', '+56912345678', current_date, null, false,
    jsonb_build_array(jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
      'precio', 10000, 'cantidad', 1
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'anular',
      'id', (select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') limit 1)
    ))
  ) $$,
  '22023', null, 'La operación anular ya no existe en el payload de pagos'
);
select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 50000, 'cantidad', 2
    )),
    jsonb_build_array(jsonb_build_object(
      'op', 'insert',
      'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
      'monto', 80000, 'fecha_pago', '2026-12-12'
    )),
    array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 15000)]::uuid[]
  ) $$,
  '23514', null, 'Si falla una inserción, la eliminación del pago se revierte'
);
select ok(
  (select count(*) = 1 from public.pagos
   where pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and monto = 15000),
  'El pago marcado para eliminar sigue existiendo tras el rollback'
);

-- El total del pedido no puede quedar por debajo de lo abonado ------------------

select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 15000, 'cantidad', 2
    )),
    '[]'::jsonb
  ) $$,
  '23514', null, 'No se puede guardar un pedido cuyo nuevo total es inferior al total abonado'
);
select is(
  (select i.precio from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  50000::numeric,
  'El intento con un total inferior a lo abonado no cambia los productos'
);
select is(
  (select coalesce(sum(i.precio * i.cantidad), 0) from public.pedido_items i
   where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  100000::numeric,
  'El intento rechazado revierte también los productos del pedido'
);

select lives_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 20000, 'cantidad', 2
    )),
    '[]'::jsonb
  ) $$,
  'Un total igual o superior a lo abonado puede guardarse'
);
select is(
  (select coalesce(sum(i.precio * i.cantidad), 0)::numeric from public.pedido_items i
   where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  40000::numeric,
  'El total del pedido se actualiza a 40000'
);
select is(
  40000 - (select coalesce(sum(pa.monto), 0) from public.pagos pa
   where pa.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  1000::numeric,
  'El saldo pendiente queda en 1000 tras ajustar el total'
);

select lives_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 12000, 'cantidad', 2
    )),
    '[]'::jsonb,
    array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido1') and p.monto = 15000)]::uuid[]
  ) $$,
  'Eliminar un pago y ajustar el total del pedido en la misma transacción funciona'
);
select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  1,
  'Solo permanece el pago conservado tras eliminar y ajustar el total'
);
select is(
  24000 - (select coalesce(sum(pa.monto), 0) from public.pagos pa
   where pa.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
  0::numeric,
  'El saldo pendiente queda en cero tras eliminar el pago y ajustar el total'
);

-- Integridad de cuentas y pedidos con pagos ------------------------------------

select is(
  (select count(*)::integer from public.cuentas_bancarias_con_pagos() c
   where c.cuenta_bancaria_id = (select id from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN')),
  1,
  'cuentas_bancarias_con_pagos devuelve las cuentas con pagos registrados'
);
select is(
  (select count(*)::integer from public.cuentas_bancarias_con_pagos() c
   where c.cuenta_bancaria_id = (select id from public.cuentas_bancarias where nombre = 'CUENTA CORRIENTE EMPRESA')),
  0,
  'Una cuenta sin pagos no aparece en cuentas_bancarias_con_pagos'
);
select throws_ok(
  $$ delete from public.cuentas_bancarias where nombre = 'CUENTA RUT JUAN' $$,
  '23503', null, 'Una cuenta con pagos registrados no puede eliminarse'
);
select throws_ok(
  $$ select public.delete_pedido((select id from pagos_pedidos where clave = 'pedido1')) $$,
  '23503', null, 'Un pedido con pagos registrados no puede eliminarse'
);

-- Una cuenta y un pedido quedan libres tras eliminar físicamente sus pagos ------

create temp table cuenta_fisica (id uuid);

with creada as (
  insert into public.cuentas_bancarias
    (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
  values ('CUENTA FISICA TEST', 'Banco BICE', 'Cuenta de Ahorro', '777', '9.999.999-9', 'Temporal Fisica')
  returning id
)
insert into cuenta_fisica (id)
select id from creada;

insert into pagos_pedidos (clave, id)
select 'pedido5', public.create_pedido_with_items(
  'CLIENTE ELIMINACION FISICA', '+56912345678', current_date + 4, null, false,
  jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
    'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
    'precio', 10000, 'cantidad', 1
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', (select id from cuenta_fisica),
    'monto', 5000, 'fecha_pago', '2026-12-10'
  ))
);

select is(
  (select count(*)::integer from public.cuentas_bancarias_con_pagos() c
   where c.cuenta_bancaria_id = (select id from cuenta_fisica)),
  1,
  'La cuenta con un pago registrado aparece en cuentas_bancarias_con_pagos'
);
select throws_ok(
  $$ delete from public.cuentas_bancarias where id = (select id from cuenta_fisica) $$,
  '23503', null, 'Una cuenta con un pago registrado no puede eliminarse'
);

select public.update_pedido_with_items(
  (select id from pagos_pedidos where clave = 'pedido5'),
  'CLIENTE ELIMINACION FISICA', '+56912345678', current_date + 4, null, false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido5')),
    'precio', 10000, 'cantidad', 1
  )),
  '[]'::jsonb,
  array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido5'))]::uuid[]
);

select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido5')),
  0,
  'El pago del pedido nuevo se elimina físicamente con Guardar pedido'
);
select is(
  (select count(*)::integer from public.cuentas_bancarias_con_pagos() c
   where c.cuenta_bancaria_id = (select id from cuenta_fisica)),
  0,
  'La cuenta deja de aparecer en cuentas_bancarias_con_pagos al no tener pagos reales'
);
select lives_ok(
  $$ delete from public.cuentas_bancarias where id = (select id from cuenta_fisica) $$,
  'La cuenta puede eliminarse después de eliminar físicamente su pago'
);
select lives_ok(
  $$ select public.delete_pedido((select id from pagos_pedidos where clave = 'pedido5')) $$,
  'El pedido sin pagos puede eliminarse tras eliminar físicamente sus pagos'
);
select is_empty(
  $$ select 1 from public.pedidos where id = (select id from pagos_pedidos where clave = 'pedido5') $$,
  'El pedido eliminado ya no existe'
);

reset role;

-- Protección de identidad de los pagos ------------------------------------------

select throws_ok(
  $$ update public.pagos
        set pedido_id = (select id from pagos_pedidos where clave = 'pedido2')
      where pedido_id = (select id from pagos_pedidos where clave = 'pedido1') $$,
  '22023', null, 'Un pago no puede cambiar de pedido'
);

set local role authenticated;

-- Manager puede registrar y eliminar pagos; User y anon no ---------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select lives_ok(
  $$ insert into pagos_pedidos (clave, id)
     select 'pedido4', public.create_pedido_with_items(
       'CLIENTE MANAGER PAGO', '+56912345678', current_date + 2, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
         'precio', 10000, 'cantidad', 1
       )),
       jsonb_build_array(jsonb_build_object(
         'op', 'insert',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 5000, 'fecha_pago', '2026-12-10'
       ))
     ) $$,
  'Manager puede crear un pedido con un pago'
);
select is(
  (select created_by from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido4')),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'El pago registra al Manager como creador'
);

select lives_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido4'),
    'CLIENTE MANAGER PAGO', '+56912345678', current_date + 2, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido4')),
      'precio', 10000, 'cantidad', 1
    )),
    '[]'::jsonb,
    array[(select p.id from public.pagos p where p.pedido_id = (select id from pagos_pedidos where clave = 'pedido4'))]::uuid[]
  ) $$,
  'Manager puede eliminar físicamente un pago al editar el pedido'
);
select is(
  (select count(*)::integer from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido4')),
  0,
  'El pago del Manager deja de existir tras Guardar pedido'
);

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ select public.delete_pedido((select id from pagos_pedidos where clave = 'pedido4')) $$,
  'Un pedido sin pagos puede eliminarse tras quitar sus pagos por edición'
);
select is_empty(
  $$ select 1 from public.pedidos where id = (select id from pagos_pedidos where clave = 'pedido4') $$,
  'El pedido eliminado sin pagos ya no existe'
);

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

select is(
  (select count(*)::integer from public.pagos),
  0,
  'User no puede ver pagos por RLS'
);
select throws_ok(
  $$ select public.create_pedido_with_items(
    'CLIENTE USER', '+56912345678', current_date, null, false,
    jsonb_build_array(jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id where p.nombre = 'FALDA TEST'),
      'precio', 10000, 'cantidad', 1
    )),
    '[]'::jsonb
  ) $$,
  '42501', null, 'User no puede crear pedidos ni pagos'
);
select throws_ok(
  $$ select public.update_pedido_with_items(
    (select id from pagos_pedidos where clave = 'pedido1'),
    'CLIENTE PAGOS UNO', '+56912345678', current_date + 3, null, false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pagos_pedidos where clave = 'pedido1')),
      'precio', 12000, 'cantidad', 2
    )),
    '[]'::jsonb
  ) $$,
  '42501', null, 'User no puede editar pagos mediante la RPC de pedidos'
);
select throws_ok(
  $$ delete from public.pagos where pedido_id = (select id from pagos_pedidos where clave = 'pedido1') $$,
  '42501', null, 'authenticated no puede eliminar pagos directamente'
);

reset role;
set local role anon;

select throws_ok(
  $$ select count(*) from public.pagos $$,
  '42501', null, 'anon no puede consultar pagos'
);
select throws_ok(
  $$ select * from public.cuentas_bancarias_con_pagos() $$,
  '42501', null, 'anon no puede ejecutar cuentas_bancarias_con_pagos'
);

reset role;

select ok(
  (
    select count(*) = 1 and bool_and(c.activo) and bool_and(c.banco is null)
    from public.cuentas_bancarias c
    where c.es_efectivo
  ),
  'EFECTIVO sigue existiendo, activo y sin datos bancarios al finalizar las pruebas'
);

select * from finish();
rollback;
