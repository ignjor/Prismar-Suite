-- PRISMAR SUITE · Tipos de prenda: actualización de bases existentes
-- -----------------------------------------------------------------------------
-- Prepara public.tipo_prenda con:
--   * nombre normalizado a UPPERCASE, único y no vacío;
--   * medidas JSONB NOT NULL DEFAULT '[]' (array de textos UPPERCASE, sin vacíos
--     ni duplicados, conservando el orden de ingreso);
--   * "order" bigint con asignación automática MAX("order") + 1;
--   * RPC reorder_tipo_prenda (up, down, first, last);
--   * RLS y permisos por rol.
--
-- Características:
--   * No elimina tablas, columnas ni datos.
--   * Crea la tabla si no existe y, si existe, agrega solo lo que falte.
--   * No sobrescribe posiciones ya asignadas: inicializa únicamente las filas
--     con "order" NULL usando created_at ASC e id ASC como desempate.
--   * Normaliza datos existentes de nombre y medidas antes de crear las
--     restricciones; si encuentra datos imposibles de normalizar, se detiene con
--     un mensaje para corregirlos manualmente.
--   * Es idempotente: puede ejecutarse de nuevo sin recrear objetos existentes.
--
-- Requisitos:
--   * public.current_app_role() debe existir (RBAC de 20261212000000).
--   * Ejecutar manualmente en el SQL Editor con un rol administrativo.
--
-- Este script no se ejecutó contra el proyecto remoto. Para instalaciones nuevas
-- la estructura definitiva vive en la migración
-- 20261213000200_create_tipos_prenda_secure.sql.

begin;

-- =============================================================================
-- 1. Predicado canónico de medidas
-- =============================================================================
-- Se usa en una restricción CHECK. No consulta tablas; conserva EXECUTE por
-- defecto porque el rol que escribe necesita ejecutarla al validar la fila.

create or replace function public.tipo_prenda_medidas_canonical(p_medidas jsonb)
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

-- =============================================================================
-- 2. Tabla base
-- =============================================================================
-- En una instalación existente esta sentencia no hace nada; los ALTER TABLE
-- siguientes completan las columnas que falten sin tocar los datos actuales.

create table if not exists public.tipo_prenda (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  medidas jsonb not null default '[]'::jsonb,
  "order" bigint,
  created_at timestamptz not null default now(),

  constraint tipo_prenda_pkey primary key (id)
);

alter table public.tipo_prenda
  add column if not exists id uuid not null default gen_random_uuid();

alter table public.tipo_prenda
  add column if not exists nombre text;

alter table public.tipo_prenda
  add column if not exists medidas jsonb;

alter table public.tipo_prenda
  add column if not exists "order" bigint;

alter table public.tipo_prenda
  add column if not exists created_at timestamptz not null default now();

-- Clave primaria en tablas heredadas que no la tuvieran.
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_pkey'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_pkey primary key (id);
  end if;
end;
$$;

-- =============================================================================
-- 3. Normalización de los datos existentes de `nombre`
-- =============================================================================
-- UPPERCASE y sin espacios externos. Los registros ya canónicos no se tocan.

update public.tipo_prenda
set nombre = pg_catalog.upper(pg_catalog.btrim(nombre))
where nombre is not null
  and nombre <> pg_catalog.upper(pg_catalog.btrim(nombre));

-- Detener la ejecución si hay nombres que no se pueden normalizar.
do $$
begin
  if exists (
    select 1
    from public.tipo_prenda
    where nombre is null
      or pg_catalog.char_length(pg_catalog.btrim(nombre)) not between 1 and 80
  ) then
    raise exception 'public.tipo_prenda tiene nombres vacíos, nulos o de más de 80 caracteres. Corrígelos antes de continuar.';
  end if;
end;
$$;

-- Detectar duplicados canónicos antes de crear la restricción única.
do $$
begin
  if exists (
    select 1
    from public.tipo_prenda
    group by nombre
    having count(*) > 1
  ) then
    raise exception 'public.tipo_prenda tiene nombres duplicados. Corrígelos antes de continuar.';
  end if;
end;
$$;

alter table public.tipo_prenda
  alter column nombre set not null;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_nombre_unique'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_nombre_unique unique (nombre);
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_nombre_not_blank'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_nombre_not_blank check (
        char_length(btrim(nombre)) between 1 and 80
      );
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_nombre_canonical_check'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_nombre_canonical_check check (
        nombre = upper(btrim(nombre))
      );
  end if;
end;
$$;

-- =============================================================================
-- 4. Columna `medidas` y normalización de datos existentes
-- =============================================================================

alter table public.tipo_prenda
  alter column medidas set default '[]'::jsonb;

update public.tipo_prenda
set medidas = '[]'::jsonb
where medidas is null;

-- Validar la forma antes de normalizar: debe ser un array y solo de textos.
do $$
begin
  if exists (
    select 1
    from public.tipo_prenda
    where pg_catalog.jsonb_typeof(medidas) <> 'array'
  ) then
    raise exception 'public.tipo_prenda.medidas contiene valores que no son arrays JSON. Corrígelos antes de continuar.';
  end if;
end;
$$;

do $$
begin
  if exists (
    select 1
    from public.tipo_prenda t
    where exists (
      select 1
      from pg_catalog.jsonb_array_elements(t.medidas) as elemento(value)
      where pg_catalog.jsonb_typeof(elemento.value) <> 'string'
    )
  ) then
    raise exception 'public.tipo_prenda.medidas contiene elementos que no son textos. Corrígelos antes de continuar.';
  end if;
end;
$$;

-- Normalizar cada medida a UPPERCASE y sin espacios externos, conservando el
-- orden original. Los arrays que ya son canónicos no se tocan.
update public.tipo_prenda t
set medidas = normalizadas.valor
from (
  select
    origen.id,
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.upper(pg_catalog.btrim(elemento.value))
        order by elemento.ordinality
      ),
      '[]'::jsonb
    ) as valor
  from public.tipo_prenda origen
  cross join lateral pg_catalog.jsonb_array_elements_text(origen.medidas)
    with ordinality as elemento(value, ordinality)
  group by origen.id
) as normalizadas
where t.id = normalizadas.id
  and t.medidas is distinct from normalizadas.valor;

-- Validar medidas vacías, demasiado largas o repetidas tras la normalización.
do $$
begin
  if exists (
    select 1
    from public.tipo_prenda t
    where exists (
      select 1
      from pg_catalog.jsonb_array_elements_text(t.medidas) as elemento(value)
      where pg_catalog.char_length(pg_catalog.btrim(elemento.value)) not between 1 and 60
    )
  ) then
    raise exception 'public.tipo_prenda.medidas contiene medidas vacías o de más de 60 caracteres. Corrígelas antes de continuar.';
  end if;
end;
$$;

do $$
begin
  if exists (
    select 1
    from public.tipo_prenda t
    where (
      select count(*)
      from pg_catalog.jsonb_array_elements_text(t.medidas)
    ) <> (
      select count(distinct elemento.value)
      from pg_catalog.jsonb_array_elements_text(t.medidas) as elemento(value)
    )
  ) then
    raise exception 'public.tipo_prenda.medidas contiene medidas repetidas dentro de un mismo tipo de prenda. Corrígelas antes de continuar.';
  end if;
end;
$$;

alter table public.tipo_prenda
  alter column medidas set not null;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_medidas_canonical_check'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_medidas_canonical_check check (
        public.tipo_prenda_medidas_canonical(medidas)
      );
  end if;
end;
$$;

-- =============================================================================
-- 5. Columna `"order"`: inicialización y restricciones
-- =============================================================================

-- Convertir la columna si una instalación previa la creó con otro tipo numérico.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tipo_prenda'
      and column_name = 'order'
      and data_type <> 'bigint'
  ) then
    alter table public.tipo_prenda
      alter column "order" type bigint using "order"::bigint;
  end if;
end;
$$;

-- Inicialización única de los registros sin posición.
-- Los registros con "order" ya asignado no se modifican.
with pendientes as (
  select
    id,
    row_number() over (order by created_at asc, id asc) as posicion
  from public.tipo_prenda
  where "order" is null
),
base as (
  select coalesce(max("order"), 0) as max_order
  from public.tipo_prenda
)
update public.tipo_prenda t
set "order" = base.max_order + pendientes.posicion
from pendientes
cross join base
where t.id = pendientes.id;

alter table public.tipo_prenda
  alter column "order" set not null;

-- Validar duplicados antes de crear la restricción única.
do $$
begin
  if exists (
    select 1
    from public.tipo_prenda
    where "order" is not null
    group by "order"
    having count(*) > 1
  ) then
    raise exception 'Existen valores duplicados en public.tipo_prenda."order". Corrígelos antes de continuar.';
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_order_unique'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_order_unique
      unique ("order") deferrable initially deferred;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'tipo_prenda_order_positive_check'
      and conrelid = 'public.tipo_prenda'::regclass
  ) then
    alter table public.tipo_prenda
      add constraint tipo_prenda_order_positive_check check ("order" >= 1);
  end if;
end;
$$;

-- =============================================================================
-- 6. Normalización y asignación automática de posición
-- =============================================================================

create or replace function public.normalize_tipo_prenda_nombre()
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

drop trigger if exists tipo_prenda_normalize_nombre on public.tipo_prenda;
create trigger tipo_prenda_normalize_nombre
  before insert or update of nombre on public.tipo_prenda
  for each row
  execute function public.normalize_tipo_prenda_nombre();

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
  end loop;

  new.medidas := v_normalizadas;
  return new;
end;
$$;

drop trigger if exists tipo_prenda_normalize_medidas on public.tipo_prenda;
create trigger tipo_prenda_normalize_medidas
  before insert or update of medidas on public.tipo_prenda
  for each row
  execute function public.normalize_tipo_prenda_medidas();

create or replace function public.assign_tipo_prenda_order()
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

drop trigger if exists tipo_prenda_assign_order on public.tipo_prenda;
create trigger tipo_prenda_assign_order
  before insert on public.tipo_prenda
  for each row
  execute function public.assign_tipo_prenda_order();

revoke all on function public.normalize_tipo_prenda_nombre() from public;
revoke all on function public.normalize_tipo_prenda_nombre() from anon;
revoke all on function public.normalize_tipo_prenda_medidas() from public;
revoke all on function public.normalize_tipo_prenda_medidas() from anon;
revoke all on function public.assign_tipo_prenda_order() from public;
revoke all on function public.assign_tipo_prenda_order() from anon;

-- =============================================================================
-- 7. RPC atómica de reordenamiento
-- =============================================================================
-- SECURITY INVOKER: respeta las políticas RLS. El rol se valida explícitamente
-- con public.current_app_role(). Solo admin y manager pueden ejecutarla.

create or replace function public.reorder_tipo_prenda(p_tipo_prenda_id uuid, p_action text)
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

revoke all on function public.reorder_tipo_prenda(uuid, text) from public;
revoke all on function public.reorder_tipo_prenda(uuid, text) from anon;
grant execute on function public.reorder_tipo_prenda(uuid, text) to authenticated;

-- =============================================================================
-- 8. RLS, permisos y comentarios
-- =============================================================================

alter table public.tipo_prenda enable row level security;

revoke all on public.tipo_prenda from public;
revoke all on public.tipo_prenda from anon;
grant select, insert, update, delete on public.tipo_prenda to authenticated;

-- Se reemplazan únicamente las políticas de este módulo; las políticas
-- personalizadas ajenas a PRISMAR SUITE no se tocan.
drop policy if exists "tipo_prenda_select_roles" on public.tipo_prenda;
drop policy if exists "tipo_prenda_insert_roles" on public.tipo_prenda;
drop policy if exists "tipo_prenda_update_roles" on public.tipo_prenda;
drop policy if exists "tipo_prenda_delete_roles" on public.tipo_prenda;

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

comment on table public.tipo_prenda is
  'Tipos de prenda que define Prismar y la plantilla de medidas que requiere cada uno.';

comment on column public.tipo_prenda.nombre is
  'Nombre canónico: UPPERCASE, sin espacios externos, entre 1 y 80 caracteres.';

comment on column public.tipo_prenda.medidas is
  'Plantilla de nombres de medidas: array JSONB de textos UPPERCASE, sin vacíos ni duplicados. [] si el tipo no requiere medidas.';

comment on column public.tipo_prenda."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_tipo_prenda.';

comment on function public.normalize_tipo_prenda_nombre() is
  'Normaliza public.tipo_prenda.nombre a UPPERCASE sin espacios externos y rechaza valores vacíos.';

comment on function public.normalize_tipo_prenda_medidas() is
  'Normaliza public.tipo_prenda.medidas a un array JSONB de textos UPPERCASE, sin vacíos ni duplicados.';

comment on function public.assign_tipo_prenda_order() is
  'Asigna MAX("order") + 1 a cada tipo de prenda nuevo, bajo un bloqueo transaccional.';

comment on function public.reorder_tipo_prenda(uuid, text) is
  'Mueve un tipo de prenda con las acciones up, down, first o last dentro de una transacción.';

commit;

-- Verificación sugerida (ejecutar por separado, fuera de la transacción):
-- select codigo.nombre, codigo.medidas, codigo."order"
-- from public.tipo_prenda codigo
-- order by codigo."order";
--
-- select conrelid::regclass as tabla, conname, contype
-- from pg_catalog.pg_constraint
-- where conrelid = 'public.tipo_prenda'::regclass
-- order by conname;
--
-- select tablename, policyname, cmd, roles
-- from pg_catalog.pg_policies
-- where schemaname = 'public' and tablename = 'tipo_prenda'
-- order by policyname;
