-- Pagos de pedidos entregados: la edición general sigue bloqueada mientras la
-- RPC acotada update_pedido_pagos administra solo los pagos (20261215000100).

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(35);

alter table public.users disable trigger users_enforce_last_admin;
delete from public.pagos;
delete from public.pedidos;
delete from public.cuentas_bancarias where not es_efectivo;
delete from auth.users;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

insert into public.cuentas_bancarias (nombre) values ('CUENTA TEST');

insert into public.pedidos (id, nombre_cliente, telefono_cliente, fecha_entrega, entregado) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'CLIENTE ENTREGADO', '+56912345678', current_date + 5, false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'CLIENTE PENDIENTE', '+56922222222', current_date + 3, false),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'CLIENTE TERCERO', '+56933333333', current_date + 4, false);

insert into public.pedido_items (pedido_id, nombre, tipo_prenda, empresa, talla, precio, cantidad, completo, medidas) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'POLERON', 'POLERON', 'COLEGIO A', 'M', 10000, 2, false, '{}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'POLERA', 'POLERA', 'COLEGIO B', 'S', 5000, 1, false, '{}'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'FALDA', 'FALDA', 'COLEGIO C', 'L', 10000, 1, false, '{}');

-- Entrega global del pedido A con su línea pendiente (entrega independiente).
update public.pedidos set entregado = true where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

-- Pago persistido de otro pedido para probar pertenencia.
insert into public.pagos (pedido_id, cuenta_bancaria_id, monto, fecha_pago)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
        1000, '2026-12-10');

-- Estructura y permisos -----------------------------------------------------

select has_function(
  'public',
  'update_pedido_pagos',
  array['uuid', 'jsonb', 'uuid[]'],
  'Existe la RPC acotada update_pedido_pagos'
);
select ok(
  has_function_privilege('authenticated', 'public.update_pedido_pagos(uuid, jsonb, uuid[])', 'EXECUTE'),
  'authenticated puede ejecutar update_pedido_pagos'
);
select ok(
  not has_function_privilege('anon', 'public.update_pedido_pagos(uuid, jsonb, uuid[])', 'EXECUTE'),
  'anon no puede ejecutar update_pedido_pagos'
);
select ok(
  exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.pedidos'::regclass
      and t.tgname = 'pedidos_guard_entregado'
  ),
  'Se conserva la protección de los datos de un pedido entregado'
);

-- Admin: pedido entregado -----------------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ select public.update_pedido_with_items(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'CLIENTE ENTREGADO',
       '+56912345678',
       current_date + 5,
       null,
       true,
       jsonb_build_array(jsonb_build_object(
         'id', (select i.id from public.pedido_items i
                where i.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
         'precio', 12000
       )),
       '[]'::jsonb
     ) $$,
  '23514',
  null,
  'Un pedido entregado sigue sin poder editarse mediante update_pedido_with_items'
);

select lives_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'insert',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 5000,
         'fecha_pago', '2026-12-11'
       ))
     ) $$,
  'Admin registra un pago nuevo en un pedido entregado'
);
select is(
  (select count(*)::integer from public.pagos
   where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'El pago nuevo queda persistido en el pedido entregado'
);
select is(
  (select p.monto from public.pagos p
   where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  5000::numeric,
  'El pago guarda el monto recibido'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'El pedido entregado conserva su estado tras registrar el pago'
);
select is(
  (select i.precio from public.pedido_items i
   where i.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  10000::numeric,
  'Las líneas del pedido entregado no cambian al administrar pagos'
);

select throws_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'insert',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 20000,
         'fecha_pago', '2026-12-11'
       ))
     ) $$,
  '23514',
  null,
  'Se rechaza un pago que supera el saldo pendiente del pedido entregado'
);
select is(
  (select count(*)::integer from public.pagos
   where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'El rechazo por saldo no deja pagos parciales'
);

select lives_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'update',
         'id', (select p.id from public.pagos p
                where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 12000,
         'fecha_pago', '2026-12-12'
       ))
     ) $$,
  'Admin edita un pago de un pedido entregado'
);
select is(
  (select p.monto from public.pagos p
   where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  12000::numeric,
  'La edición actualiza el monto del pago'
);
select lives_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'insert',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where es_efectivo),
         'monto', 8000,
         'fecha_pago', '2026-12-12'
       ))
     ) $$,
  'Admin registra un segundo pago hasta cubrir el total del pedido entregado'
);
select is(
  (select coalesce(sum(p.monto), 0) from public.pagos p
   where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  20000::numeric,
  'El total abonado coincide con los pagos registrados'
);
select lives_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       '[]'::jsonb,
       array[(select p.id from public.pagos p
              where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
                and p.cuenta_bancaria_id = (select c.id from public.cuentas_bancarias c where c.es_efectivo))]
     ) $$,
  'Admin elimina físicamente un pago de un pedido entregado'
);
select is(
  (select count(*)::integer from public.pagos
   where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'La eliminación afecta solo al pago indicado'
);
select is(
  (select coalesce(sum(p.monto), 0) from public.pagos p
   where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  12000::numeric,
  'El total abonado se recalcula tras eliminar el pago'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'El pedido entregado sigue entregado tras editar y eliminar pagos'
);
select throws_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'update',
         'id', (select p.id from public.pagos p
                where p.pedido_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 1000,
         'fecha_pago', '2026-12-10'
       ))
     ) $$,
  '22023',
  'Uno de los pagos no pertenece a este pedido.',
  'No se puede editar un pago de otro pedido mediante el pedido entregado'
);
select throws_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       '[]'::jsonb,
       array[(select p.id from public.pagos p
              where p.pedido_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')]
     ) $$,
  '22023',
  'Uno de los pagos a eliminar no existe o no pertenece a este pedido.',
  'No se puede eliminar un pago de otro pedido mediante el pedido entregado'
);
select throws_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object(
         'op', 'update',
         'id', '00000000-0000-4000-8000-000000000000',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 1000,
         'fecha_pago', '2026-12-10'
       ))
     ) $$,
  '22023',
  null,
  'La RPC rechaza editar un pago inexistente'
);
select throws_ok(
  $$ select public.update_pedido_pagos(
       'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
       '[]'::jsonb
     ) $$,
  'P0002',
  'El pedido no existe o ya no está disponible.',
  'La RPC devuelve P0002 si el pedido no existe'
);

-- Pedido no entregado ---------------------------------------------------

select lives_ok(
  $$ select public.update_pedido_pagos(
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       jsonb_build_array(jsonb_build_object(
         'op', 'insert',
         'cuenta_bancaria_id', (select id from public.cuentas_bancarias where nombre = 'CUENTA TEST'),
         'monto', 5000,
         'fecha_pago', '2026-12-11'
       ))
     ) $$,
  'La RPC de pagos también funciona en un pedido no entregado'
);
select is(
  (select coalesce(sum(p.monto), 0) from public.pagos p
   where p.pedido_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  5000::numeric,
  'El pedido no entregado conserva su pago registrado'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  false,
  'Registrar pagos no marca como entregado un pedido pendiente'
);

-- Permisos y escrituras directas -----------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ select public.update_pedido_pagos('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[]'::jsonb) $$,
  '42501',
  'No tienes permisos para actualizar pagos de pedidos.',
  'User no puede administrar pagos'
);

reset role;
set local role anon;

select throws_ok(
  $$ select public.update_pedido_pagos('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[]'::jsonb) $$,
  '42501',
  null,
  'anon no puede administrar pagos'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ insert into public.pagos (pedido_id, cuenta_bancaria_id, monto, fecha_pago)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
             (select id from public.cuentas_bancarias where es_efectivo),
             1000, '2026-12-12') $$,
  '42501',
  null,
  'authenticated sigue sin poder insertar pagos directamente'
);
select throws_ok(
  $$ update public.pedidos set nombre_cliente = 'OTRO CLIENTE'
     where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'authenticated sigue sin poder actualizar pedidos directamente'
);
select throws_ok(
  $$ update public.pedido_items set precio = 1
     where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'authenticated sigue sin poder actualizar líneas directamente'
);

-- Manager: eliminación de pagos en pedido entregado ----------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.update_pedido_pagos(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       '[]'::jsonb,
       array[(select p.id from public.pagos p
              where p.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')]
     ) $$,
  'Manager elimina el pago restante de un pedido entregado'
);
select is(
  (select count(*)::integer from public.pagos
   where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'El pedido entregado queda sin pagos tras la eliminación'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'El pedido entregado sigue entregado tras la eliminación del Manager'
);

select * from finish();

rollback;

