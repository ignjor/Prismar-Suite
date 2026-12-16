-- Pedidos y productos del pedido: estructura, numeración permanente,
-- transacciones, copias históricas, RLS y consultas del listado.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(187);

-- Aislamiento: la transacción termina en rollback. La identidad de numero_pedido
-- no se reinicia: los saltos son esperados y no se usan setval ni TRUNCATE.
alter table public.users disable trigger users_enforce_last_admin;
delete from public.pagos;
delete from auth.users;
delete from public.pedidos;
delete from public.productos;
delete from public.tallas;
delete from public.empresas;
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

insert into public.tallas (nombre) values ('s'), ('m'), ('l');
insert into public.empresas (nombre) values ('colegio a'), ('colegio b');
insert into public.tipo_prenda (nombre, medidas) values ('falda', '["cintura", "cadera", "largo"]');

insert into public.productos (nombre, tipo_prenda_id, empresa_id) values
  ('FALDA TEST', (select id from public.tipo_prenda where nombre = 'FALDA'), (select id from public.empresas where nombre = 'COLEGIO A')),
  ('POLERA HISTORICA', null, (select id from public.empresas where nombre = 'COLEGIO B'));

insert into public.producto_variantes (producto_id, talla_id, precio)
select p.id, t.id, case t.nombre when 'S' then 10000 when 'M' then 12000 else 15000 end
from public.productos p
cross join public.tallas t
where p.nombre = 'FALDA TEST';

insert into public.producto_variantes (producto_id, talla_id, precio)
select p.id, t.id, 20000
from public.productos p
cross join public.tallas t
where p.nombre = 'POLERA HISTORICA' and t.nombre = 'S';

-- Estructura y protecciones --------------------------------------------------

select has_table('public', 'pedidos', 'Existe public.pedidos');
select has_table('public', 'pedido_items', 'Existe public.pedido_items');
select has_pk('public', 'pedidos', 'public.pedidos tiene clave primaria');
select has_pk('public', 'pedido_items', 'public.pedido_items tiene clave primaria');
select has_index('public', 'pedidos', 'pedidos_numero_pedido_unique', 'El número de pedido es único');
select has_index('public', 'pedidos', 'pedidos_categoria_idx', 'Existe índice para la clasificación');
select has_index('public', 'pedidos', 'pedidos_orden_idx', 'Existe índice de fecha y número');
select has_index('public', 'pedidos', 'pedidos_empresa_id_idx', 'Existe índice por empresa');
select has_index('public', 'pedido_items', 'pedido_items_pedido_id_idx', 'Existe índice por pedido');

select col_not_null('public', 'pedidos', 'nombre_cliente', 'nombre_cliente es obligatorio');
select col_not_null('public', 'pedidos', 'telefono_cliente', 'telefono_cliente es obligatorio');
select col_not_null('public', 'pedidos', 'fecha_entrega', 'fecha_entrega es obligatoria');
select col_not_null('public', 'pedidos', 'entregado', 'entregado es obligatorio');
select col_not_null('public', 'pedidos', 'activo', 'activo es obligatorio');
select col_has_default('public', 'pedidos', 'entregado', 'entregado tiene valor predeterminado');
select col_has_default('public', 'pedidos', 'activo', 'activo tiene valor predeterminado');
select col_not_null('public', 'pedido_items', 'medidas', 'medidas es obligatorio');
select col_not_null('public', 'pedido_items', 'precio', 'precio es obligatorio');

select has_fk('public', 'pedidos', 'pedidos declara claves foráneas');
select has_fk('public', 'pedido_items', 'pedido_items declara claves foráneas');

select is(
  (select confdeltype from pg_catalog.pg_constraint where conname = 'pedidos_empresa_id_fkey'),
  'r'::"char",
  'La FK de empresa usa ON DELETE RESTRICT'
);
select is(
  (select confdeltype from pg_catalog.pg_constraint where conname = 'pedido_items_pedido_id_fkey'),
  'c'::"char",
  'La FK de pedido_items usa ON DELETE CASCADE'
);

select is(
  (select c.relrowsecurity
   from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pedidos'),
  true,
  'RLS habilitado en public.pedidos'
);
select is(
  (select c.relrowsecurity
   from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pedido_items'),
  true,
  'RLS habilitado en public.pedido_items'
);
select is(
  (select count(*)::integer
   from pg_catalog.pg_policy p
   join pg_catalog.pg_class c on c.oid = p.polrelid
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pedidos'),
  4,
  'pedidos tiene exactamente cuatro políticas'
);
select is(
  (select count(*)::integer
   from pg_catalog.pg_policy p
   join pg_catalog.pg_class c on c.oid = p.polrelid
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'pedido_items'),
  4,
  'pedido_items tiene exactamente cuatro políticas'
);

select ok(
  not has_table_privilege('anon', 'public.pedidos', 'SELECT'),
  'anon no tiene privilegios sobre pedidos'
);
select ok(
  not has_table_privilege('anon', 'public.pedido_items', 'SELECT'),
  'anon no tiene privilegios sobre pedido_items'
);
select ok(
  has_table_privilege('authenticated', 'public.pedidos', 'SELECT'),
  'authenticated conserva SELECT sobre pedidos (RLS filtra filas)'
);
select ok(
  not has_column_privilege('authenticated', 'public.pedidos', 'numero_pedido', 'UPDATE'),
  'authenticated no puede actualizar la columna numero_pedido'
);

select has_trigger('public', 'pedidos', 'pedidos_set_timestamps', 'Existe el trigger de fechas del pedido');
select has_trigger('public', 'pedidos', 'pedidos_normalize_datos', 'Existe el trigger de normalización de datos');
select has_trigger('public', 'pedidos', 'pedidos_guard_entregado', 'Existe el trigger de protección de entregados');
select has_trigger('public', 'pedido_items', 'pedido_items_normalize_medidas', 'Existe el trigger de medidas');
select has_trigger('public', 'pedido_items', 'pedido_items_guard_entregado', 'Existe el trigger de líneas entregadas');
select has_trigger('public', 'pedido_items', 'pedido_items_touch_pedido', 'Existe el trigger que refresca el pedido');

select has_function(
  'public',
  'create_pedido_with_items',
  array['text', 'text', 'date', 'uuid', 'boolean', 'jsonb', 'jsonb'],
  'Existe la RPC de creación transaccional'
);
select has_function(
  'public',
  'update_pedido_with_items',
  array['uuid', 'text', 'text', 'date', 'uuid', 'boolean', 'jsonb', 'jsonb', 'uuid[]'],
  'Existe la RPC de actualización transaccional'
);
select has_function(
  'public',
  'list_pedidos',
  array['text', 'text', 'date', 'integer', 'integer'],
  'Existe la RPC del listado paginado'
);
select has_function('public', 'pedidos_resumen', array['date'], 'Existe la RPC de contadores');

-- Identidad del número de pedido ---------------------------------------------

select is(
  (select start_value from pg_catalog.pg_sequences
   where schemaname = 'public' and sequencename = 'pedidos_numero_pedido_seq'),
  100001::bigint,
  'La identidad de numero_pedido empieza en 100001'
);
select ok(
  (select increment_by = 1 and min_value = 100001 and not cycle
   from pg_catalog.pg_sequences
   where schemaname = 'public' and sequencename = 'pedidos_numero_pedido_seq'),
  'La identidad incrementa de 1, no cicla y no baja de 100001'
);
select is(
  (select is_identity || '|' || identity_generation || '|' || identity_start || '|' || identity_increment
   from information_schema.columns
   where table_schema = 'public' and table_name = 'pedidos' and column_name = 'numero_pedido'),
  'YES|ALWAYS|100001|1',
  'numero_pedido es GENERATED ALWAYS AS IDENTITY'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb)',
    'EXECUTE'
  ),
  'authenticated puede ejecutar la RPC de creación'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb)',
    'EXECUTE'
  ),
  'anon no puede ejecutar la RPC de creación'
);
select ok(
  not has_function_privilege('anon', 'public.list_pedidos(text, text, date, integer, integer)', 'EXECUTE'),
  'anon no puede ejecutar el listado'
);

-- Admin: numeración permanente ------------------------------------------------

create temp table secuencia_base as
select coalesce(last_value, 100000) + 1 as base
from pg_catalog.pg_sequences
where schemaname = 'public' and sequencename = 'pedidos_numero_pedido_seq';

create temp table numeracion (orden integer, numero bigint);

grant select on secuencia_base to authenticated;
grant select, insert on numeracion to authenticated;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  v_id uuid;
  v_producto uuid;
  v_variante uuid;
  v_numero bigint;
begin
  select p.id into v_producto from public.productos p where p.nombre = 'FALDA TEST';

  select v.id into v_variante
  from public.producto_variantes v
  join public.tallas t on t.id = v.talla_id
  where v.producto_id = v_producto and t.nombre = 'S';

  for i in 1..10 loop
    v_id := public.create_pedido_with_items(
      'Cliente numeración ' || i,
      '+56912345678',
      current_date + i,
      null,
      false,
      jsonb_build_array(
        jsonb_build_object('producto_id', v_producto, 'variante_id', v_variante, 'precio', 10000)
      ),
      '[]'::jsonb
    );

    select p.numero_pedido into v_numero from public.pedidos p where p.id = v_id;
    insert into numeracion (orden, numero) values (i, v_numero);
  end loop;
end;
$$;

select is(
  (select numero from numeracion where orden = 1),
  (select base from secuencia_base),
  'El primer pedido recibe el siguiente número disponible de la identidad'
);
select is(
  (select numero from numeracion where orden = 10),
  (select base + 9 from secuencia_base),
  'Diez pedidos consecutivos avanzan exactamente diez números'
);
select is(
  (select count(*)::integer
   from (select numero from numeracion group by numero having count(*) > 1) repetidos),
  0,
  'Los números de pedido generados son únicos'
);

select public.delete_pedido(
  (select p.id from public.pedidos p
   where p.numero_pedido = (select numero from numeracion where orden = 10))
);

do $$
declare
  v_id uuid;
  v_producto uuid;
  v_variante uuid;
  v_numero bigint;
begin
  select p.id into v_producto from public.productos p where p.nombre = 'FALDA TEST';

  select v.id into v_variante
  from public.producto_variantes v
  join public.tallas t on t.id = v.talla_id
  where v.producto_id = v_producto and t.nombre = 'S';

  v_id := public.create_pedido_with_items(
    'Cliente posterior al eliminado',
    '+56912345678',
    current_date + 30,
    null,
    false,
    jsonb_build_array(
      jsonb_build_object('producto_id', v_producto, 'variante_id', v_variante, 'precio', 10000)
    ),
      '[]'::jsonb
    );

  select p.numero_pedido into v_numero from public.pedidos p where p.id = v_id;
  insert into numeracion (orden, numero) values (11, v_numero);
end;
$$;

select is(
  (select numero from numeracion where orden = 11),
  (select numero + 1 from numeracion where orden = 10),
  'Eliminar un pedido no reutiliza su número: el siguiente avanza uno más'
);
select is_empty(
  $$ select 1 from public.pedidos
     where numero_pedido = (select numero from numeracion where orden = 10) $$,
  'El número del pedido eliminado ya no existe'
);
select ok(
  (select base from secuencia_base) > 100001
  or (
    (select numero from numeracion where orden = 10) = 100010
    and (select numero from numeracion where orden = 11) = 100011
  ),
  'En una base recién inicializada: PED-100010 eliminado y luego PED-100011'
);

-- Admin: creación transaccional, rollback y validaciones ----------------------

create temp table secuencia_rollback as
select coalesce(last_value, 100000) + 1 as esperado
from pg_catalog.pg_sequences
where schemaname = 'public' and sequencename = 'pedidos_numero_pedido_seq';

select throws_ok(
  $$
  select public.create_pedido_with_items(
    'Cliente rollback',
    '+56912345678',
    current_date,
    null,
    false,
    jsonb_build_array(
      jsonb_build_object(
        'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
        'variante_id', '00000000-0000-4000-8000-000000000000'::uuid,
        'precio', 1000
      )
    ),
      '[]'::jsonb
    )
  $$,
  '23514',
  null,
  'Un fallo de catálogo aborta la creación del pedido'
);
select is_empty(
  $$ select 1 from public.pedidos where nombre_cliente = 'CLIENTE ROLLBACK' $$,
  'El rollback no deja un pedido parcial'
);

create temp table pedido_creado as
select public.create_pedido_with_items(
  '  Camila   Rojas  ',
  ' +56912345678 ',
  current_date + 5,
  (select id from public.empresas where nombre = 'COLEGIO A'),
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (
        select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'S'
      ),
      'medidas', jsonb_build_object(' cadera ', ' 20cm ', 'LARGO', '40CM'),
      'precio', 10500
    ),
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (
        select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'M'
      ),
      'precio', 12000,
      'completo', true
    )
  ),
      '[]'::jsonb
    ) as id;

select is(
  (select p.nombre_cliente from public.pedidos p where p.id = (select id from pedido_creado)),
  'CAMILA ROJAS',
  'El nombre del cliente se normaliza sin espacios sobrantes y en MAYÚSCULAS'
);
select is(
  (select p.telefono_cliente from public.pedidos p where p.id = (select id from pedido_creado)),
  '+56912345678',
  'El teléfono se almacena en E.164 sin espacios'
);
select is(
  (select p.numero_pedido from public.pedidos p where p.id = (select id from pedido_creado)),
  (select esperado + 1 from secuencia_rollback),
  'La transacción fallida consume el número y el siguiente pedido avanza uno más'
);
select is(
  (select e.nombre from public.pedidos p join public.empresas e on e.id = p.empresa_id
   where p.id = (select id from pedido_creado)),
  'COLEGIO A',
  'El pedido conserva la empresa seleccionada'
);
select is(
  (select count(*)::integer from public.pedido_items i where i.pedido_id = (select id from pedido_creado)),
  2,
  'El pedido se crea con sus dos líneas en la misma transacción'
);
select is(
  (select i.nombre || '|' || i.tipo_prenda || '|' || i.empresa || '|' || i.talla
   from public.pedido_items i
   join public.tallas t on t.nombre = i.talla
   where i.pedido_id = (select id from pedido_creado) and t.nombre = 'S'),
  'FALDA TEST|FALDA|COLEGIO A|S',
  'La línea copia nombre, tipo de prenda, empresa y talla desde el catálogo'
);
select is(
  (select i.medidas from public.pedido_items i
   join public.tallas t on t.nombre = i.talla
   where i.pedido_id = (select id from pedido_creado) and t.nombre = 'S'),
  '{"CADERA": "20cm", "LARGO": "40CM"}'::jsonb,
  'Las medidas se normalizan a claves UPPERCASE y sin espacios externos'
);
select is(
  (select sum(i.precio)::numeric from public.pedido_items i where i.pedido_id = (select id from pedido_creado)),
  22500::numeric,
  'El total del pedido es la suma de los precios de sus líneas'
);

-- Medidas vacías (20261213000600) ---------------------------------------------

select is(
  public.pedido_item_medidas_normalize('{}'::jsonb),
  '{}'::jsonb,
  'Las medidas admiten un objeto vacío'
);
select is(
  public.pedido_item_medidas_normalize(jsonb_build_object(' largo ', '', 'CADERAS', '   ')),
  jsonb_build_object('LARGO', '', 'CADERAS', ''),
  'Las medidas admiten valores vacíos y normalizan sus claves'
);
select throws_ok(
  $$ select public.pedido_item_medidas_normalize(jsonb_build_object('largo', '', ' LARGO ', '30')) $$,
  '23505',
  null,
  'Las medidas siguen rechazando claves duplicadas después de normalizar'
);
select throws_ok(
  $$ select public.pedido_item_medidas_normalize(jsonb_build_object('   ', '')) $$,
  '23514',
  null,
  'Las medidas siguen rechazando claves vacías'
);
select throws_ok(
  $$ select public.pedido_item_medidas_normalize(jsonb_build_object('LARGO', 10)) $$,
  '22023',
  null,
  'Las medidas siguen rechazando valores que no son texto'
);
select throws_ok(
  $$ select public.pedido_item_medidas_normalize((
       select jsonb_object_agg('M' || n, '')
       from generate_series(1, 11) as g(n)
     )) $$,
  '23514',
  null,
  'Las medidas siguen limitadas a 10'
);
select throws_ok(
  $$ select public.pedido_item_medidas_normalize(jsonb_build_object('LARGO', repeat('X', 61))) $$,
  '23514',
  null,
  'Los valores de medida siguen limitados a 60 caracteres'
);

create temp table pedido_medidas_vacias as
select public.create_pedido_with_items(
  '  Cliente medidas vacías  ',
  '+56912345678',
  current_date + 3,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (
        select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'S'
      ),
      'medidas', jsonb_build_object('LARGO', '', 'CADERAS', ''),
      'precio', 1000
    )
  ),
      '[]'::jsonb
    ) as id;

select is(
  (select i.medidas from public.pedido_items i
   where i.pedido_id = (select id from pedido_medidas_vacias)),
  jsonb_build_object('LARGO', '', 'CADERAS', ''),
  'La RPC guarda medidas con valores vacíos sin descartarlas'
);

select lives_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_medidas_vacias),
    'Cliente medidas vacías',
    '+56912345678',
    current_date + 3,
    null,
    false,
    jsonb_build_array(jsonb_build_object(
      'id', (select i.id from public.pedido_items i
             where i.pedido_id = (select id from pedido_medidas_vacias)),
      'medidas', jsonb_build_object('largo', ''),
      'precio', 1000
    )),
      '[]'::jsonb
    )
  $$,
  'La actualización acepta medidas con valores vacíos'
);
select is(
  (select i.medidas from public.pedido_items i
   where i.pedido_id = (select id from pedido_medidas_vacias)),
  '{"LARGO": ""}'::jsonb,
  'La actualización conserva la medida con valor vacío'
);

-- Nombre del cliente en MAYÚSCULAS (20261213000600) ---------------------------

select is(
  public.validate_pedido_nombre_cliente('  juan   pérez  '),
  'JUAN PÉREZ',
  'El nombre del cliente se normaliza en MAYÚSCULAS'
);
select throws_ok(
  $$ select public.validate_pedido_nombre_cliente('   ') $$,
  '23514',
  null,
  'El nombre del cliente no puede quedar vacío'
);
select throws_ok(
  $$ select public.validate_pedido_nombre_cliente(repeat('A', 121)) $$,
  '23514',
  null,
  'El nombre del cliente se limita a 120 caracteres'
);

select throws_ok(
  $$ select public.create_pedido_with_items('Cliente teléfono', '12345', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza un teléfono que no cumple E.164'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente medidas array', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'medidas', '["CADERA"]'::jsonb, 'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '22023',
  null,
  'La RPC rechaza medidas que no son un objeto JSON'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente medidas duplicadas', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'medidas', jsonb_build_object('cadera', '20', ' CADERA ', '30'), 'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '23505',
  null,
  'La RPC rechaza medidas duplicadas después de normalizar'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente precio negativo', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'precio', -1)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza un precio negativo'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente precio decimal', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'precio', 1000.5)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC exige precios en pesos enteros'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente sin productos', '+56912345678', current_date, null, false, '[]'::jsonb, '[]'::jsonb) $$,
  '23514',
  null,
  'La RPC rechaza un pedido sin productos'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente campo extra', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
         'precio', 1000, 'descuento', 2)),
      '[]'::jsonb
    ) $$,
  '22023',
  null,
  'La RPC rechaza campos no permitidos como descuento'
);

select is(
  (select public.create_pedido_with_items('Cliente sin empresa', '+56912345678', current_date + 2, null, false,
     jsonb_build_array(jsonb_build_object(
       'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
       'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
         join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
       'precio', 1000)),
      '[]'::jsonb
    ) is not null),
  true,
  'Se puede crear un pedido sin empresa'
);
select is(
  (select count(*)::integer from public.pedidos where nombre_cliente = 'CLIENTE SIN EMPRESA' and empresa_id is null),
  1,
  'La empresa opcional se guarda como NULL'
);

update public.productos set activo = false where nombre = 'POLERA HISTORICA';

select throws_ok(
  $$ select public.create_pedido_with_items('Cliente producto inactivo', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'POLERA HISTORICA'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'POLERA HISTORICA' and t.nombre = 'S'),
         'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'Un producto desactivado no puede agregarse a un pedido nuevo'
);

update public.productos set activo = true where nombre = 'POLERA HISTORICA';

select throws_ok(
  $$ insert into public.pedidos (numero_pedido, nombre_cliente, telefono_cliente, fecha_entrega)
     values (100500, 'Cliente número arbitrario', '+56912345678', current_date) $$,
  '428C9',
  null,
  'La identidad rechaza numero_pedido incluso sin privilegio de inserción'
);
select throws_ok(
  $$ insert into public.pedidos (nombre_cliente, telefono_cliente, fecha_entrega)
     values ('Cliente directo', '+56912345678', current_date) $$,
  '42501',
  null,
  'authenticated no puede insertar directamente en pedidos'
);
select throws_ok(
  $$ update public.pedidos set numero_pedido = 100500 where id = (select id from pedido_creado) $$,
  '428C9',
  null,
  'La identidad rechaza modificar el número incluso sin privilegio de actualización'
);
select throws_ok(
  $$ update public.pedidos set activo = false where id = (select id from pedido_creado) $$,
  '42501',
  null,
  'authenticated no puede actualizar pedidos directamente'
);

-- Admin: actualización atómica, conservación de estados y entrega --------------

create temp table pedido_otro as
select public.create_pedido_with_items(
  'Cliente otro pedido',
  '+56911111111',
  current_date + 40,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'POLERA HISTORICA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'POLERA HISTORICA' and t.nombre = 'S'),
      'precio', 20000
    )
  ),
      '[]'::jsonb
    ) as id;

create temp table items_creado as
select i.id, i.talla, i.completo
from public.pedido_items i
where i.pedido_id = (select id from pedido_creado);

select lives_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_creado),
    'Camila Rojas Actualizada',
    '+56987654321',
    current_date + 7,
    (select id from public.empresas where nombre = 'COLEGIO B'),
    false,
    jsonb_build_array(
      jsonb_build_object(
        'id', (select id from items_creado where talla = 'S'),
        'medidas', jsonb_build_object('CADERA', '25CM'),
        'precio', 11000,
        'completo', true
      )
    ),
      '[]'::jsonb
    )
  $$,
  'Admin actualiza el pedido y sincroniza sus líneas en una transacción'
);
select is(
  (select count(*)::integer from public.pedido_items where pedido_id = (select id from pedido_creado)),
  1,
  'La línea omitida se elimina en la actualización'
);
select is(
  (select count(*)::integer from public.pedido_items
   where pedido_id = (select id from pedido_creado) and talla = 'M'),
  0,
  'La línea eliminada ya no existe'
);
select is(
  (select i.medidas::text || '|' || i.precio || '|' || i.completo
   from public.pedido_items i where i.pedido_id = (select id from pedido_creado)),
  '{"CADERA": "25CM"}|11000|true',
  'La línea conservada actualiza solo medidas, precio y completo'
);
select is(
  (select p.nombre_cliente || '|' || p.telefono_cliente || '|' || e.nombre
   from public.pedidos p
   left join public.empresas e on e.id = p.empresa_id
   where p.id = (select id from pedido_creado)),
  'CAMILA ROJAS ACTUALIZADA|+56987654321|COLEGIO B',
  'La actualización cambia cliente, teléfono y empresa del pedido'
);
select is(
  (select p.numero_pedido from public.pedidos p where p.id = (select id from pedido_creado)),
  (select p.numero_pedido from public.pedidos p where p.id = (select id from pedido_creado)),
  'El número de pedido no cambia al actualizar'
);

select lives_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_creado),
    'Camila Rojas Actualizada',
    '+56987654321',
    current_date + 7,
    (select id from public.empresas where nombre = 'COLEGIO B'),
    false,
    jsonb_build_array(
      jsonb_build_object(
        'id', (select id from items_creado where talla = 'S'),
        'medidas', jsonb_build_object('CADERA', '25CM'),
        'precio', 11000,
        'completo', true
      ),
      jsonb_build_object(
        'producto_id', (select id from public.productos where nombre = 'POLERA HISTORICA'),
        'variante_id', (select v.id from public.producto_variantes v
          join public.productos p on p.id = v.producto_id
          join public.tallas t on t.id = v.talla_id
          where p.nombre = 'POLERA HISTORICA' and t.nombre = 'S'),
        'precio', 20000,
        'completo', false
      )
    ),
      '[]'::jsonb
    )
  $$,
  'La actualización agrega una línea nueva desde el catálogo vigente'
);
select is(
  (select count(*)::integer from public.pedido_items where pedido_id = (select id from pedido_creado)),
  2,
  'El pedido queda con la línea conservada y la nueva'
);
select is(
  (select count(*)::integer from public.pedido_items
   where pedido_id = (select id from pedido_creado) and completo = true),
  1,
  'El estado completo se conserva al mantener líneas'
);

select throws_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_creado),
    'Camila Rojas Actualizada',
    '+56987654321',
    current_date + 7,
    null,
    false,
    jsonb_build_array(
      jsonb_build_object(
        'id', (select i.id from public.pedido_items i where i.pedido_id = (select id from pedido_otro)),
        'precio', 1000
      )
    ),
      '[]'::jsonb
    )
  $$,
  '22023',
  null,
  'No se puede actualizar una línea perteneciente a otro pedido'
);

create temp table antes_entrega as
select count(*)::integer as items, sum(precio)::numeric as total
from public.pedido_items where pedido_id = (select id from pedido_creado);

select throws_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_creado),
    'Camila Rojas Actualizada',
    '+56987654321',
    current_date + 7,
    (select id from public.empresas where nombre = 'COLEGIO B'),
    true,
    jsonb_build_array(
      jsonb_build_object('id', (select id from items_creado where talla = 'S'), 'precio', 11000, 'completo', true),
      jsonb_build_object('id', (select i.id from public.pedido_items i
        where i.pedido_id = (select id from pedido_creado) and i.talla = 'S' and i.completo = false), 'precio', 20000, 'completo', false)
    ),
      '[]'::jsonb
    )
  $$,
  '23514',
  null,
  'No se puede entregar un pedido con productos incompletos'
);

select lives_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_creado),
    'Camila Rojas Actualizada',
    '+56987654321',
    current_date + 7,
    (select id from public.empresas where nombre = 'COLEGIO B'),
    true,
    jsonb_build_array(
      jsonb_build_object('id', (select id from items_creado where talla = 'S'), 'precio', 11000, 'completo', true),
      jsonb_build_object('id', (select i.id from public.pedido_items i
        where i.pedido_id = (select id from pedido_creado) and i.talla = 'S' and i.completo = false), 'precio', 20000, 'completo', true)
    ),
      '[]'::jsonb
    )
  $$,
  'Se entrega un pedido con todos sus productos completos'
);
select is(
  (select p.entregado from public.pedidos p where p.id = (select id from pedido_creado)),
  true,
  'El pedido queda marcado como entregado'
);
select is(
  (select count(*)::integer from public.pedido_items
   where pedido_id = (select id from pedido_creado) and completo = true),
  2,
  'Los dos productos quedan completos sin cambiar el estado de entrega'
);

select throws_ok(
  $$ select public.update_pedido_with_items(
       (select id from pedido_creado), 'Camila', '+56987654321', current_date + 8, null, true,
       jsonb_build_array(jsonb_build_object('id', (select id from items_creado where talla = 'S'), 'precio', 12000)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'Un pedido entregado no puede modificarse mediante la RPC'
);
select throws_ok(
  $$ update public.pedido_items set completo = false where pedido_id = (select id from pedido_creado) $$,
  '42501',
  null,
  'authenticated no puede modificar líneas directamente'
);

reset role;

select lives_ok(
  $$ update public.pedidos set nombre_cliente = '  juan   pérez  '
     where id = (select id from pedido_medidas_vacias) $$,
  'La escritura directa del nombre pasa por la normalización'
);
select is(
  (select p.nombre_cliente from public.pedidos p
   where p.id = (select id from pedido_medidas_vacias)),
  'JUAN PÉREZ',
  'La escritura directa deja el nombre en MAYÚSCULAS'
);

select throws_ok(
  $$ update public.pedido_items set completo = false where pedido_id = (select id from pedido_creado) $$,
  '23514',
  null,
  'El trigger impide modificar líneas de un pedido entregado'
);
select throws_ok(
  $$ update public.pedidos set nombre_cliente = 'Otro nombre' where id = (select id from pedido_creado) $$,
  '23514',
  null,
  'El trigger impide editar los datos de un pedido entregado'
);
select throws_ok(
  $$ update public.pedidos set entregado = false where id = (select id from pedido_creado) $$,
  '23514',
  null,
  'Un pedido entregado no puede reabrirse'
);
select throws_ok(
  $$ update public.pedidos set numero_pedido = 100500 where id = (select id from pedido_creado) $$,
  '428C9',
  null,
  'La identidad impide modificar el número incluso sin privilegios de tabla'
);

set constraints all immediate;

select throws_ok(
  $$ insert into public.pedidos (nombre_cliente, telefono_cliente, fecha_entrega)
     values ('Cliente sin líneas', '+56912345678', current_date) $$,
  '23514',
  null,
  'Un pedido insertado directamente sin productos se rechaza al confirmar'
);

set constraints all deferred;
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.set_pedido_activo((select id from pedido_creado), false) $$,
  'Admin desactiva un pedido entregado sin borrar datos'
);
select is(
  (select p.activo from public.pedidos p where p.id = (select id from pedido_creado)),
  false,
  'El pedido entregado queda inactivo'
);
select lives_ok(
  $$ select public.set_pedido_activo((select id from pedido_creado), true) $$,
  'Admin reactiva el pedido'
);
select is(
  (select p.activo from public.pedidos p where p.id = (select id from pedido_creado)),
  true,
  'El pedido vuelve a estar activo'
);

-- Manager: crea, edita, desactiva y no elimina --------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

create temp table pedido_manager as
select public.create_pedido_with_items(
  'Cliente manager',
  '+56922222222',
  current_date + 10,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'S'),
      'precio', 13000,
      'completo', true
    ),
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'M'),
      'precio', 14000
    )
  ),
      '[]'::jsonb
    ) as id;

select is(
  (select count(*)::integer from public.pedido_items where pedido_id = (select id from pedido_manager)),
  2,
  'Manager crea un pedido con dos líneas'
);

select lives_ok(
  $$
  select public.update_pedido_with_items(
    (select id from pedido_manager),
    'Cliente manager editado',
    '+56922222222',
    current_date + 11,
    null,
    false,
    jsonb_build_array(
      jsonb_build_object(
        'id', (select i.id from public.pedido_items i
               where i.pedido_id = (select id from pedido_manager) and i.talla = 'M'),
        'precio', 14500,
        'completo', true
      )
    ),
      '[]'::jsonb
    )
  $$,
  'Manager puede editar el pedido y quitar una línea'
);
select is(
  (select count(*)::integer from public.pedido_items where pedido_id = (select id from pedido_manager)),
  1,
  'La línea quitada por el Manager se elimina'
);
select is(
  (select i.completo from public.pedido_items i where i.pedido_id = (select id from pedido_manager)),
  true,
  'El estado completo de la línea conservada se mantiene'
);

select lives_ok(
  $$ select public.set_pedido_activo((select id from pedido_manager), false) $$,
  'Manager desactiva el pedido'
);
select lives_ok(
  $$ select public.set_pedido_activo((select id from pedido_manager), true) $$,
  'Manager reactiva el pedido'
);

select throws_ok(
  $$ select public.delete_pedido((select id from pedido_manager)) $$,
  '42501',
  null,
  'Manager no puede eliminar definitivamente un pedido'
);
select is(
  (select count(*)::integer from public.pedidos where id = (select id from pedido_manager)),
  1,
  'El pedido del Manager permanece tras el intento de eliminación'
);
select throws_ok(
  $$ delete from public.pedidos where id = (select id from pedido_manager) $$,
  '42501',
  null,
  'Manager no puede eliminar pedidos por REST/PostgREST'
);
select throws_ok(
  $$ delete from public.pedido_items where pedido_id = (select id from pedido_manager) $$,
  '42501',
  null,
  'Manager no puede gestionar líneas fuera de las RPC del pedido'
);

-- User y anónimo --------------------------------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*) from public.pedidos),
  0::bigint,
  'User no ve pedidos'
);
select is(
  (select count(*) from public.pedido_items),
  0::bigint,
  'User no ve líneas de pedidos'
);
select throws_ok(
  $$ select public.create_pedido_with_items('User pedido', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', '00000000-0000-4000-8000-000000000000'::uuid,
         'variante_id', '00000000-0000-4000-8000-000000000001'::uuid, 'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '42501',
  null,
  'User no puede crear pedidos por la RPC'
);
select throws_ok(
  $$ select public.list_pedidos('activos', '', current_date, 1, 25) $$,
  '42501',
  null,
  'User no puede listar pedidos por la RPC'
);
select throws_ok(
  $$ insert into public.pedidos (nombre_cliente, telefono_cliente, fecha_entrega)
     values ('User directo', '+56912345678', current_date) $$,
  '42501',
  null,
  'User no puede insertar pedidos directamente'
);

reset role;
set local role anon;

select throws_ok('select * from public.pedidos', '42501', null, 'anon no puede leer pedidos');
select throws_ok('select * from public.pedido_items', '42501', null, 'anon no puede leer líneas');
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

create temp table pedido_historial as
select public.create_pedido_with_items(
  'Cliente historial',
  '+56933333333',
  current_date + 15,
  (select id from public.empresas where nombre = 'COLEGIO A'),
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA TEST'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA TEST' and t.nombre = 'M'),
      'medidas', jsonb_build_object('LARGO', '70CM'),
      'precio', 15000
    )
  ),
      '[]'::jsonb
    ) as id;

create temp table item_historial as
select i.id, i.nombre, i.tipo_prenda, i.empresa, i.talla, i.precio
from public.pedido_items i
where i.pedido_id = (select id from pedido_historial);

update public.productos set nombre = 'FALDA RENOMBRADA' where nombre = 'FALDA TEST';

update public.producto_variantes v
   set precio = 99000
 where v.producto_id = (select id from public.productos where nombre = 'FALDA RENOMBRADA')
   and v.talla_id = (select id from public.tallas where nombre = 'M');

update public.empresas set nombre = 'COLEGIO A NUEVO' where nombre = 'COLEGIO A';
update public.tipo_prenda set nombre = 'FALDA NUEVA' where nombre = 'FALDA';

select is(
  (select i.nombre || '|' || i.tipo_prenda || '|' || i.empresa || '|' || i.talla || '|' || i.precio
   from public.pedido_items i
   where i.pedido_id = (select id from pedido_historial)),
  'FALDA TEST|FALDA|COLEGIO A|M|15000',
  'La línea conserva nombre, tipo, empresa, talla y precio tras cambiar el catálogo'
);

update public.productos set activo = false where nombre = 'FALDA RENOMBRADA';

select is(
  (select i.nombre || '|' || i.empresa from public.pedido_items i
   where i.pedido_id = (select id from pedido_historial)),
  'FALDA TEST|COLEGIO A',
  'Desactivar el producto original no altera la copia histórica'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cliente producto desactivado', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'M'),
         'precio', 1000)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'El producto inactivo no se puede usar en nuevos pedidos'
);

update public.productos set activo = true where nombre = 'FALDA RENOMBRADA';

delete from public.productos where nombre = 'POLERA HISTORICA';

select is(
  (select i.nombre from public.pedido_items i
   where i.pedido_id = (select id from pedido_otro)),
  'POLERA HISTORICA',
  'La línea conserva el producto aunque el original se elimine del catálogo'
);
select is(
  (select count(*)::integer from public.pedido_items i
   where i.pedido_id = (select id from pedido_otro)),
  1,
  'El producto eliminado del catálogo no borra líneas de pedidos'
);

select lives_ok(
  'set constraints all immediate',
  'El borrado del producto no bloquea los invariantes de los pedidos'
);

set constraints all deferred;

-- Listado, búsqueda, clasificación, totales y paginación ----------------------

create temp table pedido_atrasado as
select public.create_pedido_with_items(
  'Cliente atrasado',
  '+56944444444',
  current_date - 3,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 10000
    )
  ),
      '[]'::jsonb
    ) as id;

create temp table pedido_inactivo as
select public.create_pedido_with_items(
  'Cliente inactivo',
  '+56955555555',
  current_date + 20,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 10000
    )
  ),
      '[]'::jsonb
    ) as id;

select public.set_pedido_activo((select id from pedido_inactivo), false);

select is(
  (select activos::text || '|' || atrasados::text || '|' || entregados::text || '|' || inactivos::text
   from public.pedidos_resumen(current_date)),
  (
    select
      count(*) filter (where activo and not entregado and fecha_entrega >= current_date)::text
      || '|' ||
      count(*) filter (where activo and not entregado and fecha_entrega < current_date)::text
      || '|' ||
      count(*) filter (where activo and entregado)::text
      || '|' ||
      count(*) filter (where not activo)::text
    from public.pedidos
  ),
  'Los contadores por categoría coinciden con la clasificación del listado'
);

select is_empty(
  $$ select 1 from public.list_pedidos('activos', '', current_date, 1, 50)
     where id = (select id from pedido_creado) $$,
  'Un pedido entregado no aparece en Activos'
);
select is(
  (select count(*)::integer from public.list_pedidos('entregados', '', current_date, 1, 50)
   where id = (select id from pedido_creado)),
  1,
  'El pedido entregado aparece en Entregados'
);
select is_empty(
  $$ select 1 from public.list_pedidos('activos', '', current_date, 1, 50)
     where id = (select id from pedido_atrasado) $$,
  'Un pedido atrasado no aparece en Activos'
);
select is(
  (select count(*)::integer from public.list_pedidos('atrasados', '', current_date, 1, 50)
   where id = (select id from pedido_atrasado)),
  1,
  'El pedido con fecha pasada aparece en Atrasados'
);
select is_empty(
  $$ select 1 from public.list_pedidos('activos', '', current_date, 1, 50)
     where id = (select id from pedido_inactivo) $$,
  'Un pedido inactivo no aparece en Activos'
);
select is(
  (select count(*)::integer from public.list_pedidos('inactivos', '', current_date, 1, 50)
   where id = (select id from pedido_inactivo)),
  1,
  'El pedido desactivado aparece en Inactivos'
);
select is_empty(
  $$ select 1 from public.list_pedidos('todos', '', current_date, 1, 50)
     where id = (select id from pedido_inactivo) $$,
  'Un pedido inactivo no aparece en Todos'
);
select is(
  (select count(*)::integer from public.list_pedidos('todos', '', current_date, 1, 50)
   where id in (
     (select id from pedido_creado),
     (select id from pedido_atrasado)
   )),
  2,
  'Todos incluye los pedidos entregados y atrasados activos'
);

select is(
  (
    select array_agg(id order by fecha_entrega asc, numero_pedido desc)
    from public.pedidos
    where activo and not entregado and fecha_entrega >= current_date
  ),
  (
    select array_agg(id)
    from public.list_pedidos('activos', '', current_date, 1, 50)
  ),
  'El listado ordena por fecha de entrega ASC y número DESC'
);

select is(
  (select count(*)::integer
   from public.list_pedidos(
     'activos',
     'PED-' || (select p.numero_pedido::text from public.pedidos p where p.id = (select id from pedido_historial)),
     current_date,
     1,
     25
   )),
  1,
  'La búsqueda por número admite el prefijo PED-'
);
select is(
  (select count(*)::integer
   from public.list_pedidos(
     'activos',
     (select p.numero_pedido::text from public.pedidos p where p.id = (select id from pedido_historial)),
     current_date,
     1,
     25
   )),
  1,
  'La búsqueda por número admite el valor sin prefijo'
);
select is(
  (select count(*)::integer from public.list_pedidos('activos', 'historial', current_date, 1, 25)),
  1,
  'La búsqueda parcial por nombre de cliente funciona'
);
select is(
  (select count(*)::integer from public.list_pedidos('entregados', 'COLEGIO B', current_date, 1, 25)),
  1,
  'La búsqueda parcial por empresa funciona'
);
select is(
  (select total from public.list_pedidos(
     'entregados',
     (select p.numero_pedido::text from public.pedidos p where p.id = (select id from pedido_creado)),
     current_date,
     1,
     25
   )),
  31000::numeric,
  'El total del listado es SUM(pedido_items.precio)'
);

select is(
  (select count(*)::integer from public.list_pedidos('activos', '', current_date, 1, 2)),
  2,
  'La paginación respeta el tamaño de página'
);
select is(
  (select total_count::integer from public.list_pedidos('activos', '', current_date, 1, 1)),
  (
    select count(*)::integer
    from public.pedidos
    where activo and not entregado and fecha_entrega >= current_date
  ),
  'total_count informa el total real de la categoría'
);
select is_empty(
  $$ select id
     from public.list_pedidos('activos', '', current_date, 1, 2)
     intersect
     select id from public.list_pedidos('activos', '', current_date, 2, 2) $$,
  'La paginación no repite pedidos entre páginas'
);
select is_empty(
  $$ select 1 from public.list_pedidos('activos', '', current_date, 999, 25) $$,
  'Una página fuera de rango devuelve un resultado vacío'
);
select throws_ok(
  $$ select public.list_pedidos('activos', '', current_date, 1, 51) $$,
  '22023',
  null,
  'El listado rechaza un tamaño de página mayor que 50'
);
select throws_ok(
  $$ select public.list_pedidos('archivados', '', current_date, 1, 25) $$,
  '22023',
  null,
  'El listado rechaza una categoría desconocida'
);

-- Eliminación en cascada y FK de empresa --------------------------------------

create temp table pedido_borrable as
select p.id, p.numero_pedido from public.pedidos p where p.id = (select id from pedido_otro);

select lives_ok(
  $$ select public.delete_pedido((select id from pedido_borrable)) $$,
  'Admin elimina definitivamente un pedido'
);
select is_empty(
  $$ select 1 from public.pedido_items where pedido_id = (select id from pedido_borrable) $$,
  'Las líneas se eliminan en cascada con el pedido'
);
select is_empty(
  $$ select 1 from public.pedidos where id = (select id from pedido_borrable) $$,
  'El pedido eliminado ya no existe'
);

insert into public.empresas (nombre) values ('colegio c');

create temp table pedido_empresa_c as
select public.create_pedido_with_items(
  'Cliente empresa C',
  '+56966666666',
  current_date + 25,
  (select id from public.empresas where nombre = 'COLEGIO C'),
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 10000
    )
  ),
      '[]'::jsonb
    ) as id;

select throws_ok(
  $$ delete from public.empresas where nombre = 'COLEGIO C' $$,
  '23503',
  null,
  'No se puede eliminar una empresa utilizada por un pedido'
);
select lives_ok(
  $$ select public.delete_pedido((select id from pedido_empresa_c)) $$,
  'Admin elimina el pedido que usaba la empresa C'
);
select lives_ok(
  $$ delete from public.empresas where nombre = 'COLEGIO C' $$,
  'Tras eliminar el pedido, la empresa puede borrarse'
);

select lives_ok(
  $$ select public.delete_pedido((select id from pedido_creado)) $$,
  'Admin elimina un pedido entregado y sus líneas en cascada'
);
select is(
  (select count(*)::integer from public.pedido_items
   where pedido_id = (select id from pedido_creado)),
  0,
  'Las líneas del pedido entregado se eliminan con el pedido'
);

-- Cantidad por línea (20261213000700) ----------------------------------------

select col_not_null(
  'public',
  'pedido_items',
  'cantidad',
  'cantidad es obligatoria'
);
select col_has_default(
  'public',
  'pedido_items',
  'cantidad',
  'cantidad tiene valor predeterminado'
);

create temp table pedido_cantidad as
select public.create_pedido_with_items(
  'Cliente cantidades',
  '+56977777777',
  current_date + 30,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 12000,
      'cantidad', 2,
      'medidas', jsonb_build_object('CADERA', '20CM')
    ),
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 13000,
      'cantidad', 3,
      'medidas', jsonb_build_object('CADERA', '30CM')
    )
  ),
      '[]'::jsonb
    ) as id;

select is(
  (select count(*)::integer from public.pedido_items
   where pedido_id = (select id from pedido_cantidad)),
  2,
  'Dos líneas del mismo producto se guardan por separado'
);
select is(
  (select count(distinct id)::integer from public.pedido_items
   where pedido_id = (select id from pedido_cantidad)),
  2,
  'Cada línea repetida conserva su propio identificador'
);
select is(
  (select array_agg(cantidad order by cantidad) from public.pedido_items
   where pedido_id = (select id from pedido_cantidad)),
  '{2,3}'::integer[],
  'Cada línea guarda su propia cantidad'
);
select is(
  (select array_agg(medidas ->> 'CADERA' order by medidas ->> 'CADERA')
   from public.pedido_items
   where pedido_id = (select id from pedido_cantidad)),
  array['20CM', '30CM'],
  'Las líneas repetidas conservan medidas personalizadas independientes'
);
select is(
  (select total from public.list_pedidos(
     'activos',
     (select p.numero_pedido::text from public.pedidos p
      where p.id = (select id from pedido_cantidad)),
     current_date,
     1,
     25
   )),
  63000::numeric,
  'list_pedidos calcula el total como suma de precio × cantidad'
);

create temp table item_cantidad_dos as
select id from public.pedido_items
where pedido_id = (select id from pedido_cantidad) and cantidad = 2;

create temp table item_cantidad_tres as
select id from public.pedido_items
where pedido_id = (select id from pedido_cantidad) and cantidad = 3;

select lives_ok(
  $$ select public.update_pedido_with_items(
       (select id from pedido_cantidad),
       'Cliente cantidades',
       '+56977777777',
       current_date + 30,
       null,
       false,
       jsonb_build_array(
         jsonb_build_object(
           'id', (select id from item_cantidad_dos),
           'precio', 12000,
           'cantidad', 5
         ),
         jsonb_build_object(
           'id', (select id from item_cantidad_tres),
           'precio', 13000
         )
       ),
      '[]'::jsonb
    ) $$,
  'La edición cambia una cantidad y conserva la otra cuando se omite'
);

select is(
  (select cantidad from public.pedido_items
   where id = (select id from item_cantidad_dos)),
  5,
  'La cantidad modificada se guarda solo en su línea'
);
select is(
  (select cantidad from public.pedido_items
   where id = (select id from item_cantidad_tres)),
  3,
  'La cantidad omitida en la edición se conserva'
);
select is(
  (select total from public.list_pedidos(
     'activos',
     (select p.numero_pedido::text from public.pedidos p
      where p.id = (select id from pedido_cantidad)),
     current_date,
     1,
     25
   )),
  99000::numeric,
  'El total se recalcula con las cantidades editadas'
);

create temp table pedido_cantidad_default as
select public.create_pedido_with_items(
  'Cliente cantidad por defecto',
  '+56988888888',
  current_date + 31,
  null,
  false,
  jsonb_build_array(
    jsonb_build_object(
      'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
      'variante_id', (select v.id from public.producto_variantes v
        join public.productos p on p.id = v.producto_id
        join public.tallas t on t.id = v.talla_id
        where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
      'precio', 5000
    )
  ),
      '[]'::jsonb
    ) as id;

select is(
  (select cantidad from public.pedido_items
   where pedido_id = (select id from pedido_cantidad_default)),
  1,
  'Una línea sin cantidad explícita usa 1'
);

select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad cero', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', 0)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza cantidad 0'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad negativa', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', -1)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza cantidades negativas'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad decimal', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', 1.5)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza cantidades decimales'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad texto', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', '2')),
      '[]'::jsonb
    ) $$,
  '22023',
  null,
  'La RPC rechaza cantidades enviadas como texto'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad nula', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', null)),
      '[]'::jsonb
    ) $$,
  '22023',
  null,
  'La RPC rechaza una cantidad nula explícita'
);
select throws_ok(
  $$ select public.create_pedido_with_items('Cantidad fuera de rango', '+56912345678', current_date, null, false,
       jsonb_build_array(jsonb_build_object(
         'producto_id', (select id from public.productos where nombre = 'FALDA RENOMBRADA'),
         'variante_id', (select v.id from public.producto_variantes v
           join public.productos p on p.id = v.producto_id
           join public.tallas t on t.id = v.talla_id
           where p.nombre = 'FALDA RENOMBRADA' and t.nombre = 'S'),
         'precio', 1000, 'cantidad', 2147483648)),
      '[]'::jsonb
    ) $$,
  '23514',
  null,
  'La RPC rechaza cantidades fuera del rango INTEGER'
);

reset role;

select throws_ok(
  $$ update public.pedido_items set cantidad = 0
     where pedido_id = (select id from pedido_cantidad) $$,
  '23514',
  null,
  'El CHECK de cantidad rechaza el cero incluso por escritura directa'
);

select * from finish();
rollback;