-- Productos y variantes: estructura, normalización, invariantes transaccionales,
-- RPC, RLS por rol, borrado en cascada y protecciones de los catálogos.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(78);

-- Aislamiento: los datos del stack local no alteran las aserciones. La
-- transacción termina en rollback y los restaura.
alter table public.users disable trigger users_enforce_last_admin;
delete from auth.users;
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

-- Estructura y protecciones --------------------------------------------------

select has_table('public', 'productos', 'Existe public.productos');
select has_table('public', 'producto_variantes', 'Existe public.producto_variantes');
select has_pk('public', 'productos', 'public.productos tiene clave primaria');
select has_pk('public', 'producto_variantes', 'public.producto_variantes tiene clave primaria');
select has_index('public', 'productos', 'productos_nombre_unique', 'El nombre del producto es único');
select has_index(
  'public',
  'producto_variantes',
  'producto_variantes_producto_talla_unique',
  'Un producto no repite la misma talla'
);
select has_index(
  'public',
  'producto_variantes',
  'producto_variantes_talla_id_idx',
  'Existe índice por talla para las FK'
);
select has_index(
  'public',
  'productos',
  'productos_updated_at_idx',
  'Existe índice de ordenamiento por actualización'
);
select col_not_null('public', 'productos', 'activo', 'activo es obligatorio');
select col_has_default('public', 'productos', 'activo', 'activo tiene valor predeterminado');
select has_fk('public', 'productos', 'productos declara claves foráneas');
select has_fk('public', 'producto_variantes', 'producto_variantes declara claves foráneas');
select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'productos'
  ),
  true,
  'RLS habilitado en public.productos'
);
select is(
  (
    select c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'producto_variantes'
  ),
  true,
  'RLS habilitado en public.producto_variantes'
);
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'productos'
  ),
  4,
  'productos tiene exactamente cuatro políticas'
);
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid = p.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'producto_variantes'
  ),
  4,
  'producto_variantes tiene exactamente cuatro políticas'
);

select has_trigger('public', 'productos', 'productos_normalize_nombre', 'Existe el trigger de normalización');
select has_trigger('public', 'productos', 'productos_set_timestamps', 'Existe el trigger de fechas');
select has_trigger(
  'public',
  'producto_variantes',
  'producto_variantes_touch_producto',
  'Existe el trigger que actualiza el producto'
);
select has_trigger(
  'public',
  'producto_variantes',
  'producto_variantes_set_timestamps',
  'Existe el trigger de fechas de la variante'
);
select has_function(
  'public',
  'create_producto_with_variantes',
  array['text', 'uuid', 'uuid', 'jsonb'],
  'Existe la RPC de creación transaccional'
);
select has_function(
  'public',
  'update_producto_with_variantes',
  array['uuid', 'text', 'uuid', 'uuid', 'jsonb'],
  'Existe la RPC de actualización transaccional'
);
select has_function(
  'public',
  'assert_producto_tiene_variantes',
  array['uuid'],
  'Existe la verificación del mínimo de una variante'
);
select ok(
  not has_table_privilege('anon', 'public.productos', 'SELECT'),
  'anon no tiene privilegios sobre productos'
);
select ok(
  not has_table_privilege('anon', 'public.producto_variantes', 'SELECT'),
  'anon no tiene privilegios sobre producto_variantes'
);
select ok(
  has_table_privilege('authenticated', 'public.productos', 'SELECT'),
  'authenticated conserva SELECT sobre productos (RLS filtra filas)'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.create_producto_with_variantes(text, uuid, uuid, jsonb)',
    'EXECUTE'
  ),
  'authenticated puede ejecutar la RPC de creación'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.create_producto_with_variantes(text, uuid, uuid, jsonb)',
    'EXECUTE'
  ),
  'anon no puede ejecutar la RPC de creación'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb)',
    'EXECUTE'
  ),
  'anon no puede ejecutar la RPC de actualización'
);

-- Admin: creación transaccional ----------------------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$
  select public.create_producto_with_variantes(
    ' falda mezclilla ',
    (select id from public.tipo_prenda where nombre = 'FALDA'),
    (select id from public.empresas where nombre = 'COLEGIO A'),
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 10000, 'stock', 4),
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'M'), 'precio', 12000, 'stock', null),
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'L'), 'precio', 15000, 'stock', 0)
    )
  )
  $$,
  'Admin crea un producto con tres variantes en una transacción'
);
select is(
  (select nombre from public.productos where nombre = 'FALDA MEZCLILLA'),
  'FALDA MEZCLILLA',
  'El nombre se normaliza a UPPERCASE sin espacios externos'
);
select is(
  (
    select count(*)
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    where p.nombre = 'FALDA MEZCLILLA'
  ),
  3::bigint,
  'Se registran las tres variantes'
);
select is(
  (
    select v.stock
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    join public.tallas t on t.id = v.talla_id
    where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'M'
  ),
  null::integer,
  'El stock NULL se conserva como «sin stock ingresado»'
);
select is(
  (
    select v.stock
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    join public.tallas t on t.id = v.talla_id
    where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'L'
  ),
  0,
  'El stock 0 se conserva como cero existencias'
);
select is(
  (
    select tp.nombre || '|' || e.nombre
    from public.productos p
    join public.tipo_prenda tp on tp.id = p.tipo_prenda_id
    join public.empresas e on e.id = p.empresa_id
    where p.nombre = 'FALDA MEZCLILLA'
  ),
  'FALDA|COLEGIO A',
  'El producto conserva su tipo de prenda y su empresa'
);
select is(
  (
    select v.precio
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    join public.tallas t on t.id = v.talla_id
    where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'S'
  ),
  10000::numeric,
  'Cada talla conserva su precio independiente'
);

select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'FALDA MEZCLILLA', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000)
    )
  )
  $$,
  '23505',
  null,
  'No se puede repetir el nombre de un producto'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO DUP TALLA', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000),
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 2000)
    )
  )
  $$,
  '23505',
  null,
  'No se puede repetir la misma talla en un producto'
);
select throws_ok(
  $$ select public.create_producto_with_variantes('PRODUCTO VACIO', null, null, '[]'::jsonb) $$,
  '23514',
  null,
  'Un producto no puede crearse sin variantes desde la RPC'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO PRECIO NEGATIVO', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', -1)
    )
  )
  $$,
  '23514',
  null,
  'El precio no puede ser negativo'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO PRECIO DECIMAL', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000.5)
    )
  )
  $$,
  '23514',
  null,
  'El precio debe ser un entero en pesos chilenos'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO STOCK NEGATIVO', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000, 'stock', -2)
    )
  )
  $$,
  '23514',
  null,
  'El stock no puede ser negativo'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO CAMPO EXTRA', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000, 'extra', true)
    )
  )
  $$,
  '22023',
  null,
  'La RPC rechaza campos no permitidos en las variantes'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO PAYLOAD OBJETO', null, null,
    jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000)
  )
  $$,
  '22023',
  null,
  'La RPC exige un array JSON de variantes'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    '   ', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000)
    )
  )
  $$,
  '23514',
  null,
  'La RPC rechaza un nombre vacío o solo con espacios'
);

-- El invariante también se protege sin pasar por la RPC.
set constraints all immediate;

select throws_ok(
  $$ insert into public.productos (nombre) values ('SIN VARIANTES') $$,
  '23514',
  null,
  'Un producto insertado directamente sin variantes se rechaza al confirmar'
);

set constraints all deferred;

select lives_ok(
  $$
  select public.create_producto_with_variantes(
    'PRODUCTO UNA TALLA', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'M'), 'precio', 5000)
    )
  )
  $$,
  'Se puede crear un producto con una sola variante'
);

set constraints all immediate;

select throws_ok(
  $$
  delete from public.producto_variantes
  where producto_id = (select id from public.productos where nombre = 'PRODUCTO UNA TALLA')
  $$,
  '23514',
  null,
  'No se puede dejar un producto existente sin variantes'
);

set constraints all deferred;

select lives_ok(
  $$ update public.productos set activo = false where nombre = 'FALDA MEZCLILLA' $$,
  'Admin puede desactivar un producto sin borrar datos'
);
select throws_ok(
  $$
  select public.create_producto_with_variantes(
    'FALDA MEZCLILLA', null, null,
    jsonb_build_array(
      jsonb_build_object('talla_id', (select id from public.tallas where nombre = 'S'), 'precio', 1000)
    )
  )
  $$,
  '23505',
  null,
  'Un producto inactivo conserva su nombre único'
);
select lives_ok(
  $$ update public.productos set activo = true where nombre = 'FALDA MEZCLILLA' $$,
  'Admin puede reactivar el producto'
);

-- Admin: actualización transaccional y fechas ---------------------------------

create temp table productos_snapshot as
select
  p.id as producto_id,
  p.updated_at as producto_updated_at,
  v.id as variante_id,
  v.updated_at as variante_updated_at
from public.productos p
join public.producto_variantes v on v.producto_id = p.id
join public.tallas t on t.id = v.talla_id
where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'S';

select pg_catalog.pg_sleep(0.02);

select lives_ok(
  $$
  select public.update_producto_with_variantes(
    (select id from public.productos where nombre = 'FALDA MEZCLILLA'),
    'falda mezclilla editada',
    (select id from public.tipo_prenda where nombre = 'FALDA'),
    (select id from public.empresas where nombre = 'COLEGIO B'),
    jsonb_build_array(
      jsonb_build_object(
        'id', (select v.id from public.producto_variantes v
               join public.productos p on p.id = v.producto_id
               join public.tallas t on t.id = v.talla_id
               where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'S'),
        'talla_id', (select id from public.tallas where nombre = 'S'),
        'precio', 11000,
        'stock', 7
      ),
      jsonb_build_object(
        'id', (select v.id from public.producto_variantes v
               join public.productos p on p.id = v.producto_id
               join public.tallas t on t.id = v.talla_id
               where p.nombre = 'FALDA MEZCLILLA' and t.nombre = 'M'),
        'talla_id', (select id from public.tallas where nombre = 'M'),
        'precio', 13000,
        'stock', null
      )
    )
  )
  $$,
  'Admin actualiza el producto y sincroniza sus variantes en una transacción'
);

select is(
  (select nombre from public.productos where nombre = 'FALDA MEZCLILLA EDITADA'),
  'FALDA MEZCLILLA EDITADA',
  'La actualización normaliza el nombre y conserva el producto'
);
select is(
  (
    select count(*)
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    where p.nombre = 'FALDA MEZCLILLA EDITADA'
  ),
  2::bigint,
  'La variante omitida se elimina solo con la RPC de Admin'
);
select is(
  (
    select v.id
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    join public.tallas t on t.id = v.talla_id
    where p.nombre = 'FALDA MEZCLILLA EDITADA' and t.nombre = 'S'
  ),
  (select variante_id from productos_snapshot),
  'La actualización conserva el identificador de la variante existente'
);

reset role;

select ok(
  (
    select p.updated_at > s.producto_updated_at
    from public.productos p
    join productos_snapshot s on s.producto_id = p.id
  ),
  'Modificar una variante actualiza updated_at del producto'
);
select ok(
  (
    select v.updated_at > s.variante_updated_at
    from public.producto_variantes v
    join productos_snapshot s on s.variante_id = v.id
  ),
  'Modificar una variante actualiza su propia fecha'
);

-- Manager: edita y agrega, pero no elimina ------------------------------------

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$
  select public.update_producto_with_variantes(
    (select id from public.productos where nombre = 'FALDA MEZCLILLA EDITADA'),
    'FALDA MEZCLILLA EDITADA',
    null, null,
    jsonb_build_array(
      jsonb_build_object(
        'talla_id', (select id from public.tallas where nombre = 'S'),
        'precio', 11000,
        'stock', 7
      )
    )
  )
  $$,
  '42501',
  null,
  'Manager no puede eliminar variantes mediante la RPC'
);

select lives_ok(
  $$
  select public.update_producto_with_variantes(
    (select id from public.productos where nombre = 'FALDA MEZCLILLA EDITADA'),
    'FALDA MEZCLILLA EDITADA',
    (select id from public.tipo_prenda where nombre = 'FALDA'),
    (select id from public.empresas where nombre = 'COLEGIO B'),
    jsonb_build_array(
      jsonb_build_object(
        'id', (select v.id from public.producto_variantes v
               join public.productos p on p.id = v.producto_id
               join public.tallas t on t.id = v.talla_id
               where p.nombre = 'FALDA MEZCLILLA EDITADA' and t.nombre = 'S'),
        'talla_id', (select id from public.tallas where nombre = 'S'),
        'precio', 11500,
        'stock', 5
      ),
      jsonb_build_object(
        'id', (select v.id from public.producto_variantes v
               join public.productos p on p.id = v.producto_id
               join public.tallas t on t.id = v.talla_id
               where p.nombre = 'FALDA MEZCLILLA EDITADA' and t.nombre = 'M'),
        'talla_id', (select id from public.tallas where nombre = 'M'),
        'precio', 13000,
        'stock', null
      ),
      jsonb_build_object(
        'talla_id', (select id from public.tallas where nombre = 'L'),
        'precio', 16000,
        'stock', null
      )
    )
  )
  $$,
  'Manager puede editar variantes existentes y agregar tallas nuevas'
);
select is(
  (
    select count(*)
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    where p.nombre = 'FALDA MEZCLILLA EDITADA'
  ),
  3::bigint,
  'Después de la edición del Manager el producto conserva sus variantes'
);
select is(
  (
    select string_agg(p.nombre, ',' order by p.updated_at desc, p.created_at desc, p.id desc)
    from public.productos p
  ),
  'FALDA MEZCLILLA EDITADA,PRODUCTO UNA TALLA',
  'El listado ordena por updated_at DESC con criterios secundarios'
);
select is_empty(
  $$ with removed as (
       delete from public.productos
       where nombre = 'FALDA MEZCLILLA EDITADA'
       returning id
     )
     select id from removed $$,
  'Manager no puede eliminar productos (0 filas)'
);
select is_empty(
  $$ with removed as (
       delete from public.producto_variantes
       where producto_id = (select id from public.productos where nombre = 'FALDA MEZCLILLA EDITADA')
       returning id
     )
     select id from removed $$,
  'Manager no puede eliminar variantes (0 filas)'
);
select is(
  (
    select count(*)
    from public.producto_variantes v
    join public.productos p on p.id = v.producto_id
    where p.nombre = 'FALDA MEZCLILLA EDITADA'
  ),
  3::bigint,
  'Las variantes permanecen intactas tras los intentos del Manager'
);

-- Protecciones de los catálogos: FK con ON DELETE RESTRICT --------------------

reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ delete from public.tallas where nombre = 'S' $$,
  '23503',
  null,
  'No se puede eliminar una talla utilizada por una variante'
);
select throws_ok(
  $$ delete from public.empresas where nombre = 'COLEGIO B' $$,
  '23503',
  null,
  'No se puede eliminar una empresa utilizada por un producto'
);
select throws_ok(
  $$ delete from public.tipo_prenda where nombre = 'FALDA' $$,
  '23503',
  null,
  'No se puede eliminar un tipo de prenda utilizado por un producto'
);

-- User: sin acceso al módulo ------------------------------------------------

reset role;

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*) from public.productos),
  0::bigint,
  'User no ve productos'
);
select throws_ok(
  $$ insert into public.productos (nombre) values ('PRODUCTO USER') $$,
  '42501',
  null,
  'User no puede insertar productos'
);
select throws_ok(
  $$ select public.create_producto_with_variantes('PRODUCTO USER', null, null, '[]'::jsonb) $$,
  '42501',
  null,
  'User no puede ejecutar la RPC de creación'
);
select throws_ok(
  $$ select public.update_producto_with_variantes(
       '00000000-0000-0000-0000-000000000000'::uuid, 'PRODUCTO USER', null, null, '[]'::jsonb
     ) $$,
  '42501',
  null,
  'User no puede ejecutar la RPC de actualización'
);

-- Anónimo: sin acceso -------------------------------------------------------

reset role;

set local role anon;

select throws_ok(
  'select * from public.productos',
  '42501',
  null,
  'anon no puede leer productos'
);
select throws_ok(
  $$ select public.create_producto_with_variantes('PRODUCTO ANON', null, null, '[]'::jsonb) $$,
  '42501',
  null,
  'anon no puede ejecutar la RPC de creación'
);

-- Admin: eliminación definitiva con CASCADE ---------------------------------

reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

create temp table producto_borrado as
select id from public.productos where nombre = 'FALDA MEZCLILLA EDITADA';

select lives_ok(
  $$ delete from public.productos where id = (select id from producto_borrado) $$,
  'Admin elimina definitivamente el producto'
);

reset role;

select is(
  (select count(*) from public.productos where id = (select id from producto_borrado)),
  0::bigint,
  'El producto ya no existe'
);
select is(
  (select count(*) from public.producto_variantes where producto_id = (select id from producto_borrado)),
  0::bigint,
  'Las variantes se eliminaron en cascada con el producto'
);
select is(
  (select count(*) from public.productos where nombre = 'PRODUCTO UNA TALLA'),
  1::bigint,
  'Los demás productos permanecen intactos'
);
select lives_ok(
  $$ set constraints all immediate $$,
  'La eliminación en cascada no bloquea el invariante de mínimo una variante'
);

select * from finish();
rollback;




