-- RPC del Dashboard: dashboard_resumen, dashboard_ultimos_pedidos y
-- dashboard_gastos_mes. Cubre indicadores, actividad de cinco meses,
-- cuentas por cobrar separadas, límites de America/Santiago, saldos,
-- filtros en PostgreSQL, paginación keyset, gastos y seguridad.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(92);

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
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'manager@prismar.test'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'user@prismar.test');

insert into public.users (id, role, nombre, apellido, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'Ana', 'Admin', 'admin@prismar.test'),
  ('22222222-2222-2222-2222-222222222222', 'manager', 'Marta', 'Manager', 'manager@prismar.test'),
  ('33333333-3333-3333-3333-333333333333', 'user', 'Uriel', 'Usuario', 'user@prismar.test');

insert into public.cuentas_bancarias
  (id, nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
values
  ('a0000000-0000-4000-8000-000000000001', 'CUENTA A', 'Banco de Chile', 'Cuenta Corriente', '111', '1-9', 'TITULAR A'),
  ('a0000000-0000-4000-8000-000000000002', 'CUENTA B', 'Banco de Chile', 'Cuenta Corriente', '222', '2-9', 'TITULAR B');

insert into public.pedidos (id, nombre_cliente, telefono_cliente, fecha_entrega, activo) values
  ('10000000-0000-4000-8000-000000000001', 'CLIENTE 1', '+56910000001', '2026-11-10', true),
  ('10000000-0000-4000-8000-000000000002', 'CLIENTE 2', '+56910000002', '2026-11-15', true),
  ('10000000-0000-4000-8000-000000000003', 'CLIENTE 3', '+56910000003', '2026-11-25', true),
  ('10000000-0000-4000-8000-000000000004', 'CLIENTE 4', '+56910000004', '2026-11-30', false),
  ('10000000-0000-4000-8000-000000000005', 'CLIENTE 5', '+56910000005', '2026-10-20', true),
  ('10000000-0000-4000-8000-000000000006', 'CLIENTE 6', '+56910000006', '2026-10-10', true),
  ('10000000-0000-4000-8000-000000000007', 'CLIENTE 7', '+56910000007', '2026-09-15', true),
  ('10000000-0000-4000-8000-000000000008', 'CLIENTE 8', '+56910000008', '2026-07-20', true),
  ('10000000-0000-4000-8000-000000000009', 'CLIENTE 9', '+56910000009', '2026-11-05', true),
  ('10000000-0000-4000-8000-000000000010', 'CLIENTE 10', '+56910000010', '2026-11-05', true),
  ('10000000-0000-4000-8000-000000000011', 'CLIENTE 11', '+56910000011', '2026-12-10', true),
  ('10000000-0000-4000-8000-000000000012', 'CLIENTE 12', '+56910000012', '2026-12-01', true),
  ('10000000-0000-4000-8000-000000000013', 'CLIENTE 13', '+56910000013', '2026-12-01', true),
  ('10000000-0000-4000-8000-000000000014', 'CLIENTE 14', '+56910000014', '2026-12-01', true),
  ('10000000-0000-4000-8000-000000000015', 'CLIENTE 15', '+56910000015', '2026-11-20', true),
  ('10000000-0000-4000-8000-000000000016', 'CLIENTE 16', '+56910000016', '2026-11-20', true);

insert into public.pedido_items (pedido_id, nombre, talla, precio, cantidad, completo) values
  ('10000000-0000-4000-8000-000000000001', 'PRODUCTO', 'M', 100000, 1, true),
  ('10000000-0000-4000-8000-000000000002', 'PRODUCTO', 'M', 30000, 2, true),
  ('10000000-0000-4000-8000-000000000002', 'PRODUCTO', 'L', 20000, 1, true),
  ('10000000-0000-4000-8000-000000000003', 'PRODUCTO', 'M', 50000, 1, true),
  ('10000000-0000-4000-8000-000000000004', 'PRODUCTO', 'M', 20000, 1, true),
  ('10000000-0000-4000-8000-000000000005', 'PRODUCTO', 'M', 90000, 1, true),
  ('10000000-0000-4000-8000-000000000006', 'PRODUCTO', 'M', 40000, 1, true),
  ('10000000-0000-4000-8000-000000000007', 'PRODUCTO', 'M', 70000, 1, true),
  ('10000000-0000-4000-8000-000000000008', 'PRODUCTO', 'M', 30000, 1, true),
  ('10000000-0000-4000-8000-000000000009', 'PRODUCTO', 'M', 10000, 1, true),
  ('10000000-0000-4000-8000-000000000010', 'PRODUCTO', 'M', 15000, 1, true),
  ('10000000-0000-4000-8000-000000000011', 'PRODUCTO', 'M', 50000, 1, true),
  ('10000000-0000-4000-8000-000000000012', 'PRODUCTO', 'M', 10000, 1, true),
  ('10000000-0000-4000-8000-000000000013', 'PRODUCTO', 'M', 10000, 1, true),
  ('10000000-0000-4000-8000-000000000014', 'PRODUCTO', 'M', 20000, 1, true),
  ('10000000-0000-4000-8000-000000000015', 'PRODUCTO', 'M', 10000, 1, true),
  ('10000000-0000-4000-8000-000000000016', 'PRODUCTO', 'M', 10000, 1, true);

update public.pedidos p
set created_at = v.created_at
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, '2026-11-05 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000002'::uuid, '2026-11-10 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000003'::uuid, '2026-11-20 13:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000004'::uuid, '2026-11-25 13:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000005'::uuid, '2026-10-15 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000006'::uuid, '2026-10-05 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000007'::uuid, '2026-09-10 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000008'::uuid, '2026-07-15 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000009'::uuid, '2026-11-01 02:30:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000010'::uuid, '2026-11-01 03:30:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000011'::uuid, '2026-12-02 15:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000012'::uuid, '2026-11-28 12:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000013'::uuid, '2026-11-28 12:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000014'::uuid, '2026-11-28 12:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000015'::uuid, '2026-11-15 12:00:00+00'::timestamptz),
  ('10000000-0000-4000-8000-000000000016'::uuid, '2026-11-14 12:00:00+00'::timestamptz)
) as v(id, created_at)
where p.id = v.id;

insert into public.pagos (id, pedido_id, cuenta_bancaria_id, monto, fecha_pago) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 100000, '2026-11-06'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 25000, '2026-11-12'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 15000, '2026-12-05'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 20000, '2026-10-20'),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000002', 20000, '2026-11-08'),
  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001', 40000, '2026-10-06'),
  ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000001', 10000, '2026-09-15'),
  ('30000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000001', 10000, '2026-11-29'),
  ('30000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000016', 'a0000000-0000-4000-8000-000000000001', 4000, '2026-11-16');


insert into public.gastos (id, cuenta_bancaria_id, monto, fecha_cargo, motivo) values
  ('20000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 12000, '2026-11-03', 'INSUMOS'),
  ('20000000-0000-4000-8000-000000000002', null, 8000, '2026-11-18', 'FLETE'),
  ('20000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 5000, '2026-11-18', 'LUZ'),
  ('20000000-0000-4000-8000-000000000004', null, 3000, '2026-11-30', 'AGUA'),
  ('20000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 7000, '2026-10-10', 'ARRIENDO'),
  ('20000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000002', 9000, '2026-12-01', 'DICIEMBRE');

update public.gastos
set created_at = '2026-11-18 12:00:00+00'::timestamptz
where id in (
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003'
);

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
create temp table gst (
  clave text,
  id uuid,
  motivo text,
  monto numeric,
  fecha_cargo date,
  cuenta_bancaria_id uuid,
  created_at timestamptz,
  hay_mas boolean
);
grant select, insert, update, delete on res to authenticated;
grant select, insert, update, delete on ult to authenticated;
grant select, insert, update, delete on gst to authenticated;

-- Funciones, privilegios e índices --------------------------------------------

select has_function('public', 'dashboard_resumen', array['text'], 'Existe dashboard_resumen');
select has_function(
  'public',
  'dashboard_ultimos_pedidos',
  array['text', 'text', 'timestamptz', 'uuid', 'integer'],
  'Existe dashboard_ultimos_pedidos'
);
select has_function(
  'public',
  'dashboard_gastos_mes',
  array['text', 'date', 'timestamptz', 'uuid', 'integer'],
  'Existe dashboard_gastos_mes'
);
select ok(
  has_function_privilege('authenticated', 'public.dashboard_resumen(text)', 'EXECUTE')
  and has_function_privilege(
    'authenticated',
    'public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer)',
    'EXECUTE'
  )
  and has_function_privilege(
    'authenticated',
    'public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer)',
    'EXECUTE'
  ),
  'authenticated puede ejecutar las tres RPC del Dashboard'
);
select ok(
  not has_function_privilege('anon', 'public.dashboard_resumen(text)', 'EXECUTE')
  and not has_function_privilege(
    'anon',
    'public.dashboard_ultimos_pedidos(text, text, timestamptz, uuid, integer)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'anon',
    'public.dashboard_gastos_mes(text, date, timestamptz, uuid, integer)',
    'EXECUTE'
  ),
  'anon no puede ejecutar las RPC del Dashboard'
);
select ok(
  (
    select bool_and(not p.prosecdef and p.proconfig is not null)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('dashboard_resumen', 'dashboard_ultimos_pedidos', 'dashboard_gastos_mes')
  ),
  'Las RPC son SECURITY INVOKER con search_path fijo'
);
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'pedidos'
      and indexname = 'pedidos_created_at_id_idx'
  )
  and exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'pagos'
      and indexname = 'pagos_fecha_pago_idx'
  ),
  'Existen los índices de apoyo para pedidos y pagos del Dashboard'
);


-- Resumen financiero ----------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into res (clave, data) values
  ('nov', public.dashboard_resumen('2026-11')),
  ('oct', public.dashboard_resumen('2026-10')),
  ('ago', public.dashboard_resumen('2026-08')),
  ('jul', public.dashboard_resumen('2026-07'));

insert into ult
select 'todos_p1', * from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 5);

with cursor as (
  select created_at, id from ult
  where clave = 'todos_p1'
  order by created_at asc, id asc
  limit 1
)
insert into ult
select 'todos_p2', r.*
from cursor c
cross join lateral public.dashboard_ultimos_pedidos(
  '2026-11', 'todos', c.created_at, c.id, 5
) r;

insert into ult
select 'con_p1', * from public.dashboard_ultimos_pedidos('2026-11', 'con-saldo', null, null, 5);

with cursor as (
  select created_at, id from ult
  where clave = 'con_p1'
  order by created_at asc, id asc
  limit 1
)
insert into ult
select 'con_p2', r.*
from cursor c
cross join lateral public.dashboard_ultimos_pedidos(
  '2026-11', 'con-saldo', c.created_at, c.id, 5
) r;

insert into ult
select 'sin', * from public.dashboard_ultimos_pedidos('2026-11', 'sin-saldo', null, null, 5);

insert into ult
select 'con_all', * from public.dashboard_ultimos_pedidos('2026-11', 'con-saldo', null, null, 50);

insert into gst
select 'nov_all', * from public.dashboard_gastos_mes('2026-11', null, null, null, 5);

insert into gst
select 'nov_lim2_p1', * from public.dashboard_gastos_mes('2026-11', null, null, null, 2);

with cursor as (
  select fecha_cargo, created_at, id from gst
  where clave = 'nov_lim2_p1'
  order by fecha_cargo asc, created_at asc, id asc
  limit 1
)
insert into gst
select 'nov_lim2_p2', r.*
from cursor c
cross join lateral public.dashboard_gastos_mes(
  '2026-11', c.fecha_cargo, c.created_at, c.id, 2
) r;

insert into gst
select 'oct', * from public.dashboard_gastos_mes('2026-10', null, null, null, 5);
insert into gst
select 'dic', * from public.dashboard_gastos_mes('2026-12', null, null, null, 5);


-- Noviembre: indicadores, actividad, cuentas por cobrar y pagos por cuenta.
select is(
  (select (data->'indicadores'->>'pagosRecibidos')::numeric from res where clave = 'nov'),
  159000::numeric,
  'Noviembre suma los pagos recibidos por fecha_pago (159000)'
);
select is(
  (select (data->'indicadores'->>'pedidosCreados')::bigint from res where clave = 'nov'),
  9::bigint,
  'Noviembre cuenta solo los pedidos activos creados por created_at (9)'
);
select is(
  (select (data->'indicadores'->>'valorPedidos')::numeric from res where clave = 'nov'),
  305000::numeric,
  'Noviembre calcula el valor oficial solo de los pedidos activos creados (305000)'
);
select is(
  (select (data->'indicadores'->>'pagosMesAnterior')::numeric from res where clave = 'nov'),
  60000::numeric,
  'La variación compara con los pagos de octubre (60000)'
);
select is(
  (select (data->'indicadores'->>'variacionPorcentaje')::numeric from res where clave = 'nov'),
  165::numeric,
  'La variación de noviembre es +165%'
);
select is(
  (select jsonb_array_length(data->'meses') from res where clave = 'nov'),
  5,
  'La actividad devuelve exactamente cinco meses'
);
select is(
  (
    select jsonb_agg(m->>'mes' order by ord)
    from res,
         jsonb_array_elements(data->'meses') with ordinality as t(m, ord)
    where clave = 'nov'
  ),
  jsonb_build_array('2026-07', '2026-08', '2026-09', '2026-10', '2026-11'),
  'Los cinco meses son consecutivos, ascendentes y terminan en el seleccionado'
);
select is(
  (select data->'meses'->0 from res where clave = 'nov'),
  jsonb_build_object('mes', '2026-07', 'pedidos', 1, 'pagosRecibidos', 0, 'gastos', 0),
  'Julio de la ventana de noviembre registra 1 pedido y sin pagos ni gastos'
);
select is(
  (select data->'meses'->1 from res where clave = 'nov'),
  jsonb_build_object('mes', '2026-08', 'pedidos', 0, 'pagosRecibidos', 0, 'gastos', 0),
  'Agosto sin movimientos intermedios aparece en cero'
);
select is(
  (select (data->'meses'->2->>'pagosRecibidos')::numeric from res where clave = 'nov'),
  10000::numeric,
  'Septiembre de la ventana registra pagos por 10000'
);
select is(
  (select (data->'meses'->3->>'pedidos')::integer from res where clave = 'nov'),
  3,
  'Octubre de la ventana registra 3 pedidos'
);
select is(
  (select (data->'meses'->3->>'pagosRecibidos')::numeric from res where clave = 'nov'),
  60000::numeric,
  'Octubre de la ventana registra pagos por 60000'
);
select is(
  (select (data->'meses'->3->>'gastos')::numeric from res where clave = 'nov'),
  7000::numeric,
  'Octubre de la ventana registra gastos por 7000'
);
select is(
  (select (data->'meses'->4->>'pedidos')::integer from res where clave = 'nov'),
  10,
  'Noviembre registra 10 pedidos en la actividad'
);
select is(
  (select (data->'meses'->4->>'pagosRecibidos')::numeric from res where clave = 'nov'),
  159000::numeric,
  'Noviembre registra pagos por 159000 en la actividad'
);
select is(
  (select (data->'meses'->4->>'gastos')::numeric from res where clave = 'nov'),
  28000::numeric,
  'Noviembre registra gastos por 28000 en la actividad'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'nov'),
  151000::numeric,
  'Cuentas por cobrar de noviembre suma solo pedidos activos creados en noviembre (151000)'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesesAnteriores')::numeric from res where clave = 'nov'),
  150000::numeric,
  'El saldo de meses anteriores se informa por separado (150000)'
);
select is(
  (select jsonb_array_length(data->'pagosPorCuenta') from res where clave = 'nov'),
  2,
  'Pagos por cuenta agrupa en dos cuentas en noviembre'
);
select is(
  (select data->'pagosPorCuenta' from res where clave = 'nov'),
  jsonb_build_array(
    jsonb_build_object('cuentaBancariaId', 'a0000000-0000-4000-8000-000000000001', 'nombre', 'CUENTA A', 'monto', 139000),
    jsonb_build_object('cuentaBancariaId', 'a0000000-0000-4000-8000-000000000002', 'nombre', 'CUENTA B', 'monto', 20000)
  ),
  'Pagos por cuenta ordena por monto descendente y conserva el nombre real'
);


-- Octubre: mes histórico con pedidos, pagos, gastos y deuda anterior.
select is(
  (select (data->'indicadores'->>'pagosRecibidos')::numeric from res where clave = 'oct'),
  60000::numeric,
  'Octubre suma pagos recibidos por 60000'
);
select is(
  (select (data->'indicadores'->>'pedidosCreados')::bigint from res where clave = 'oct'),
  3::bigint,
  'Octubre cuenta 3 pedidos creados'
);
select is(
  (select (data->'indicadores'->>'valorPedidos')::numeric from res where clave = 'oct'),
  140000::numeric,
  'Octubre calcula valor oficial de pedidos por 140000'
);
select is(
  (select (data->'indicadores'->>'pagosMesAnterior')::numeric from res where clave = 'oct'),
  10000::numeric,
  'La variación de octubre usa los pagos de septiembre (10000)'
);
select is(
  (select (data->'indicadores'->>'variacionPorcentaje')::numeric from res where clave = 'oct'),
  500::numeric,
  'La variación de octubre es +500%'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'oct'),
  60000::numeric,
  'Cuentas por cobrar de octubre suma solo sus pedidos (60000)'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesesAnteriores')::numeric from res where clave = 'oct'),
  90000::numeric,
  'La deuda anterior de octubre es 90000'
);
select is(
  (
    select jsonb_agg(m->>'mes' order by ord)
    from res,
         jsonb_array_elements(data->'meses') with ordinality as t(m, ord)
    where clave = 'oct'
  ),
  jsonb_build_array('2026-06', '2026-07', '2026-08', '2026-09', '2026-10'),
  'La ventana de octubre comprende de junio a octubre'
);
select is(
  (select data->'pagosPorCuenta' from res where clave = 'oct'),
  jsonb_build_array(
    jsonb_build_object('cuentaBancariaId', 'a0000000-0000-4000-8000-000000000001', 'nombre', 'CUENTA A', 'monto', 60000)
  ),
  'Pagos por cuenta de octubre agrupa los pagos de la cuenta A'
);

-- Agosto: mes sin actividad.
select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 0
      and (data->'indicadores'->>'pedidosCreados')::bigint = 0
      and (data->'indicadores'->>'valorPedidos')::numeric = 0
    from res where clave = 'ago'
  ),
  'Agosto no tiene pagos, pedidos ni valor de pedidos'
);
select is(
  (select data->'indicadores'->>'variacionPorcentaje' from res where clave = 'ago'),
  null,
  'Agosto sin base de comparación devuelve variación nula'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'ago'),
  0::numeric,
  'Agosto no tiene deuda de pedidos propios'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesesAnteriores')::numeric from res where clave = 'ago'),
  30000::numeric,
  'Agosto informa por separado la deuda de julio (30000)'
);
select is(
  (select data->'pagosPorCuenta' from res where clave = 'ago'),
  '[]'::jsonb,
  'Agosto sin pagos devuelve una lista vacía de cuentas'
);
select is(
  (
    select jsonb_agg(m->>'mes' order by ord)
    from res,
         jsonb_array_elements(data->'meses') with ordinality as t(m, ord)
    where clave = 'ago'
  ),
  jsonb_build_array('2026-04', '2026-05', '2026-06', '2026-07', '2026-08'),
  'La ventana de agosto comprende de abril a agosto'
);

-- Julio: pedidos sin pagos y mes anterior sin base.
select ok(
  (
    select (data->'indicadores'->>'pagosRecibidos')::numeric = 0
      and (data->'indicadores'->>'pedidosCreados')::bigint = 1
      and (data->'indicadores'->>'valorPedidos')::numeric = 30000
    from res where clave = 'jul'
  ),
  'Julio tiene 1 pedido por 30000 y ningún pago recibido'
);
select is(
  (select data->'indicadores'->>'variacionPorcentaje' from res where clave = 'jul'),
  null,
  'Julio con mes anterior en cero devuelve variación nula'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesSeleccionado')::numeric from res where clave = 'jul'),
  30000::numeric,
  'Julio informa su deuda propia por 30000'
);
select is(
  (select (data->'cuentasPorCobrar'->>'saldoMesesAnteriores')::numeric from res where clave = 'jul'),
  0::numeric,
  'Julio no tiene deuda de meses anteriores'
);
select is(
  (select data->'pagosPorCuenta' from res where clave = 'jul'),
  '[]'::jsonb,
  'Julio sin pagos devuelve una lista vacía de cuentas'
);

-- Límites de mes en America/Santiago y pedidos inactivos.
select is(
  (
    select count(*)::integer
    from public.dashboard_ultimos_pedidos('2026-10', 'todos', null, null, 50)
    where id = '10000000-0000-4000-8000-000000000009'
  ),
  1,
  'El pedido del 31-10 23:30 de Santiago pertenece a octubre'
);
select is(
  (
    select count(*)::integer
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = '10000000-0000-4000-8000-000000000009'
  ),
  0,
  'El pedido del 31-10 23:30 de Santiago no pertenece a noviembre'
);
select is(
  (
    select count(*)::integer
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = '10000000-0000-4000-8000-000000000010'
  ),
  1,
  'El pedido del 01-11 00:30 de Santiago pertenece a noviembre'
);
select is(
  (
    select count(*)::integer
    from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, null, 50)
    where id = '10000000-0000-4000-8000-000000000004'
  ),
  0,
  'El pedido inactivo queda excluido de Últimos pedidos'
);
select throws_ok(
  $$ select public.dashboard_resumen('2026-13') $$,
  '22023',
  null,
  'dashboard_resumen rechaza un mes con formato inválido'
);


-- Últimos pedidos: paginación keyset, filtros y orden ---------------------------

select is(
  (select count(*)::integer from ult where clave = 'todos_p1'),
  5,
  'La primera página de Todos devuelve cinco pedidos'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'todos_p1'
  ),
  array[
    '10000000-0000-4000-8000-000000000014',
    '10000000-0000-4000-8000-000000000013',
    '10000000-0000-4000-8000-000000000012',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000015'
  ],
  'La primera página ordena de más reciente a más antiguo y desempata por id'
);
select ok(
  (select bool_and(hay_mas) from ult where clave = 'todos_p1'),
  'La primera página de Todos indica que hay más registros'
);
select is(
  (select count(*)::integer from ult where clave = 'todos_p2'),
  4,
  'La segunda página de Todos devuelve los pedidos activos restantes'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'todos_p2'
  ),
  array[
    '10000000-0000-4000-8000-000000000016',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000010'
  ],
  'La segunda página continúa con el cursor y conserva el orden'
);
select ok(
  (select not hay_mas from ult where clave = 'todos_p2' limit 1),
  'La última página de Todos indica que no hay más registros'
);
select is(
  (
    select count(distinct id)::integer from ult
    where clave in ('todos_p1', 'todos_p2')
  ),
  9,
  'No hay pedidos duplicados entre páginas'
);
select is(
  (select count(*)::integer from ult where clave in ('todos_p1', 'todos_p2')),
  9,
  'Todos los pedidos activos del mes se recorren una sola vez'
);
select is(
  (
    select saldo_pendiente from ult
    where clave = 'todos_p2' and id = '10000000-0000-4000-8000-000000000002'
  ),
  40000::numeric,
  'El saldo usa todos los pagos del pedido aunque uno sea de otro mes'
);
select ok(
  (
    select bool_and(saldo_pendiente = 0)
    from ult
    where clave in ('todos_p1', 'todos_p2')
      and id in (
        '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000013'
      )
  ),
  'Los pedidos pagados por completo no generan saldo pendiente'
);
select is(
  (select count(*)::integer from ult where clave = 'con_p1'),
  5,
  'El filtro Con saldo pendiente entrega cinco registros en la primera página'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'con_p1'
  ),
  array[
    '10000000-0000-4000-8000-000000000014',
    '10000000-0000-4000-8000-000000000012',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000015',
    '10000000-0000-4000-8000-000000000016'
  ],
  'El filtro Con saldo pendiente se aplica en PostgreSQL antes de paginar'
);
select ok(
  (select bool_and(hay_mas) from ult where clave = 'con_p1'),
  'La primera página con saldo pendiente indica que hay más registros'
);


select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'con_p2'
  ),
  array[
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000010'
  ],
  'La segunda página con saldo pendiente continúa con el cursor'
);
select ok(
  (select not hay_mas from ult where clave = 'con_p2' limit 1),
  'La última página con saldo pendiente no indica más registros'
);
select ok(
  (
    select count(*)::integer = 7 and bool_and(saldo_pendiente > 0)
    from ult where clave = 'con_all'
  ),
  'El filtro Con saldo pendiente devuelve solo pedidos activos con saldo positivo'
);
select is(
  (
    select array_agg(id::text order by created_at desc, id desc)
    from ult where clave = 'sin'
  ),
  array[
    '10000000-0000-4000-8000-000000000013',
    '10000000-0000-4000-8000-000000000001'
  ],
  'El filtro Sin saldo pendiente devuelve los pedidos pagados por completo'
);
select ok(
  (select bool_and(not hay_mas) from ult where clave = 'sin'),
  'Sin saldo pendiente no indica más registros cuando caben en la página'
);
select ok(
  (select bool_and(saldo_pendiente = 0) from ult where clave = 'sin'),
  'El filtro Sin saldo pendiente devuelve solo saldos en cero'
);
select throws_ok(
  $$ select * from public.dashboard_ultimos_pedidos('2026-11', 'otro', null, null, 5) $$,
  '22023',
  null,
  'dashboard_ultimos_pedidos rechaza un filtro inválido'
);
select throws_ok(
  $$ select * from public.dashboard_ultimos_pedidos('2026-1', 'todos', null, null, 5) $$,
  '22023',
  null,
  'dashboard_ultimos_pedidos rechaza un mes inválido'
);
select throws_ok(
  $$ select * from public.dashboard_ultimos_pedidos('2026-11', 'todos', '2026-11-20 13:00:00+00', null, 5) $$,
  '22023',
  null,
  'dashboard_ultimos_pedidos exige el identificador junto a la fecha del cursor'
);
select throws_ok(
  $$ select * from public.dashboard_ultimos_pedidos('2026-11', 'todos', null, '10000000-0000-4000-8000-000000000003'::uuid, 5) $$,
  '22023',
  null,
  'dashboard_ultimos_pedidos exige la fecha junto al identificador del cursor'
);

-- Gastos del mes: filtro por fecha_cargo y paginación keyset -------------------

select is(
  (select count(*)::integer from gst where clave = 'nov_all'),
  4,
  'Gastos del mes devuelve solo los gastos de noviembre'
);
select is(
  (
    select array_agg(id::text order by fecha_cargo desc, created_at desc, id desc)
    from gst where clave = 'nov_all'
  ),
  array[
    '20000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001'
  ],
  'Gastos del mes ordena por fecha de cargo descendente con desempate estable'
);
select ok(
  (select bool_and(not hay_mas) from gst where clave = 'nov_all'),
  'Gastos del mes no indica más registros si todos caben en la página'
);
select ok(
  (
    select bool_and(fecha_cargo between '2026-11-01' and '2026-11-30')
    from gst where clave = 'nov_all'
  ),
  'Todos los gastos devueltos pertenecen al rango calendario del mes'
);
select is(
  (
    select array_agg(id::text order by fecha_cargo desc, created_at desc, id desc)
    from gst where clave = 'nov_lim2_p1'
  ),
  array[
    '20000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003'
  ],
  'La primera página de gastos respeta el límite solicitado'
);
select ok(
  (select bool_and(hay_mas) from gst where clave = 'nov_lim2_p1'),
  'La primera página de gastos indica que hay más registros'
);
select is(
  (
    select array_agg(id::text order by fecha_cargo desc, created_at desc, id desc)
    from gst where clave = 'nov_lim2_p2'
  ),
  array[
    '20000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001'
  ],
  'La segunda página de gastos continúa con el cursor sin duplicados'
);
select ok(
  (select not hay_mas from gst where clave = 'nov_lim2_p2' limit 1),
  'La última página de gastos no indica más registros'
);


select is(
  (
    select cuenta_bancaria_id from gst
    where clave = 'nov_all' and id = '20000000-0000-4000-8000-000000000002'
  ),
  null,
  'Un gasto sin cuenta bancaria se devuelve con cuenta_bancaria_id NULL'
);
select is(
  (
    select count(distinct cuenta_bancaria_id)::integer
    from gst
    where clave = 'nov_all' and cuenta_bancaria_id is not null
  ),
  2,
  'Los gastos del mes conservan las distintas cuentas bancarias asociadas'
);
select is(
  (
    select array_agg(id::text order by fecha_cargo desc, created_at desc, id desc)
    from gst where clave = 'oct'
  ),
  array['20000000-0000-4000-8000-000000000005'],
  'Gastos de octubre devuelve solo el cargo de octubre'
);
select is(
  (
    select array_agg(id::text order by fecha_cargo desc, created_at desc, id desc)
    from gst where clave = 'dic'
  ),
  array['20000000-0000-4000-8000-000000000006'],
  'Gastos de diciembre devuelve solo el cargo de diciembre'
);
select throws_ok(
  $$ select * from public.dashboard_gastos_mes('2026-13', null, null, null, 5) $$,
  '22023',
  null,
  'dashboard_gastos_mes rechaza un mes inválido'
);
select throws_ok(
  $$ select * from public.dashboard_gastos_mes('2026-11', '2026-11-18', null, null, 5) $$,
  '22023',
  null,
  'dashboard_gastos_mes exige el cursor completo'
);

-- Usuario sin permisos --------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
reset role;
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
select throws_ok(
  $$ select * from public.dashboard_gastos_mes('2026-11', null, null, null, 5) $$,
  '42501',
  null,
  'User no puede ejecutar dashboard_gastos_mes'
);

reset role;

select * from finish();

rollback;

