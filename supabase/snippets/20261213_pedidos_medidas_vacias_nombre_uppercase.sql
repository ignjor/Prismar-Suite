-- PRISMAR SUITE · Aplicación manual: Pedidos con medidas vacías y nombre en MAYÚSCULAS
-- -----------------------------------------------------------------------------
-- Incremento equivalente a la migración
-- 20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql para una base que
-- ya tiene aplicadas las migraciones anteriores de Pedidos.
--
-- Idempotente: reemplaza funciones, normaliza solo lo necesario y recrea la
-- restricción CHECK. No borra tablas ni datos, no reinicia secuencias, no cambia
-- números de pedido, no recrea tablas, no elimina políticas RLS y no concede
-- privilegios adicionales.
--
-- Ejecutar manualmente en el SQL Editor. No se ejecutó contra Supabase remoto.

begin;

-- 1. Nombre del cliente en MAYÚSCULAS -----------------------------------------

create or replace function public.validate_pedido_nombre_cliente(p_nombre text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_nombre text;
begin
  v_nombre := pg_catalog.upper(
    pg_catalog.regexp_replace(
      pg_catalog.btrim(coalesce(p_nombre, '')),
      '\s+',
      ' ',
      'g'
    )
  );

  if v_nombre = '' then
    raise exception 'El nombre del cliente no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa el nombre de la persona que recibe el pedido.';
  end if;

  if pg_catalog.char_length(v_nombre) > 120 then
    raise exception 'El nombre del cliente admite como máximo 120 caracteres.'
      using errcode = '23514';
  end if;

  return v_nombre;
end;
$$;

comment on function public.validate_pedido_nombre_cliente(text) is
  'Normaliza el nombre del cliente: sin espacios externos, espacios internos simples, en MAYÚSCULAS y entre 1 y 120 caracteres.';

-- 2. Normalización de registros históricos ------------------------------------
-- Se desactiva el trigger de pedidos entregados solo durante el relleno.

do $$
begin
  if exists (
    select 1
    from pg_catalog.pg_trigger
    where tgname = 'pedidos_guard_entregado'
      and tgrelid = 'public.pedidos'::regclass
      and tgenabled <> 'D'
  ) then
    execute 'alter table public.pedidos disable trigger pedidos_guard_entregado';
  end if;
end;
$$;

update public.pedidos p
   set nombre_cliente = public.validate_pedido_nombre_cliente(p.nombre_cliente)
 where p.nombre_cliente is distinct from public.validate_pedido_nombre_cliente(p.nombre_cliente);

do $$
begin
  if exists (
    select 1
    from pg_catalog.pg_trigger
    where tgname = 'pedidos_guard_entregado'
      and tgrelid = 'public.pedidos'::regclass
      and tgenabled = 'D'
  ) then
    execute 'alter table public.pedidos enable trigger pedidos_guard_entregado';
  end if;
end;
$$;

-- 3. Restricción CHECK alineada con la nueva normalización ---------------------

alter table public.pedidos
  drop constraint if exists pedidos_nombre_cliente_check;

alter table public.pedidos
  add constraint pedidos_nombre_cliente_check check (
    nombre_cliente = pg_catalog.upper(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(nombre_cliente),
        '\s+',
        ' ',
        'g'
      )
    )
    and pg_catalog.char_length(nombre_cliente) between 1 and 120
  );

comment on constraint pedidos_nombre_cliente_check on public.pedidos is
  'El nombre del cliente debe estar en MAYÚSCULAS, sin espacios externos ni espacios internos duplicados, entre 1 y 120 caracteres.';

-- 4. Medidas personalizadas con valores vacíos ---------------------------------

create or replace function public.pedido_item_medidas_normalize(p_medidas jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_medidas jsonb;
  v_clave text;
  v_clave_normalizada text;
  v_valor jsonb;
  v_valor_texto text;
  v_claves text[] := '{}';
  v_salida jsonb := '{}'::jsonb;
begin
  v_medidas := coalesce(p_medidas, '{}'::jsonb);

  if pg_catalog.jsonb_typeof(v_medidas) <> 'object' then
    raise exception 'Las medidas deben enviarse como un objeto JSON.'
      using errcode = '22023';
  end if;

  if (
    select pg_catalog.count(*)
    from pg_catalog.jsonb_object_keys(v_medidas) as t(clave)
  ) > 10 then
    raise exception 'Un producto admite como máximo 10 medidas.'
      using errcode = '23514';
  end if;

  for v_clave, v_valor in
    select m.key, m.value
    from pg_catalog.jsonb_each(v_medidas) as m(key, value)
  loop
    v_clave_normalizada := pg_catalog.upper(pg_catalog.btrim(v_clave));

    if v_clave_normalizada = '' or pg_catalog.char_length(v_clave_normalizada) > 60 then
      raise exception 'Cada nombre de medida debe tener entre 1 y 60 caracteres.'
        using errcode = '23514';
    end if;

    if pg_catalog.array_position(v_claves, v_clave_normalizada) is not null then
      raise exception 'No puedes repetir la misma medida después de normalizarla.'
        using errcode = '23505';
    end if;

    if pg_catalog.jsonb_typeof(v_valor) <> 'string' then
      raise exception 'Cada medida debe tener un valor de texto.'
        using errcode = '22023';
    end if;

    v_valor_texto := pg_catalog.btrim(v_valor #>> '{}');

    if pg_catalog.char_length(v_valor_texto) > 60 then
      raise exception 'Cada valor de medida admite como máximo 60 caracteres.'
        using errcode = '23514';
    end if;

    v_claves := pg_catalog.array_append(v_claves, v_clave_normalizada);
    v_salida := v_salida || pg_catalog.jsonb_build_object(
      v_clave_normalizada,
      v_valor_texto
    );
  end loop;

  return v_salida;
end;
$$;

comment on function public.pedido_item_medidas_normalize(jsonb) is
  'Normaliza y valida las medidas de una línea: objeto JSON, claves UPPERCASE sin duplicados, valores de texto que pueden estar vacíos y máximo 10.';

create or replace function public.pedido_item_medidas_valid(p_medidas jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_medidas is null or pg_catalog.jsonb_typeof(p_medidas) <> 'object' then false
    when (
      select pg_catalog.count(*)
      from pg_catalog.jsonb_object_keys(p_medidas) as t(clave)
    ) > 10 then false
    when exists (
      select 1
      from pg_catalog.jsonb_each(p_medidas) as m(clave, valor)
      where pg_catalog.jsonb_typeof(m.valor) <> 'string'
        or pg_catalog.btrim(m.clave) = ''
        or m.clave <> pg_catalog.upper(pg_catalog.btrim(m.clave))
        or pg_catalog.char_length(m.clave) > 60
        or pg_catalog.char_length(pg_catalog.btrim(m.valor #>> '{}')) > 60
    ) then false
    else true
  end;
$$;

comment on function public.pedido_item_medidas_valid(jsonb) is
  'Indica si las medidas ya están en forma canónica: objeto, claves UPPERCASE, valores de texto que pueden estar vacíos y máximo 10.';

comment on column public.pedido_items.medidas is
  'Valores personalizados de medidas del cliente, por ejemplo {"CADERA":"20CM"}. Admite valores vacíos mientras el pedido está pendiente.';

commit;

