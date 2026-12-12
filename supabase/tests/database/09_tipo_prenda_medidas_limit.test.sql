-- Límite de 10 medidas por tipo de prenda: restricción CHECK, normalización y
-- rechazo de 11 medidas incluso sin triggers (protección frente a REST/SQL).

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(12);

-- Estructura ------------------------------------------------------------------

select is(
  (
    select count(*)::integer
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class t on t.oid = c.conrelid
    join pg_catalog.pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'tipo_prenda'
      and c.conname = 'tipo_prenda_medidas_max_check'
  ),
  1,
  'Existe la restricción tipo_prenda_medidas_max_check'
);

-- Cantidades permitidas -------------------------------------------------------

select lives_ok(
  $$ insert into public.tipo_prenda (nombre) values ('LIMITE MEDIDAS CERO') $$,
  'Se permite un tipo de prenda sin medidas'
);

select lives_ok(
  $$ insert into public.tipo_prenda (nombre, medidas) values ('LIMITE MEDIDAS UNA', '["LARGO"]') $$,
  'Se permite 1 medida'
);

select lives_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas) values (
    'LIMITE MEDIDAS NUEVE',
    '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09"]'
  )
  $$,
  'Se permiten 9 medidas'
);

select lives_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas) values (
    'LIMITE MEDIDAS DIEZ',
    '["medida 01", "medida 02", "medida 03", "medida 04", "medida 05", "medida 06", "medida 07", "medida 08", "medida 09", "medida 10"]'
  )
  $$,
  'Se permiten 10 medidas'
);

select is(
  (select medidas from public.tipo_prenda where nombre = 'LIMITE MEDIDAS DIEZ'),
  '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09", "MEDIDA 10"]'::jsonb,
  'Las 10 medidas se normalizan a UPPERCASE conservando el orden'
);

-- Cantidades rechazadas -------------------------------------------------------

select throws_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas) values (
    'LIMITE MEDIDAS ONCE',
    '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09", "MEDIDA 10", "MEDIDA 11"]'
  )
  $$,
  '23514',
  null,
  'Se rechazan 11 medidas'
);

select throws_ok(
  $$
  update public.tipo_prenda
     set medidas = '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09", "MEDIDA 10", "MEDIDA 11"]'
   where nombre = 'LIMITE MEDIDAS DIEZ'
  $$,
  '23514',
  null,
  'No se puede ampliar un tipo existente a 11 medidas'
);

select throws_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas) values ('LIMITE MEDIDAS DUPLICADA', '["LARGO", "largo"]')
  $$,
  '23514',
  null,
  'La regla de medidas duplicadas se mantiene'
);

select is(
  (select jsonb_array_length(medidas) from public.tipo_prenda where nombre = 'LIMITE MEDIDAS DIEZ'),
  10,
  'El tipo de prenda conserva sus 10 medidas tras el intento inválido'
);

-- La restricción protege aunque el trigger no se ejecute -----------------------
-- `session_replication_role = replica` desactiva los triggers de usuario, por lo
-- que solo la restricción CHECK puede rechazar el exceso.

set session_replication_role = replica;

select throws_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas, "order") values (
    'LIMITE MEDIDAS SIN TRIGGER',
    '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09", "MEDIDA 10", "MEDIDA 11"]',
    990001
  )
  $$,
  '23514',
  null,
  'La restricción rechaza 11 medidas aunque el trigger no se ejecute'
);

select lives_ok(
  $$
  insert into public.tipo_prenda (nombre, medidas, "order") values (
    'LIMITE MEDIDAS SIN TRIGGER DIEZ',
    '["MEDIDA 01", "MEDIDA 02", "MEDIDA 03", "MEDIDA 04", "MEDIDA 05", "MEDIDA 06", "MEDIDA 07", "MEDIDA 08", "MEDIDA 09", "MEDIDA 10"]',
    990002
  )
  $$,
  'La restricción acepta 10 medidas aunque el trigger no se ejecute'
);

set session_replication_role = origin;

select * from finish();
rollback;
