-- PRISMAR SUITE · Límite de 10 medidas por tipo de prenda
-- -----------------------------------------------------------------------------
-- Añade una garantía en PostgreSQL para que public.tipo_prenda.medidas no supere
-- 10 elementos. La regla ya existe en la interfaz y en Zod; esta migración la
-- protege también frente a solicitudes directas a PostgREST, RPC o SQL manual.
--
-- No modifica datos: si algún registro tuviera más de 10 medidas, la migración se
-- detiene con un error y enumera los identificadores. No trunca ni elimina nada.
--
-- No cambia el formato JSONB, la normalización, la unicidad, las políticas RLS
-- ni los permisos existentes.
--
-- Depende de 20261213000200_create_tipos_prenda_secure.sql.

begin;

-- Verificación previa: aborta sin modificar nada si hay datos incompatibles.
do $$
declare
  v_invalidos integer;
  v_detalle text;
begin
  select count(*),
         pg_catalog.string_agg(
           id::text || ' (' || pg_catalog.jsonb_array_length(medidas) || ')',
           ', '
         )
    into v_invalidos, v_detalle
  from public.tipo_prenda
  where pg_catalog.jsonb_typeof(medidas) = 'array'
    and pg_catalog.jsonb_array_length(medidas) > 10;

  if v_invalidos > 0 then
    raise exception 'Hay % tipos de prenda con más de 10 medidas. Corrígelos antes de aplicar el límite: %',
      v_invalidos, v_detalle
      using errcode = '23514';
  end if;
end;
$$;

alter table public.tipo_prenda
  add constraint tipo_prenda_medidas_max_check
  check (pg_catalog.jsonb_array_length(medidas) <= 10);

comment on constraint tipo_prenda_medidas_max_check on public.tipo_prenda is
  'Un tipo de prenda admite como máximo 10 medidas.';

-- Refuerzo en la normalización ------------------------------------------------
-- Reproduce la función existente y añade el límite para devolver un mensaje claro
-- a las solicitudes que pasan por el trigger. La restricción CHECK sigue siendo
-- la garantía última, incluso si el trigger no se ejecuta.
-- `create or replace` conserva los permisos y el trigger ya asociado.

create or replace function public.normalize_tipo_prenda_medidas()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_elemento jsonb;
  v_nombre text;
  v_normalizadas jsonb := '[]'::jsonb;
  v_vistos text[] := array[]::text[];
begin
  if new.medidas is null then
    new.medidas := '[]'::jsonb;
    return new;
  end if;

  if pg_catalog.jsonb_typeof(new.medidas) <> 'array' then
    raise exception 'Las medidas del tipo de prenda deben ser un array JSON de textos.'
      using errcode = '23514',
            hint = 'Envía por ejemplo ["LARGO", "ANCHO"] o [] si no requiere medidas.';
  end if;

  for v_elemento in
    select elemento.value
    from pg_catalog.jsonb_array_elements(new.medidas) as elemento(value)
  loop
    if pg_catalog.jsonb_typeof(v_elemento) <> 'string' then
      raise exception 'Cada medida debe ser un texto.'
        using errcode = '23514',
              hint = 'No se admiten números, objetos ni arrays dentro de las medidas.';
    end if;

    v_nombre := pg_catalog.upper(pg_catalog.btrim(v_elemento #>> '{}'));

    if v_nombre = '' then
      raise exception 'Las medidas no pueden estar vacías ni contener solo espacios.'
        using errcode = '23514';
    end if;

    if pg_catalog.char_length(v_nombre) > 60 then
      raise exception 'Cada medida admite como máximo 60 caracteres.'
        using errcode = '23514';
    end if;

    if v_nombre = any(v_vistos) then
      raise exception 'La medida «%» está repetida en este tipo de prenda.', v_nombre
        using errcode = '23514',
              hint = 'Cada tipo de prenda solo puede definir una vez el mismo nombre de medida.';
    end if;

    v_vistos := v_vistos || v_nombre;
    v_normalizadas := v_normalizadas || pg_catalog.to_jsonb(v_nombre);

    if pg_catalog.jsonb_array_length(v_normalizadas) > 10 then
      raise exception 'Cada tipo de prenda admite como máximo 10 medidas.'
        using errcode = '23514',
              hint = 'Quita una medida antes de agregar otra.';
    end if;
  end loop;

  new.medidas := v_normalizadas;
  return new;
end;
$$;

comment on function public.normalize_tipo_prenda_medidas() is
  'Normaliza public.tipo_prenda.medidas a un array JSONB de textos UPPERCASE, sin vacíos, sin duplicados y con un máximo de 10 elementos.';

commit;
