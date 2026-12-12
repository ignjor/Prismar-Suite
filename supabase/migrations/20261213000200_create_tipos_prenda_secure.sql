-- PRISMAR SUITE · Tipos de prenda: creación segura, plantilla de medidas y RLS
-- -----------------------------------------------------------------------------
-- Incluye desde la creación:
--   * Tabla, clave primaria, restricciones e índices únicos.
--   * Normalización UPPERCASE y trim de `nombre` en INSERT/UPDATE.
--   * Columna `medidas` JSONB: plantilla de nombres de medidas (array de strings).
--     Normaliza cada elemento a UPPERCASE, sin espacios externos, sin vacíos y
--     sin duplicados, conservando el orden de ingreso.
--   * Restricciones canónicas que protegen el invariante aunque el trigger se
--     desactive.
--   * Campo "order" con asignación automática MAX("order") + 1 y unicidad.
--   * RPC atómica de reordenamiento (up, down, first, last).
--   * RLS habilitado y políticas por rol.
--   * Privilegios SQL mínimos para authenticated; anon sin acceso.
--
-- Depende de 20261212000000_create_users_rbac.sql (public.current_app_role()).
--
-- `medidas` es solo la plantilla del tipo de prenda. Los valores de medidas de
-- cada cliente se almacenarán más adelante en `pedidos`; esta migración no los
-- crea ni los modifica.
--
-- Esta migración crea la tabla desde cero. No incluye DROP TABLE ni CASCADE.
-- Para una base existente se usa el snippet idempotente
-- supabase/snippets/20261213_add_tipos_prenda.sql.

begin;

-- Predicado canónico de medidas ------------------------------------------------
-- Se usa en una restricción CHECK: no consulta tablas, solo evalúa el JSONB.
-- Devuelve false si el valor no es un array de textos, si algún elemento tiene
-- espacios externos, está vacío, no está en UPPERCASE o se repite.
-- La restricción necesita EXECUTE para el rol que escribe; por eso la función
-- conserva el privilegio por defecto y solo evalúa el valor recibido.

create function public.tipo_prenda_medidas_canonical(p_medidas jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_elemento jsonb;
  v_nombre text;
  v_vistos text[] := array[]::text[];
begin
  if p_medidas is null or pg_catalog.jsonb_typeof(p_medidas) <> 'array' then
    return false;
  end if;

  for v_elemento in
    select elemento.value
    from pg_catalog.jsonb_array_elements(p_medidas) as elemento(value)
  loop
    if pg_catalog.jsonb_typeof(v_elemento) <> 'string' then
      return false;
    end if;

    v_nombre := v_elemento #>> '{}';

    if pg_catalog.char_length(v_nombre) not between 1 and 60
      or v_nombre <> pg_catalog.upper(pg_catalog.btrim(v_nombre))
      or v_nombre = any(v_vistos) then
      return false;
    end if;

    v_vistos := v_vistos || v_nombre;
  end loop;

  return true;
end;
$$;

comment on function public.tipo_prenda_medidas_canonical(jsonb) is
  'Valida la forma canónica de public.tipo_prenda.medidas: array de textos UPPERCASE, sin vacíos ni duplicados.';

grant execute on function public.tipo_prenda_medidas_canonical(jsonb) to authenticated;

-- Tabla ------------------------------------------------------------------------

create table public.tipo_prenda (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  medidas jsonb not null default '[]'::jsonb,
  "order" bigint not null,
  created_at timestamptz not null default now(),

  constraint tipo_prenda_pkey primary key (id),
  constraint tipo_prenda_nombre_unique unique (nombre),
  constraint tipo_prenda_order_unique unique ("order") deferrable initially deferred,
  constraint tipo_prenda_order_positive_check check ("order" >= 1),
  constraint tipo_prenda_nombre_not_blank check (
    char_length(btrim(nombre)) between 1 and 80
  ),
  constraint tipo_prenda_nombre_canonical_check check (
    nombre = upper(btrim(nombre))
  ),
  constraint tipo_prenda_medidas_canonical_check check (
    public.tipo_prenda_medidas_canonical(medidas)
  )
);

comment on table public.tipo_prenda is
  'Tipos de prenda que define Prismar y la plantilla de medidas que requiere cada uno.';

comment on column public.tipo_prenda.nombre is
  'Nombre canónico: UPPERCASE, sin espacios externos, entre 1 y 80 caracteres.';

comment on column public.tipo_prenda.medidas is
  'Plantilla de nombres de medidas: array JSONB de textos UPPERCASE, sin vacíos ni duplicados. [] si el tipo no requiere medidas.';

comment on column public.tipo_prenda."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_tipo_prenda.';

-- Normalización del nombre -----------------------------------------------------
-- La función es SECURITY INVOKER: solo modifica NEW y no consulta otras tablas.

create function public.normalize_tipo_prenda_nombre()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  normalized_nombre text;
begin
  normalized_nombre := pg_catalog.upper(pg_catalog.btrim(new.nombre));

  if normalized_nombre is null or normalized_nombre = '' then
    raise exception 'El nombre del tipo de prenda no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa un nombre con al menos un carácter distinto de espacios.';
  end if;

  new.nombre := normalized_nombre;
  return new;
end;
$$;

comment on function public.normalize_tipo_prenda_nombre() is
  'Normaliza public.tipo_prenda.nombre a UPPERCASE sin espacios externos y rechaza valores vacíos.';

create trigger tipo_prenda_normalize_nombre
  before insert or update of nombre on public.tipo_prenda
  for each row
  execute function public.normalize_tipo_prenda_nombre();

comment on trigger tipo_prenda_normalize_nombre on public.tipo_prenda is
  'Normaliza el nombre del tipo de prenda antes de validar restricciones y unicidad.';

-- Las funciones de trigger no se invocan directamente. Se retira EXECUTE de los
-- roles de API; el trigger sigue ejecutándose con normalidad.
revoke all on function public.normalize_tipo_prenda_nombre() from public;
revoke all on function public.normalize_tipo_prenda_nombre() from anon;

-- Normalización de la plantilla de medidas -------------------------------------
-- Convierte cada elemento a UPPERCASE sin espacios externos, rechaza valores que
-- no sean un array de textos, elementos vacíos y duplicados, y conserva el orden
-- en que se ingresaron las medidas.

create function public.normalize_tipo_prenda_medidas()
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
  end loop;

  new.medidas := v_normalizadas;
  return new;
end;
$$;

comment on function public.normalize_tipo_prenda_medidas() is
  'Normaliza public.tipo_prenda.medidas a un array JSONB de textos UPPERCASE, sin vacíos ni duplicados.';

create trigger tipo_prenda_normalize_medidas
  before insert or update of medidas on public.tipo_prenda
  for each row
  execute function public.normalize_tipo_prenda_medidas();

comment on trigger tipo_prenda_normalize_medidas on public.tipo_prenda is
  'Normaliza y valida la plantilla de medidas conservando el orden de ingreso.';

revoke all on function public.normalize_tipo_prenda_medidas() from public;
revoke all on function public.normalize_tipo_prenda_medidas() from anon;

-- Asignación automática de la última posición --------------------------------
-- El bloqueo por transacción serializa inserciones y reordenamientos de la
-- misma tabla. MAX("order") + 1 se calcula bajo el bloqueo, por lo que dos
-- inserciones concurrentes no pueden obtener la misma posición.

create function public.assign_tipo_prenda_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.tipo_prenda.order', 0)
  );

  select coalesce(max(t."order"), 0) + 1
    into new."order"
  from public.tipo_prenda t;

  return new;
end;
$$;

comment on function public.assign_tipo_prenda_order() is
  'Asigna MAX("order") + 1 a cada tipo de prenda nuevo, bajo un bloqueo transaccional.';

create trigger tipo_prenda_assign_order
  before insert on public.tipo_prenda
  for each row
  execute function public.assign_tipo_prenda_order();

comment on trigger tipo_prenda_assign_order on public.tipo_prenda is
  'Ignora cualquier "order" enviado por el cliente y asigna la última posición.';

revoke all on function public.assign_tipo_prenda_order() from public;
revoke all on function public.assign_tipo_prenda_order() from anon;

-- Reordenamiento atómico ------------------------------------------------------
-- SECURITY INVOKER: la función respeta las políticas RLS de la tabla. El rol
-- se comprueba explícitamente con public.current_app_role().

create function public.reorder_tipo_prenda(p_tipo_prenda_id uuid, p_action text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_current_order bigint;
  v_target_order bigint;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para reordenar tipos de prenda.'
      using errcode = '42501';
  end if;

  if p_action not in ('up', 'down', 'first', 'last') then
    raise exception 'Acción de reordenamiento no válida.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.tipo_prenda.order', 0)
  );

  select t."order"
    into v_current_order
  from public.tipo_prenda t
  where t.id = p_tipo_prenda_id;

  if v_current_order is null then
    raise exception 'El tipo de prenda no existe.'
      using errcode = 'P0002';
  end if;

  if p_action = 'up' then
    select max(t."order") into v_target_order
    from public.tipo_prenda t
    where t."order" < v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.tipo_prenda set "order" = v_current_order where "order" = v_target_order;
    update public.tipo_prenda set "order" = v_target_order where id = p_tipo_prenda_id;
  elsif p_action = 'down' then
    select min(t."order") into v_target_order
    from public.tipo_prenda t
    where t."order" > v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.tipo_prenda set "order" = v_current_order where "order" = v_target_order;
    update public.tipo_prenda set "order" = v_target_order where id = p_tipo_prenda_id;
  elsif p_action = 'first' then
    select min(t."order") into v_target_order from public.tipo_prenda t;

    if v_target_order is null or v_current_order <= v_target_order then
      return;
    end if;

    update public.tipo_prenda set "order" = "order" + 1 where "order" < v_current_order;
    update public.tipo_prenda set "order" = v_target_order where id = p_tipo_prenda_id;
  else
    select max(t."order") into v_target_order from public.tipo_prenda t;

    if v_target_order is null or v_current_order >= v_target_order then
      return;
    end if;

    update public.tipo_prenda set "order" = "order" - 1 where "order" > v_current_order;
    update public.tipo_prenda set "order" = v_target_order where id = p_tipo_prenda_id;
  end if;
end;
$$;

comment on function public.reorder_tipo_prenda(uuid, text) is
  'Mueve un tipo de prenda con las acciones up, down, first o last dentro de una transacción.';

revoke all on function public.reorder_tipo_prenda(uuid, text) from public;
revoke all on function public.reorder_tipo_prenda(uuid, text) from anon;
grant execute on function public.reorder_tipo_prenda(uuid, text) to authenticated;

-- RLS y privilegios -----------------------------------------------------------

alter table public.tipo_prenda enable row level security;

revoke all on public.tipo_prenda from public;
revoke all on public.tipo_prenda from anon;
revoke all on public.tipo_prenda from authenticated;
grant select, insert, update, delete on public.tipo_prenda to authenticated;

create policy "tipo_prenda_select_roles"
  on public.tipo_prenda
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager', 'user'));

create policy "tipo_prenda_insert_roles"
  on public.tipo_prenda
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "tipo_prenda_update_roles"
  on public.tipo_prenda
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "tipo_prenda_delete_roles"
  on public.tipo_prenda
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;
