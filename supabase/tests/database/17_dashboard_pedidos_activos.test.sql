-- Dashboard: pedidos activos en los indicadores y cálculos financieros y columna
-- Cliente en Últimos pedidos. Cubre Pedidos creados y Valor de pedidos, pagos
-- recibidos, variación mensual, actividad de cinco meses, pagos por cuenta,
-- cuentas por cobrar, filtros y paginación keyset de Últimos pedidos,
-- nombre_cliente y regresión de Pedidos y Pagos.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(44);

-- Aislamiento transaccional: la transacción termina en rollback.
alter table public.users disable trigger users_enforce_last_admin;
delete from public.gastos;
delete from public.pagos;
delete from public.pedidos;
delete from public.cuentas_bancarias where not es_efectivo;
delete from auth.users;
alter table public.users enable trigger users_enforce_last_admin;

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'admin@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

insert into public.cuentas_bancarias
  (id, nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
values
  ('a0000000-0000-4000-8000-000000000001', 'CUENTA A', 'Banco de Chile', 'Cuenta Corriente', '111', '1-9', 'TITULAR A');

insert into public.tallas (nombre) values ('T17');

insert into public.productos (nombre) values ('PRODUCTO PEDIDOS ACTIVOS');

insert into public.producto_variantes (producto_id, talla_id, precio)
select p.id, t.id, 50000
from public.productos p
cross join public.tallas t
where p.nombre = 'PRODUCTO PEDIDOS ACTIVOS'
  and t.nombre = 'T17';

insert into public.pedidos (id, nombre_cliente, telefono_cliente, fecha_entrega, activo) values
  ('10000000-0000-4000-8000-000000000001', 'CLIENTE ACTIVO UNO', '+56910000001', '2026-11-10', true),
  ('10000000-0000-4000-8000-000000000002', 'CLIENTE ACTIVO DOS', '+56910000002', '2026-11-15', true),
  ('10000000-0000-4000-8000-000000000003', 'CLIENTE INACTIVO UNO', '+56910000003', '2026-11-20', false),
  ('10000000-0000-4000-8000-000000000004', 'CLIENTE INACTIVO DOS', '+56910000004', '2026-11-25', false),
  ('10000000-0000-4000-8000-000000000005', 'CLIENTE INACTIVO TRES', '+56910000005', '2026-11-28', false),
  ('10000000-0000-4000-8000-000000000006', 'CLIENTE ACTIVO TRES', '+56910000006', '2026-11-28', true),
  ('10000000-0000-4000-8000-000000000007', 'CLIENTE ACTIVO HISTORICO', '+56910000007', '2026-10-20', true),
  ('10000000-0000-4000-8000-000000000008', 'CLIENTE INACTIVO HISTORICO', '+56910000008', '2026-10-15', false),
  ('10000000-0000-4000-8000-000000000009', 'CLIENTE ACTIVO SEPTIEMBRE', '+56910000009', '2026-09-20', true);

insert into public.pedido_items (pedido_id, nombre, talla, precio, cantidad, completo) values
  ('10000000-0000-4000-8000-000000000001', 'PRODUCTO', 'M', 100000, 1, true),
  ('10000000-0000-4000-8000-000000000002', 'PRODUCTO', 'M', 50000, 1, true),
  ('10000000-0000-4000-8000-000000000003', 'PRODUCTO', 'M', 80000, 1, true),
  ('10000000-0000-4000-8000-000000000004', 'PRODUCTO', 'M', 60000, 1, true),
  ('10000000-0000-4000-8000-000000000005', 'PRODUCTO', 'M', 40000, 1, true),
  ('10000000-0000-4000-8000-000000000006', 'PRODUCTO', 'M', 30000, 1, true),
  ('10000000-0000-4000-8000-000000000007', 'PRODUCTO', 'M', 70000, 1, true),
  ('10000000-0000-4000-8000-000000000008', 'PRODUCTO', 'M', 90000, 1, true),
  ('10000000-0000-4000-8000-000000000009', 'PRODUCTO', 'M', 20000, 1, true);

update public.pedidos p
set created_at = v.created_at
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, '2026-11-05 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000002'::uuid, '2026-11-10 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000003'::uuid, '2026-11-15 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000004'::uuid, '2026-11-18 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000005'::uuid, '2026-11-21 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000006'::uuid, '2026-11-20 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000007'::uuid, '2026-10-05 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000008'::uuid, '2026-10-10 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000009'::uuid, '2026-09-01 15:00:00+00'::timestamptz)
) as v(id, created_at)
where p.id = v.id;

-- El pedido P2 queda entregado y activo: la entrega es independiente de la actividad.
update public.pedidos
set entregado = true
where id = '10000000-0000-4000-8000-000000000002';

-- Pagos de pedidos activos e inactivos repartidos entre septiembre y diciembre.
insert into public.pagos (id, pedido_id, cuenta_bancaria_id, monto, fecha_pago) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 40000, '2026-11-06'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 20000, '2026-12-03'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', (select id from public.cuentas_bancarias where es_efectivo), 50000, '2026-11-12'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 30000, '2026-11-18'),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003', (select id from public.cuentas_bancarias where es_efectivo), 10000, '2026-11-19'),
  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 7000, '2026-10-14'),
  ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 5000, '2026-09-10'),
  ('30000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000001', 10000, '2026-10-06'),
  ('30000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000001', 20000, '2026-09-15');

insert into public.gastos (id, cuenta_bancaria_id, monto, fecha_cargo, motivo) values
  ('20000000-0000-4000-8000-000000000001', null, 8000, '2026-11-10', 'INSUMOS');

-- Tablas temporales para capturar respuestas de las RPC.
create temp table res (clave text primary key, data jsonb);
create temp table ult (
  clave text,
  id uuid,
  numero_pedido bigint,
  nombre_cliente text,
  total numeric,
  saldo_pendiente numeric,
  created_at timestamptz,
  hay_mas boolean
);
create temp table reg (clave text primary key, id uuid);
grant select, insert, update, delete on res to authenticated;
grant select, insert, update, delete on ult to authenticated;
grant select, insert, update, delete on reg to authenticated;

-- Firma, retorno y privilegios ------------------------------------------------

select has_function(
  'public',
  'dashboard_ultimos_pedidos',
  array['text', 'text', 'timestamptz', 'uuid', 'integer'],
  'dashboard_ultimos_pedidos conserva su firma'
);
select ok(
  (
    select pg_catalog.pg_get_function_result(p.oid) like '%nombre_cliente text%'
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'dashboard_ultimos_pedidos'
  ),
  'El retorno de dashboard_ultimos_pedidos incluye nombre_cliente'
);
select ok(
  has_function_privilege('authenticated', 'public.dashboard_resumen(text)', 'EXECUTE')
  and has_function_privilege(
    'authenticated',
    'public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer)',
    'EXECUTE'
  )
  and not has_function_privilege('anon', 'public.dashboard_resumen(text)', 'EXECUTE')
  and not has_function_privilege(
    'anon',
    'public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer)',
    'EXECUTE'
  ),
  'Las RPC del Dashboard conservan sus privilegios'
);
select ok(
  (
    select bool_and(not p.prosecdef and p.proconfig is not null)
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('dashboard_resumen', 'dashboard_ultimos_pedidos')
  ),
  'Las RPC del Dashboard siguen siendo SECURITY INVOKER con search_path fijo'
);

-- Respuestas de las RPC como Admin --------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into res (clave, data) values
  ('nov', public.dashboard_resumen('2026-11')),
  ('oct', public.dashboard_resumen('2026-10')),
  ('sep', public.dashboard_resumen('2026-09'));

insert into ult
select 'todos_all', * from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50);

insert into ult
select 'con_saldo', * from public.dashboard_ultimos_pedidos('2026-11', 'con-saldo', null, null, 50);

insert into ult
select 'sin_saldo', * from public.dashboard_ultimos_pedidos('2026-11', 'sin-saldo', null, null, 50);

insert into ult
select 'todos_p1', * from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 2);

with cursor as (
  select created_at, id from ult
  where clave = 'todos_p1'
  order by created_at asc, id asc
  limit 1
)
insert into ult
select 'todos_p2', r.*
from cursor c
cross join lateral public.dashboard_ultimos_pedidos('2026-11', 'todos', c.created_at, c.id, 2) r;

-- Pagos recibidos y variación mensual -----------------------------------------

select is(
  (select (data->'indicadores'->>'pagosRecibidos')::numeric from res where clave = 'nov'),
  90000::numeric,
  'Pagos recibidos suma solo los pagos de pedidos activos (90000)'
);
select is(
  (select (data->'indicadores'->>'pagosMesAnterior')::numeric from res where clave = 'nov'),
  10000::numeric,
  'La variación toma como base solo pagos de pedidos activos del mes anterior (10000)'
);
select is(
  (select (data->'indicadores'->>'variacionPorcentaje')::numeric from res where clave = 'nov'),
  800::numeric,
  'La variación mensual excluye los pagos de pedidos inactivos (+800%)'
);
-- Pedidos creados y valor de pedidos -------------------------------------------

select ok(
  (
    select p.activo and p.entregado
    from public.pedidos p
    where p.id = '10000000-0000-4000-8000-000000000002'
  ),
  'El pedido entregado de la fixture sigue activo'
);
select is(
  (select (data->'indicadores'->>'pedidosCreados')::bigint from res where clave = 'nov'),
  3::bigint,
  'Pedidos creados contabiliza solo pedidos activos del mes, incluido el entregado activo (3)'
);
select is(
  (select (data->'indicadores'->>'valorPedidos')::numeric from res where clave = 'nov'),
  180000::numeric,
  'Valor de pedidos suma el total oficial de los pedidos activos (100000 + 50000 + 30000)'
);
select ok(
  (
    select (data->'indicadores'->>'pedidosCreados')::bigint = 1
      and (data->'indicadores'->>'valorPedidos')::numeric = 70000
    from res where clave = 'oct'
  ),
  'Octubre contabiliza solo su pedido activo y excluye el inactivo (1 y 70000)'
);
select ok(
  (
    select (data->'indicadores'->>'pedidosCreados')::bigint = 1
      and (data->'indicadores'->>'valorPedidos')::numeric = 20000
    from res where clave = 'sep'
  ),
  'Septiembre contabiliza solo su pedido activo sin mezclar otros meses (1 y 20000)'
);

-- Pagos por cuenta -------------------------------------------------------------

select is(
  (select data->'pagosPorCuenta' from res where clave = 'nov'),
  jsonb_build_array(
    jsonb_build_object(
      'cuentaBancariaId', (select id::text from public.cuentas_bancarias where es_efectivo),
      'nombre', 'EFECTIVO',
      'monto', 50000
    ),
    jsonb_build_object(
      'cuentaBancariaId', 'a0000000-0000-4000-8000-000000000001',
      'nombre', 'CUENTA A',
      'monto', 40000
    )
  ),
  'Pagos por cuenta excluye los pagos de pedidos inactivos, incluida EFECTIVO'
);

-- Actividad mensual de cinco meses ---------------------------------------------

select is(
  (
    select jsonb_agg((m->>'pagosRecibidos')::numeric order by ord)
    from res,
         jsonb_array_elements(data->'meses') with ordinality as t(m, ord)
    where clave = 'nov'
  ),
  jsonb_build_array(0, 0, 20000, 10000, 90000),
  'Los cinco meses de Actividad mensual excluyen los pagos de pedidos inactivos'
);
select is(
  (
    select jsonb_agg((m->>'pedidos')::integer order by ord)
    from res,
         jsonb_array_elements(data->'meses') with ordinality as t(m, ord)
    where clave = 'nov'
  ),
  jsonb_build_array(0, 0, 1, 2, 6),
  'La contabilización de pedidos en Actividad mensual se mantiene sin cambios'
);
select is(
  (select data->'meses'->4 from res where clave = 'nov'),
  jsonb_build_object('mes', '2026-11', 'pedidos', 6, 'pagosRecibidos', 90000, 'gastos', 8000),
  'El mes seleccionado conserva gastos y pedidos, con pagos solo de pedidos activos'
);

-- Cuentas por cobrar -----------------------------------------------------------

select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'nov'),
  70000::numeric,
  'Cuentas por cobrar del mes contabiliza pedidos activos y excluye inactivos (70000)'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesesAnteriores')::numeric from res where clave = 'nov'),
  60000::numeric,
  'Las cuentas por cobrar de meses anteriores excluyen pedidos inactivos (60000)'
);
select is(
  (
    select saldo_pendiente from ult
    where clave = 'todos_all' and id = '10000000-0000-4000-8000-000000000001'
  ),
  40000::numeric,
  'El saldo del pedido activo usa todos sus pagos aunque sean de otro mes'
);

-- Últimos pedidos: filtros, cliente y paginación -------------------------------

select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'todos_all'
  ),
  array[
    '10000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001'
  ],
  'Todos muestra solo pedidos activos del mes seleccionado'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'con_saldo'
  ),
  array[
    '10000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001'
  ],
  'Con saldo pendiente muestra solo pedidos activos con saldo positivo'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'sin_saldo'
  ),
  array['10000000-0000-4000-8000-000000000002'],
  'Sin saldo pendiente muestra solo pedidos activos sin saldo'
);
select ok(
  (
    select bool_and(
      nombre_cliente = 'CLIENTE ACTIVO TRES'
      and total = 30000
      and saldo_pendiente = 30000
      and numero_pedido > 0
    )
    from ult
    where clave = 'todos_all' and id = '10000000-0000-4000-8000-000000000006'
  ),
  'La RPC devuelve el nombre del cliente junto con el resto de campos'
);
select is(
  (
    select array_agg(nombre_cliente order by created_at desc, id desc)
    from ult where clave = 'todos_all'
  ),
  array['CLIENTE ACTIVO TRES', 'CLIENTE ACTIVO DOS', 'CLIENTE ACTIVO UNO'],
  'Cada pedido trae el nombre_cliente que le corresponde'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'todos_p1'
  ),
  array[
    '10000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000002'
  ],
  'Los pedidos inactivos no ocupan posiciones de la primera página'
);
select ok(
  (select bool_and(hay_mas) from ult where clave = 'todos_p1'),
  'La primera página indica que hay más pedidos activos'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'todos_p2'
  ),
  array['10000000-0000-4000-8000-000000000001'],
  'La página siguiente continúa con el cursor sin saltos por pedidos inactivos'
);
select ok(
  (select not hay_mas from ult where clave = 'todos_p2' limit 1),
  'La última página con activos indica que no hay más registros'
);
select is(
  (
    select count(*)::integer
    from ult
    where clave in ('todos_p1', 'todos_p2')
  ),
  3,
  'Las páginas recorren todos los pedidos activos del mes sin duplicados'
);

-- Regresión: Pedidos y Pagos mantienen su funcionamiento -----------------------

insert into reg (clave, id)
select 'pedido', public.create_pedido_with_items(
  'CLIENTE REGRESION',
  '+56912345678',
  '2026-12-01',
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from public.productos where nombre = 'PRODUCTO PEDIDOS ACTIVOS'),
    'variante_id', (
      select v.id
      from public.producto_variantes v
      join public.productos p on p.id = v.producto_id
      where p.nombre = 'PRODUCTO PEDIDOS ACTIVOS'
    ),
    'precio', 50000,
    'cantidad', 1
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', 'a0000000-0000-4000-8000-000000000001',
    'monto', 20000,
    'fecha_pago', '2026-11-26'
  ))
);

reset role;

update public.pedidos p
set created_at = '2026-11-25 15:00:00+00'::timestamptz
where p.id = (select id from reg where clave = 'pedido');

set local role authenticated;

insert into res (clave, data) values ('nov_reg', public.dashboard_resumen('2026-11'));

select is(
  (select (data->'indicadores'->>'pagosRecibidos')::numeric from res where clave = 'nov_reg'),
  110000::numeric,
  'Un pedido activo creado con pago de noviembre se contabiliza en Pagos recibidos'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'nov_reg'),
  100000::numeric,
  'El nuevo pedido activo incrementa las cuentas por cobrar del mes'
);
select ok(
  (
    select bool_and(nombre_cliente = 'CLIENTE REGRESION' and saldo_pendiente = 30000)
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = (select id from reg where clave = 'pedido')
  ),
  'El pedido creado aparece en Últimos pedidos con su cliente y saldo'
);
select ok(
  (
    select (data->'indicadores'->>'pedidosCreados')::bigint = 4
      and (data->'indicadores'->>'valorPedidos')::numeric = 230000
    from res where clave = 'nov_reg'
  ),
  'Un pedido activo creado en el mes incrementa Pedidos creados y Valor de pedidos'
);

select public.update_pedido_with_items(
  (select id from reg where clave = 'pedido'),
  'CLIENTE REGRESION EDITADO',
  '+56912345678',
  '2026-12-01',
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from reg where clave = 'pedido')),
    'precio', 50000,
    'cantidad', 1,
    'completo', false
  )),
  '[]'::jsonb,
  '{}'::uuid[]
);

select is(
  (
    select nombre_cliente
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = (select id from reg where clave = 'pedido')
  ),
  'CLIENTE REGRESION EDITADO',
  'La edición del pedido actualiza el cliente mostrado en Últimos pedidos'
);

select public.set_pedido_activo((select id from reg where clave = 'pedido'), false);

insert into res (clave, data) values ('nov_off', public.dashboard_resumen('2026-11'));

select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 90000
      and (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric = 70000
    from res where clave = 'nov_off'
  ),
  'Desactivar un pedido lo excluye de pagos recibidos y cuentas por cobrar'
);
select ok(
  (
    select (data->'indicadores'->>'pedidosCreados')::bigint = 3
      and (data->'indicadores'->>'valorPedidos')::numeric = 180000
    from res where clave = 'nov_off'
  ),
  'Desactivar un pedido lo excluye de Pedidos creados y Valor de pedidos'
);
select is(
  (
    select count(*)::integer
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = (select id from reg where clave = 'pedido')
  ),
  0,
  'Desactivar un pedido lo retira de Últimos pedidos'
);

select public.set_pedido_activo((select id from reg where clave = 'pedido'), true);

insert into res (clave, data) values ('nov_on', public.dashboard_resumen('2026-11'));

select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 110000
      and (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric = 100000
    from res where clave = 'nov_on'
  ),
  'Reactivar un pedido lo devuelve a pagos recibidos y cuentas por cobrar'
);
select ok(
  (
    select (data->'indicadores'->>'pedidosCreados')::bigint = 4
      and (data->'indicadores'->>'valorPedidos')::numeric = 230000
    from res where clave = 'nov_on'
  ),
  'Reactivar un pedido lo devuelve a Pedidos creados y Valor de pedidos en su mes de creación'
);

select public.update_pedido_with_items(
  (select id from reg where clave = 'pedido'),
  'CLIENTE REGRESION EDITADO',
  '+56912345678',
  '2026-12-01',
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from reg where clave = 'pedido')),
    'precio', 50000,
    'cantidad', 1,
    'completo', false
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'update',
    'id', (select p.id from public.pagos p where p.pedido_id = (select id from reg where clave = 'pedido')),
    'cuenta_bancaria_id', 'a0000000-0000-4000-8000-000000000001',
    'monto', 45000,
    'fecha_pago', '2026-11-26'
  )),
  '{}'::uuid[]
);

insert into res (clave, data) values ('nov_pago_edit', public.dashboard_resumen('2026-11'));

select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 135000
      and (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric = 75000
    from res where clave = 'nov_pago_edit'
  ),
  'Editar un pago actualiza pagos recibidos y el saldo pendiente del pedido'
);

select public.update_pedido_with_items(
  (select id from reg where clave = 'pedido'),
  'CLIENTE REGRESION EDITADO',
  '+56912345678',
  '2026-12-01',
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from reg where clave = 'pedido')),
    'precio', 50000,
    'cantidad', 1,
    'completo', false
  )),
  '[]'::jsonb,
  array(select p.id from public.pagos p where p.pedido_id = (select id from reg where clave = 'pedido'))
);

insert into res (clave, data) values ('nov_pago_del', public.dashboard_resumen('2026-11'));

select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 90000
      and (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric = 120000
      and (
        select count(*)
        from public.pagos p
        where p.pedido_id = (select id from reg where clave = 'pedido')
      ) = 0
    from res where clave = 'nov_pago_del'
  ),
  'Eliminar un pago lo retira de pagos recibidos y restaura el saldo del pedido'
);

select public.update_pedido_with_items(
  (select id from reg where clave = 'pedido'),
  'CLIENTE REGRESION EDITADO',
  '+56912345678',
  '2026-12-01',
  null,
  false,
  jsonb_build_array(jsonb_build_object(
    'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from reg where clave = 'pedido')),
    'precio', 50000,
    'cantidad', 1,
    'completo', false
  )),
  jsonb_build_array(jsonb_build_object(
    'op', 'insert',
    'cuenta_bancaria_id', 'a0000000-0000-4000-8000-000000000001',
    'monto', 10000,
    'fecha_pago', '2026-11-27'
  )),
  '{}'::uuid[]
);

insert into res (clave, data) values ('nov_pago_new', public.dashboard_resumen('2026-11'));

select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 100000
      and (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric = 110000
    from res where clave = 'nov_pago_new'
  ),
  'Registrar un pago nuevo lo suma a pagos recibidos y reduce el saldo pendiente'
);

-- Usuario sin permisos --------------------------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ select public.dashboard_resumen('2026-11') $$,
  '42501',
  null,
  'User no puede ejecutar dashboard_resumen'
);
select throws_ok(
  $$ select * from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 5) $$,
  '42501',
  null,
  'User no puede ejecutar dashboard_ultimos_pedidos'
);

reset role;

select * from finish();

rollback;
