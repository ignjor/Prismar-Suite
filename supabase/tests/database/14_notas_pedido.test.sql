-- Notas del taller: public.notas, RPC, RLS, límites y cascade (20261215000200).

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(50);

alter table public.users disable trigger users_enforce_last_admin;
delete from public.notas;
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
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'CLIENTE MANAGER', '+56922222222', current_date + 3, false),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'CLIENTE LIMITE', '+56933333333', current_date + 4, false);

insert into public.pedido_items (pedido_id, nombre, tipo_prenda, empresa, talla, precio, cantidad, completo, medidas) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'POLERON', 'POLERON', 'COLEGIO A', 'M', 10000, 1, false, '{}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'POLERA', 'POLERA', 'COLEGIO B', 'S', 8000, 1, false, '{}'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'FALDA', 'FALDA', 'COLEGIO C', 'L', 12000, 1, false, '{}');

-- Estructura, funciones, permisos y RLS -------------------------------------

select has_table('public', 'notas', 'Existe public.notas');
select has_function(
  'public',
  'create_nota_pedido',
  array['uuid', 'text', 'text'],
  'Existe la RPC create_nota_pedido'
);
select has_function(
  'public',
  'update_nota_pedido',
  array['uuid', 'uuid', 'text', 'text'],
  'Existe la RPC update_nota_pedido'
);
select has_function(
  'public',
  'delete_nota_pedido',
  array['uuid', 'uuid'],
  'Existe la RPC delete_nota_pedido'
);
select ok(
  has_function_privilege('authenticated', 'public.create_nota_pedido(uuid, text, text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.update_nota_pedido(uuid, uuid, text, text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.delete_nota_pedido(uuid, uuid)', 'EXECUTE'),
  'authenticated puede ejecutar las tres RPC de notas'
);
select ok(
  not has_function_privilege('anon', 'public.create_nota_pedido(uuid, text, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.update_nota_pedido(uuid, uuid, text, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.delete_nota_pedido(uuid, uuid)', 'EXECUTE'),
  'anon no puede ejecutar las RPC de notas'
);
select ok(
  has_table_privilege('authenticated', 'public.notas', 'SELECT'),
  'authenticated puede consultar public.notas'
);
select ok(
  not has_table_privilege('anon', 'public.notas', 'SELECT'),
  'anon no tiene privilegios sobre public.notas'
);
select ok(
  not has_table_privilege('authenticated', 'public.notas', 'INSERT')
  and not has_table_privilege('authenticated', 'public.notas', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.notas', 'DELETE'),
  'authenticated no puede escribir directamente en public.notas'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.notas'::regclass),
  'RLS habilitado en public.notas'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notas'
      and policyname = 'notas_select_admins_managers'
  ),
  'Existe la política de lectura para Admin/Manager'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'notas_pedido_id_fkey'
      and conrelid = 'public.notas'::regclass
      and confdeltype = 'c'
  ),
  'La FK de pedido usa ON DELETE CASCADE'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig is not null)
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('create_nota_pedido', 'update_nota_pedido', 'delete_nota_pedido')),
  'Las tres RPC son SECURITY DEFINER con search_path fijo'
);

-- PARTE2