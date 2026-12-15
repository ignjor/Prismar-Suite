-- Entrega global del pedido independiente del estado de confección de las
-- líneas: RPC set_pedido_entregado, permisos e invariantes (20261215000000).

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

alter table public.users disable trigger users_enforce_last_admin;
delete from public.pagos;
delete from auth.users;
delete from public.pedidos;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

insert into public.pedidos (id, nombre_cliente, telefono_cliente, fecha_entrega, entregado) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'CLIENTE ADMIN', '+56912345678', current_date + 5, false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'CLIENTE MANAGER', '+56922222222', current_date + 3, false);

insert into public.pedido_items (pedido_id, nombre, tipo_prenda, empresa, talla, precio, cantidad, completo, medidas) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'POLERON', 'POLERON', 'COLEGIO A', 'M', 10000, 2, true, '{}'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'PANTALON', 'PANTALON', 'COLEGIO A', 'L', 15000, 1, false, '{}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'POLERA', 'POLERA', 'COLEGIO B', 'S', 8000, 1, false, '{}');

-- Estructura y permisos -----------------------------------------------------

select has_function(
  'public',
  'set_pedido_entregado',
  array['uuid'],
  'Existe la RPC set_pedido_entregado'
);
select ok(
  has_function_privilege('authenticated', 'public.set_pedido_entregado(uuid)', 'EXECUTE'),
  'authenticated puede ejecutar set_pedido_entregado'
);
select ok(
  not has_function_privilege('anon', 'public.set_pedido_entregado(uuid)', 'EXECUTE'),
  'anon no puede ejecutar set_pedido_entregado'
);

-- Admin: entrega con productos pendientes sin tocar sus estados -------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.set_pedido_entregado('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  'Admin marca como entregado un pedido con productos pendientes'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'El pedido queda entregado'
);
select is(
  (select string_agg(i.nombre || ':' || i.completo::text, '|' order by i.nombre)
   from public.pedido_items i
   where i.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'PANTALON:false|POLERON:true',
  'Los estados individuales de los productos no cambian'
);
select lives_ok(
  $$ select public.set_pedido_entregado('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  'Volver a marcar como entregado es idempotente'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'El pedido sigue entregado tras la segunda llamada'
);

select lives_ok(
  $$ set constraints all immediate $$,
  'Los invariantes diferidos aceptan un pedido entregado con líneas pendientes'
);
set constraints all deferred;

select throws_ok(
  $$ update public.pedido_items set completo = false
     where pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'authenticated no puede modificar líneas directamente'
);
select throws_ok(
  $$ select public.update_pedido_with_items(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'CLIENTE ADMIN',
       '+56912345678',
       current_date + 5,
       null,
       true,
       jsonb_build_array(
         jsonb_build_object(
           'id', (select i.id from public.pedido_items i
                  where i.pedido_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
                    and i.nombre = 'POLERON'),
           'precio', 12000
         )
       ),
       '[]'::jsonb
     ) $$,
  '23514',
  null,
  'Un pedido entregado sigue sin poder editarse mediante update_pedido_with_items'
);

-- anon y user no pueden entregar --------------------------------------------

reset role;
set local role anon;

select throws_ok(
  $$ select public.set_pedido_entregado('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') $$,
  '42501',
  null,
  'anon no puede entregar pedidos'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ select public.set_pedido_entregado('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') $$,
  '42501',
  null,
  'User no puede entregar pedidos'
);

-- Manager: entrega sin cambiar el estado pendiente de su producto -----------

reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.set_pedido_entregado('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') $$,
  'Manager marca como entregado su pedido con una línea pendiente'
);
select is(
  (select p.entregado from public.pedidos p
   where p.id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  true,
  'El pedido del Manager queda entregado'
);
select is(
  (select i.completo from public.pedido_items i
   where i.pedido_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  false,
  'La línea pendiente del pedido entregado se conserva pendiente'
);

select throws_ok(
  $$ select public.set_pedido_entregado('cccccccc-cccc-4ccc-8ccc-cccccccccccc') $$,
  'P0002',
  'El pedido no existe o ya no está disponible.',
  'Un pedido inexistente devuelve P0002'
);

select * from finish();

rollback;

