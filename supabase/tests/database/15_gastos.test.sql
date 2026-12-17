-- Módulo de gastos: estructura, restricciones, FK, timestamps, RLS y privilegios.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(47);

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

create temp table gasto_ts (id uuid primary key, updated_at timestamptz);
grant select, insert, update on gasto_ts to authenticated;

-- Estructura ------------------------------------------------------------------

select has_table('public', 'gastos', 'Existe public.gastos');
select has_pk('public', 'gastos', 'public.gastos tiene clave primaria');
select col_not_null('public', 'gastos', 'monto', 'gastos.monto es obligatorio');
select col_not_null('public', 'gastos', 'fecha_cargo', 'gastos.fecha_cargo es obligatorio');
select col_not_null('public', 'gastos', 'motivo', 'gastos.motivo es obligatorio');
select col_has_default('public', 'gastos', 'fecha_cargo', 'gastos.fecha_cargo tiene valor predeterminado');
select is(
  (select data_type from information_schema.columns
   where table_schema = 'public' and table_name = 'gastos' and column_name = 'monto'),
  'numeric',
  'gastos.monto usa numeric entero compatible con numeric(12,0)'
);
select is(
  (select data_type from information_schema.columns
   where table_schema = 'public' and table_name = 'gastos' and column_name = 'fecha_cargo'),
  'date',
  'gastos.fecha_cargo es DATE sin hora'
);
select is(
  (select is_nullable from information_schema.columns
   where table_schema = 'public' and table_name = 'gastos' and column_name = 'cuenta_bancaria_id'),
  'YES',
  'gastos.cuenta_bancaria_id es opcional'
);
select is(
  (select confdeltype from pg_catalog.pg_constraint
   where conname = 'gastos_cuenta_bancaria_id_fkey'
     and conrelid = 'public.gastos'::regclass),
  'n'::"char",
  'La FK de cuenta bancaria usa ON DELETE SET NULL'
);
select has_index('public', 'gastos', 'gastos_cuenta_bancaria_id_idx', 'Existe índice por cuenta bancaria en gastos');
select has_index('public', 'gastos', 'gastos_fecha_cargo_idx', 'Existe índice por fecha de cargo en gastos');

-- Privilegios y RLS -----------------------------------------------------------

select ok(
  has_table_privilege('authenticated', 'public.gastos', 'SELECT'),
  'authenticated puede consultar public.gastos'
);
select ok(
  has_table_privilege('authenticated', 'public.gastos', 'INSERT')
  and has_table_privilege('authenticated', 'public.gastos', 'UPDATE')
  and has_table_privilege('authenticated', 'public.gastos', 'DELETE'),
  'authenticated puede crear, editar y eliminar gastos con RLS'
);
select ok(
  not has_table_privilege('anon', 'public.gastos', 'SELECT')
  and not has_table_privilege('anon', 'public.gastos', 'INSERT')
  and not has_table_privilege('anon', 'public.gastos', 'UPDATE')
  and not has_table_privilege('anon', 'public.gastos', 'DELETE'),
  'anon no tiene privilegios sobre public.gastos'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.gastos'::regclass),
  'RLS habilitado en public.gastos'
);
select is(
  (select count(*)::integer from pg_policies
   where schemaname = 'public' and tablename = 'gastos'
     and policyname in (
       'gastos_select_admins_managers',
       'gastos_insert_admins_managers',
       'gastos_update_admins_managers',
       'gastos_delete_admins_managers'
     )),
  4,
  'Existen las cuatro políticas RLS para Admin y Manager'
);
select is(
  (select count(*)::integer
   from pg_trigger t
   join pg_class c on c.oid = t.tgrelid
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'gastos'
     and not t.tgisinternal
     and t.tgname in ('gastos_normalize_datos', 'gastos_set_timestamps')),
  2,
  'Existen los triggers de normalización y de fechas de gastos'
);

-- Admin: alta, validaciones, FK y timestamps ----------------------------------

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.cuentas_bancarias
  (nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular)
values
  ('CUENTA GASTOS', 'Banco de Chile', 'Cuenta Corriente', '001234', '12.345.678-9', 'JUAN PEREZ');

select lives_ok(
  $$ insert into public.gastos (cuenta_bancaria_id, monto, fecha_cargo, motivo)
     values (
       (select id from public.cuentas_bancarias where nombre = 'CUENTA GASTOS'),
       15000,
       '2026-11-05',
       '  Arriendo local  '
     ) $$,
  'Admin puede insertar un gasto con cuenta bancaria'
);
select is(
  (select motivo from public.gastos where motivo ilike '%arriendo%' limit 1),
  'Arriendo local',
  'El motivo se guarda sin espacios externos'
);
select is(
  (select monto from public.gastos where motivo = 'Arriendo local'),
  15000::numeric,
  'El monto se guarda en pesos enteros'
);
select is(
  (select fecha_cargo from public.gastos where motivo = 'Arriendo local'),
  '2026-11-05'::date,
  'La fecha del cargo se guarda como date'
);

select lives_ok(
  $$ insert into public.gastos (monto, fecha_cargo, motivo)
     values (8000, '2026-11-18', 'Flete sin cuenta') $$,
  'Admin puede insertar un gasto sin cuenta bancaria'
);
select is(
  (select cuenta_bancaria_id from public.gastos where motivo = 'Flete sin cuenta'),
  null,
  'Un gasto sin cuenta bancaria queda con cuenta_bancaria_id NULL'
);

select lives_ok(
  $$ insert into public.gastos (monto, motivo)
     values (5000, 'GASTO HOY') $$,
  'Se puede omitir fecha_cargo para usar el día actual de Santiago'
);
select is(
  (select fecha_cargo from public.gastos where motivo = 'GASTO HOY'),
  ((now() at time zone 'America/Santiago')::date),
  'La fecha por defecto corresponde al día actual de America/Santiago'
);

select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (0, 'Monto cero') $$,
  '23514',
  null,
  'Se rechaza un gasto con monto cero'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (-100, 'Monto negativo') $$,
  '23514',
  null,
  'Se rechaza un gasto con monto negativo'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (100.5, 'Monto decimal') $$,
  '23514',
  null,
  'Se rechaza un gasto con monto decimal'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (1000, '') $$,
  '23514',
  null,
  'Se rechaza un motivo vacío'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (1000, '   ') $$,
  '23514',
  null,
  'Se rechaza un motivo compuesto solo por espacios'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (1000, repeat('A', 201)) $$,
  '23514',
  null,
  'Se rechaza un motivo que supera 200 caracteres'
);
select throws_ok(
  $$ insert into public.gastos (cuenta_bancaria_id, monto, motivo)
     values ('00000000-0000-4000-8000-000000000000', 1000, 'Cuenta inválida') $$,
  '23503',
  null,
  'Se rechaza una cuenta bancaria inexistente'
);

insert into gasto_ts (id, updated_at)
select id, updated_at from public.gastos where motivo = 'Arriendo local';
select pg_sleep(0.01);
update public.gastos set monto = 16000 where motivo = 'Arriendo local';
select ok(
  (
    select g.updated_at > t.updated_at
    from public.gastos g
    join gasto_ts t on t.id = g.id
  ),
  'updated_at se actualiza al modificar un gasto'
);

-- Eliminar la cuenta conserva el gasto con la cuenta en NULL ------------------

select lives_ok(
  $$ delete from public.cuentas_bancarias where nombre = 'CUENTA GASTOS' $$,
  'Se puede eliminar una cuenta bancaria asociada a gastos'
);
select ok(
  exists (select 1 from public.gastos where motivo = 'Arriendo local'),
  'El gasto histórico se conserva al eliminar su cuenta bancaria'
);
select is(
  (select cuenta_bancaria_id from public.gastos where motivo = 'Arriendo local'),
  null,
  'Al eliminar la cuenta bancaria el gasto queda con la cuenta en NULL'
);

with eliminadas as (
  delete from public.gastos where motivo = 'GASTO HOY' returning 1
)
select is(
  (select count(*)::integer from eliminadas),
  1,
  'Admin puede eliminar un gasto'
);


-- Manager: crear, editar y eliminar -------------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ insert into public.gastos (monto, motivo) values (7000, 'GASTO MANAGER') $$,
  'Manager puede crear un gasto'
);
with actualizadas as (
  update public.gastos set monto = 9000 where motivo = 'GASTO MANAGER' returning 1
)
select is(
  (select count(*)::integer from actualizadas),
  1,
  'Manager puede editar un gasto'
);
with eliminadas as (
  delete from public.gastos where motivo = 'GASTO MANAGER' returning 1
)
select is(
  (select count(*)::integer from eliminadas),
  1,
  'Manager puede eliminar un gasto'
);

-- User y anon sin acceso ------------------------------------------------------

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::integer from public.gastos),
  0,
  'User no puede ver gastos por RLS'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (1000, 'GASTO USER') $$,
  '42501',
  null,
  'User no puede crear gastos'
);
with actualizadas as (
  update public.gastos set monto = 999 where motivo = 'Arriendo local' returning 1
)
select is(
  (select count(*)::integer from actualizadas),
  0,
  'User no puede editar gastos'
);
with eliminadas as (
  delete from public.gastos where motivo = 'Arriendo local' returning 1
)
select is(
  (select count(*)::integer from eliminadas),
  0,
  'User no puede eliminar gastos'
);

reset role;
set local role anon;

select throws_ok(
  $$ select count(*) from public.gastos $$,
  '42501',
  null,
  'anon no puede consultar gastos'
);
select throws_ok(
  $$ insert into public.gastos (monto, motivo) values (1000, 'GASTO ANON') $$,
  '42501',
  null,
  'anon no puede crear gastos'
);

reset role;

select * from finish();

rollback;

