-- PRISMAR SUITE · Cuentas bancarias y pagos de pedidos (aplicación manual)
-- -----------------------------------------------------------------------------
-- Snippet idempotente equivalente a la migración
-- 20261214000000_create_cuentas_bancarias_pagos.sql. Sirve para aplicar los
-- cambios en una base de datos existente desde el SQL Editor de Supabase.
--
-- Modelo definitivo de pagos: sin columnas ni estado de anulación; las
-- eliminaciones son físicas y se ejecutan por las RPC de Pedidos.
-- Si la base ya tenía el modelo anterior con anulado/anulado_at/anulado_by,
-- aplicar primero supabase/snippets/20261214_eliminar_anulacion_pagos.sql.
--
-- * No borra datos, no reinicia secuencias y no modifica tablas ajenas.
-- * Rechaza estados incompatibles antes de tocar nada.
-- * Se puede ejecutar más de una vez sin duplicar la cuenta EFECTIVO ni
--   recrear objetos ya existentes.
-- * No se ejecuta automáticamente ni desde el pipeline de despliegue.
-- -----------------------------------------------------------------------------

begin;


-- Catálogos estáticos de bancos y tipos de cuenta ------------------------------

create or replace function public.cuenta_bancaria_banco_valido(p_banco text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_banco is not null and p_banco in (
    'Banco de Chile',
    'Banco del Estado de Chile (BancoEstado)',
    'Banco Internacional',
    'Scotiabank Chile',
    'Banco de Crédito e Inversiones (BCI)',
    'Banco BICE',
    'HSBC Bank (Chile)',
    'Banco Santander-Chile',
    'Banco Itaú Chile',
    'Banco Falabella',
    'Banco Ripley',
    'Banco Consorcio',
    'Banco BTG Pactual Chile',
    'Tanner Banco Digital',
    'Tenpo Bank Chile',
    'JPMorgan Chase Bank, N.A. (Agencia en Chile)',
    'China Construction Bank (Agencia en Chile)',
    'Bank of China (Agencia en Chile)',
    'Otro'
  );
$$;

comment on function public.cuenta_bancaria_banco_valido(text) is
  'Valida que el banco pertenezca a la lista oficial de bancos de Chile de Prismar Suite.';

create or replace function public.cuenta_bancaria_tipo_valido(p_tipo text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_tipo is not null and p_tipo in (
    'Cuenta Corriente',
    'Cuenta Vista',
    'Cuenta de Ahorro',
    'Cuenta RUT',
    'Otro'
  );
$$;

comment on function public.cuenta_bancaria_tipo_valido(text) is
  'Valida que el tipo de cuenta pertenezca a la lista oficial de tipos de Prismar Suite.';

revoke all on function public.cuenta_bancaria_banco_valido(text) from public;
revoke all on function public.cuenta_bancaria_banco_valido(text) from anon;
grant execute on function public.cuenta_bancaria_banco_valido(text) to authenticated;

revoke all on function public.cuenta_bancaria_tipo_valido(text) from public;
revoke all on function public.cuenta_bancaria_tipo_valido(text) from anon;
grant execute on function public.cuenta_bancaria_tipo_valido(text) to authenticated;

-- Cuentas bancarias -------------------------------------------------------------

create table if not exists public.cuentas_bancarias (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  banco text,
  tipo_cuenta text,
  numero_cuenta text,
  rut_titular text,
  nombre_titular text,
  correo text,
  activo boolean not null default true,
  es_efectivo boolean not null default false,
  "order" bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint cuentas_bancarias_pkey primary key (id),
  constraint cuentas_bancarias_nombre_unique unique (nombre),
  constraint cuentas_bancarias_order_unique unique ("order") deferrable initially deferred,
  constraint cuentas_bancarias_order_positive_check check ("order" >= 1),
  constraint cuentas_bancarias_nombre_check check (
    char_length(nombre) between 1 and 120
  ),
  constraint cuentas_bancarias_nombre_canonical_check check (
    nombre = upper(btrim(nombre))
  ),
  constraint cuentas_bancarias_banco_check check (
    banco is null or public.cuenta_bancaria_banco_valido(banco)
  ),
  constraint cuentas_bancarias_tipo_cuenta_check check (
    tipo_cuenta is null or public.cuenta_bancaria_tipo_valido(tipo_cuenta)
  ),
  constraint cuentas_bancarias_numero_cuenta_check check (
    numero_cuenta is null or char_length(numero_cuenta) between 1 and 40
  ),
  constraint cuentas_bancarias_rut_titular_check check (
    rut_titular is null or char_length(rut_titular) between 1 and 20
  ),
  constraint cuentas_bancarias_nombre_titular_check check (
    nombre_titular is null or char_length(nombre_titular) between 1 and 120
  ),
  constraint cuentas_bancarias_correo_check check (
    correo is null
    or (
      correo = lower(btrim(correo))
      and correo ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  constraint cuentas_bancarias_efectivo_datos_check check (
    not es_efectivo
    or (
      nombre = 'EFECTIVO'
      and banco is null
      and tipo_cuenta is null
      and numero_cuenta is null
      and rut_titular is null
      and nombre_titular is null
      and correo is null
      and activo = true
    )
  ),
  constraint cuentas_bancarias_normal_datos_check check (
    es_efectivo
    or (
      banco is not null
      and tipo_cuenta is not null
      and numero_cuenta is not null
      and rut_titular is not null
      and nombre_titular is not null
      and nombre <> 'EFECTIVO'
    )
  )
);

comment on table public.cuentas_bancarias is
  'Cuentas bancarias disponibles para registrar los pagos de los pedidos. Incluye la cuenta especial EFECTIVO.';

comment on column public.cuentas_bancarias.nombre is
  'Nombre canónico de la cuenta: UPPERCASE, sin espacios externos, único y entre 1 y 120 caracteres.';

comment on column public.cuentas_bancarias.numero_cuenta is
  'Número de cuenta en texto para conservar ceros iniciales. NULL solo en EFECTIVO.';

comment on column public.cuentas_bancarias.rut_titular is
  'RUT del titular como texto. NULL solo en EFECTIVO.';

comment on column public.cuentas_bancarias.correo is
  'Correo opcional de la cuenta. NULL o texto vacío se guardan como NULL.';

comment on column public.cuentas_bancarias.es_efectivo is
  'Marca la única cuenta especial EFECTIVO: siempre activa, sin datos bancarios y protegida frente a edición y eliminación.';

comment on column public.cuentas_bancarias."order" is
  'Posición manual dentro del catálogo. Se asigna con MAX("order") + 1 y solo cambia mediante reorder_cuenta_bancaria.';

-- Como máximo una fila puede ser EFECTIVO.
create unique index if not exists cuentas_bancarias_efectivo_unique
  on public.cuentas_bancarias (es_efectivo)
  where es_efectivo;

-- Normalización y validación antes de comprobar restricciones -------------------

create or replace function public.normalize_cuenta_bancaria_datos()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_nombre text;
  v_correo text;
begin
  v_nombre := pg_catalog.upper(pg_catalog.btrim(coalesce(new.nombre, '')));

  if v_nombre = '' then
    raise exception 'El nombre de la cuenta bancaria no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa un nombre con al menos un carácter distinto de espacios.';
  end if;

  if pg_catalog.char_length(v_nombre) > 120 then
    raise exception 'El nombre de la cuenta bancaria admite como máximo 120 caracteres.'
      using errcode = '23514';
  end if;

  new.nombre := v_nombre;
  new.banco := nullif(pg_catalog.btrim(new.banco), '');
  new.tipo_cuenta := nullif(pg_catalog.btrim(new.tipo_cuenta), '');
  new.numero_cuenta := nullif(pg_catalog.btrim(new.numero_cuenta), '');
  new.rut_titular := nullif(pg_catalog.btrim(new.rut_titular), '');
  new.nombre_titular := nullif(pg_catalog.btrim(new.nombre_titular), '');
  v_correo := nullif(pg_catalog.btrim(new.correo), '');
  new.correo := pg_catalog.lower(v_correo);

  if new.es_efectivo and new.activo is not true then
    raise exception 'La cuenta bancaria EFECTIVO debe permanecer activa.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.normalize_cuenta_bancaria_datos() is
  'Normaliza los datos de una cuenta bancaria: nombre UPPERCASE, textos sin espacios externos y correo en minúsculas.';

drop trigger if exists cuentas_bancarias_normalize_datos on public.cuentas_bancarias;
create trigger cuentas_bancarias_normalize_datos
  before insert or update on public.cuentas_bancarias
  for each row
  execute function public.normalize_cuenta_bancaria_datos();

revoke all on function public.normalize_cuenta_bancaria_datos() from public;
revoke all on function public.normalize_cuenta_bancaria_datos() from anon;

-- Asignación automática de la última posición ----------------------------------

create or replace function public.assign_cuentas_bancarias_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.cuentas_bancarias.order', 0)
  );

  select coalesce(max(c."order"), 0) + 1
    into new."order"
  from public.cuentas_bancarias c;

  return new;
end;
$$;

comment on function public.assign_cuentas_bancarias_order() is
  'Asigna MAX("order") + 1 a cada cuenta bancaria nueva, bajo un bloqueo transaccional.';

drop trigger if exists cuentas_bancarias_assign_order on public.cuentas_bancarias;
create trigger cuentas_bancarias_assign_order
  before insert on public.cuentas_bancarias
  for each row
  execute function public.assign_cuentas_bancarias_order();

revoke all on function public.assign_cuentas_bancarias_order() from public;
revoke all on function public.assign_cuentas_bancarias_order() from anon;

-- Fechas ------------------------------------------------------------------------

create or replace function public.set_cuentas_bancarias_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_cuentas_bancarias_timestamps() is
  'Mantiene created_at y updated_at de public.cuentas_bancarias.';

drop trigger if exists cuentas_bancarias_set_timestamps on public.cuentas_bancarias;
create trigger cuentas_bancarias_set_timestamps
  before insert or update on public.cuentas_bancarias
  for each row
  execute function public.set_cuentas_bancarias_timestamps();

revoke all on function public.set_cuentas_bancarias_timestamps() from public;
revoke all on function public.set_cuentas_bancarias_timestamps() from anon;

-- Protecciones de EFECTIVO -------------------------------------------------------

create or replace function public.guard_cuenta_bancaria_efectivo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.es_efectivo and exists (
      select 1 from public.cuentas_bancarias c where c.es_efectivo
    ) then
      raise exception 'Ya existe la cuenta bancaria EFECTIVO.'
        using errcode = '23505';
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.es_efectivo then
      raise exception 'La cuenta bancaria EFECTIVO no puede eliminarse.'
        using errcode = '23514';
    end if;

    return old;
  end if;

  -- UPDATE
  if old.es_efectivo then
    if new.nombre is distinct from old.nombre
      or new.banco is distinct from old.banco
      or new.tipo_cuenta is distinct from old.tipo_cuenta
      or new.numero_cuenta is distinct from old.numero_cuenta
      or new.rut_titular is distinct from old.rut_titular
      or new.nombre_titular is distinct from old.nombre_titular
      or new.correo is distinct from old.correo
      or new.activo is distinct from old.activo
      or new.es_efectivo is distinct from old.es_efectivo
      or new.id is distinct from old.id then
      raise exception 'La cuenta bancaria EFECTIVO no puede editarse; solo puede cambiarse su posición.'
        using errcode = '23514';
    end if;
  elsif new.es_efectivo then
    raise exception 'No se puede convertir una cuenta bancaria en EFECTIVO.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.guard_cuenta_bancaria_efectivo() is
  'Impide editar o eliminar la cuenta EFECTIVO y convertir otra cuenta en EFECTIVO; permite reordenarla.';

drop trigger if exists cuentas_bancarias_guard_efectivo on public.cuentas_bancarias;
create trigger cuentas_bancarias_guard_efectivo
  before insert or update or delete on public.cuentas_bancarias
  for each row
  execute function public.guard_cuenta_bancaria_efectivo();

revoke all on function public.guard_cuenta_bancaria_efectivo() from public;
revoke all on function public.guard_cuenta_bancaria_efectivo() from anon;

-- RPC de reordenamiento ---------------------------------------------------------

create or replace function public.reorder_cuenta_bancaria(p_cuenta_bancaria_id uuid, p_action text)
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
    raise exception 'No tienes permisos para reordenar cuentas bancarias.'
      using errcode = '42501';
  end if;

  if p_action not in ('up', 'down', 'first', 'last') then
    raise exception 'Acción de reordenamiento no válida.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('prismar-suite.public.cuentas_bancarias.order', 0)
  );

  select c."order"
    into v_current_order
  from public.cuentas_bancarias c
  where c.id = p_cuenta_bancaria_id;

  if v_current_order is null then
    raise exception 'La cuenta bancaria no existe.'
      using errcode = 'P0002';
  end if;

  if p_action = 'up' then
    select max(c."order") into v_target_order
    from public.cuentas_bancarias c
    where c."order" < v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.cuentas_bancarias set "order" = v_current_order where "order" = v_target_order;
    update public.cuentas_bancarias set "order" = v_target_order where id = p_cuenta_bancaria_id;
  elsif p_action = 'down' then
    select min(c."order") into v_target_order
    from public.cuentas_bancarias c
    where c."order" > v_current_order;

    if v_target_order is null then
      return;
    end if;

    update public.cuentas_bancarias set "order" = v_current_order where "order" = v_target_order;
    update public.cuentas_bancarias set "order" = v_target_order where id = p_cuenta_bancaria_id;
  elsif p_action = 'first' then
    select min(c."order") into v_target_order from public.cuentas_bancarias c;

    if v_target_order is null or v_current_order <= v_target_order then
      return;
    end if;

    update public.cuentas_bancarias set "order" = "order" + 1 where "order" < v_current_order;
    update public.cuentas_bancarias set "order" = v_target_order where id = p_cuenta_bancaria_id;
  else
    select max(c."order") into v_target_order from public.cuentas_bancarias c;

    if v_target_order is null or v_current_order >= v_target_order then
      return;
    end if;

    update public.cuentas_bancarias set "order" = "order" - 1 where "order" > v_current_order;
    update public.cuentas_bancarias set "order" = v_target_order where id = p_cuenta_bancaria_id;
  end if;
end;
$$;

comment on function public.reorder_cuenta_bancaria(uuid, text) is
  'Mueve una cuenta bancaria con las acciones up, down, first o last dentro de una transacción. EFECTIVO también puede reordenarse.';

revoke all on function public.reorder_cuenta_bancaria(uuid, text) from public;
revoke all on function public.reorder_cuenta_bancaria(uuid, text) from anon;
grant execute on function public.reorder_cuenta_bancaria(uuid, text) to authenticated;

-- Cuenta predeterminada EFECTIVO -------------------------------------------------

insert into public.cuentas_bancarias (nombre, activo, es_efectivo)
select 'EFECTIVO', true, true
where not exists (
  select 1
  from public.cuentas_bancarias c
  where c.nombre = 'EFECTIVO' or c.es_efectivo
);

do $$
begin
  if (select count(*) from public.cuentas_bancarias where es_efectivo) <> 1 then
    raise exception 'La migración no pudo dejar exactamente una cuenta bancaria EFECTIVO.';
  end if;
end;
$$;

-- RLS y privilegios de cuentas bancarias ---------------------------------------

alter table public.cuentas_bancarias enable row level security;

revoke all on public.cuentas_bancarias from public;
revoke all on public.cuentas_bancarias from anon;
revoke all on public.cuentas_bancarias from authenticated;
grant select, insert, update, delete on public.cuentas_bancarias to authenticated;

drop policy if exists "cuentas_bancarias_select_admins_managers" on public.cuentas_bancarias;
create policy "cuentas_bancarias_select_admins_managers"
  on public.cuentas_bancarias
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

drop policy if exists "cuentas_bancarias_insert_admins_managers" on public.cuentas_bancarias;
create policy "cuentas_bancarias_insert_admins_managers"
  on public.cuentas_bancarias
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

drop policy if exists "cuentas_bancarias_update_admins_managers" on public.cuentas_bancarias;
create policy "cuentas_bancarias_update_admins_managers"
  on public.cuentas_bancarias
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

drop policy if exists "cuentas_bancarias_delete_admins_managers" on public.cuentas_bancarias;
create policy "cuentas_bancarias_delete_admins_managers"
  on public.cuentas_bancarias
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

-- Pagos --------------------------------------------------------------------------

create table if not exists public.pagos (
  id uuid not null default gen_random_uuid(),
  pedido_id uuid not null,
  cuenta_bancaria_id uuid not null,
  monto numeric(12, 0) not null,
  fecha_pago date not null default ((now() at time zone 'America/Santiago')::date),
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint pagos_pkey primary key (id),
  constraint pagos_pedido_id_fkey
    foreign key (pedido_id) references public.pedidos (id) on delete restrict,
  constraint pagos_cuenta_bancaria_id_fkey
    foreign key (cuenta_bancaria_id) references public.cuentas_bancarias (id) on delete restrict,
  constraint pagos_created_by_fkey
    foreign key (created_by) references auth.users (id) on delete set null,
  constraint pagos_updated_by_fkey
    foreign key (updated_by) references auth.users (id) on delete set null,
  constraint pagos_monto_check check (monto > 0 and monto = trunc(monto))
);

comment on table public.pagos is
  'Movimientos de pago asociados a pedidos. Un pedido puede tener varios pagos; las eliminaciones son físicas y se ejecutan por las RPC de Pedidos.';

comment on column public.pagos.monto is
  'Importe del pago en pesos chilenos enteros y mayor que cero (numeric(12,0)).';

comment on column public.pagos.fecha_pago is
  'Fecha calendario del pago (DATE, sin hora). El valor predeterminado usa America/Santiago.';

comment on column public.pagos.cuenta_bancaria_id is
  'Cuenta bancaria que recibió el pago. ON DELETE RESTRICT: una cuenta con pagos registrados no puede eliminarse.';

comment on column public.pagos.pedido_id is
  'Pedido al que pertenece el pago. ON DELETE RESTRICT: un pedido con pagos registrados no puede eliminarse.';

-- Índices respaldados por las consultas reales -----------------------------------
-- pedido_id: integridad de la FK y listados completos del pedido.
-- cuenta_bancaria_id: integridad de la FK y comprobación de cuentas con pagos.

create index if not exists pagos_pedido_id_idx
  on public.pagos (pedido_id);

create index if not exists pagos_cuenta_bancaria_id_idx
  on public.pagos (cuenta_bancaria_id);

-- Triggers de fechas y protección de la identidad del pago ------------------------

create or replace function public.set_pagos_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_pagos_timestamps() is
  'Mantiene created_at y updated_at de public.pagos.';

drop trigger if exists pagos_set_timestamps on public.pagos;
create trigger pagos_set_timestamps
  before insert or update on public.pagos
  for each row
  execute function public.set_pagos_timestamps();

revoke all on function public.set_pagos_timestamps() from public;
revoke all on function public.set_pagos_timestamps() from anon;

create or replace function public.guard_pagos_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pedido_id is distinct from old.pedido_id then
    raise exception 'Un pago no puede cambiar de pedido.'
      using errcode = '22023';
  end if;

  if new.id is distinct from old.id then
    raise exception 'El identificador de un pago no puede modificarse.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.guard_pagos_update() is
  'Protege la identidad de un pago: impide cambiar de pedido o de identificador.';

drop trigger if exists pagos_guard_update on public.pagos;
create trigger pagos_guard_update
  before update on public.pagos
  for each row
  execute function public.guard_pagos_update();

revoke all on function public.guard_pagos_update() from public;
revoke all on function public.guard_pagos_update() from anon;

drop trigger if exists pagos_prevent_delete on public.pagos;
drop function if exists public.prevent_pagos_delete();

-- Integridad financiera diferida ---------------------------------------------------
-- El total oficial del pedido es SUM(precio × cantidad) de pedido_items y el total
-- abonado es SUM(monto) de todos los pagos registrados del pedido. Esta comprobación
-- diferida respalda el invariante aunque otra operación directa cambie el total
-- o los pagos.

create or replace function public.assert_pedido_pagos_integridad(p_pedido_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_total numeric;
  v_abonado numeric;
begin
  if p_pedido_id is null then
    return;
  end if;

  if not exists (select 1 from public.pedidos p where p.id = p_pedido_id) then
    return;
  end if;

  select coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)
    into v_total
  from public.pedido_items i
  where i.pedido_id = p_pedido_id;

  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_abonado
  from public.pagos pa
  where pa.pedido_id = p_pedido_id;

  if v_abonado > v_total then
    raise exception 'El total abonado no puede superar el total del pedido.'
      using errcode = '23514',
            hint = 'Ajusta los pagos o el total del pedido antes de guardar.';
  end if;

  if v_abonado < 0 then
    raise exception 'El total abonado no puede ser negativo.'
      using errcode = '23514';
  end if;
end;
$$;

comment on function public.assert_pedido_pagos_integridad(uuid) is
  'Verifica que el total abonado (SUM de los pagos registrados) no supere el total oficial del pedido.';

create or replace function public.check_pedido_pagos_integridad()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pedido_id uuid;
begin
  if tg_table_name = 'pagos' then
    if tg_op = 'DELETE' then
      v_pedido_id := old.pedido_id;
    else
      v_pedido_id := new.pedido_id;
    end if;
  elsif tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;
  end if;

  perform public.assert_pedido_pagos_integridad(v_pedido_id);
  return null;
end;
$$;

comment on function public.check_pedido_pagos_integridad() is
  'Constraint trigger diferido sobre pagos y pedido_items: mantiene el saldo no negativo del pedido.';

drop trigger if exists pagos_integridad on public.pagos;
create constraint trigger pagos_integridad
  after insert or update on public.pagos
  deferrable initially deferred
  for each row
  execute function public.check_pedido_pagos_integridad();

drop trigger if exists pedido_items_pagos_integridad on public.pedido_items;
create constraint trigger pedido_items_pagos_integridad
  after insert or update or delete on public.pedido_items
  deferrable initially deferred
  for each row
  execute function public.check_pedido_pagos_integridad();

revoke all on function public.assert_pedido_pagos_integridad(uuid) from public;
revoke all on function public.assert_pedido_pagos_integridad(uuid) from anon;
grant execute on function public.assert_pedido_pagos_integridad(uuid) to authenticated;

revoke all on function public.check_pedido_pagos_integridad() from public;
revoke all on function public.check_pedido_pagos_integridad() from anon;

-- Payload de pagos ----------------------------------------------------------------
-- Valida y tipa las operaciones de pago recibidas por las RPC sin SQL dinámico:
--
--   * { op: 'insert', cuenta_bancaria_id, monto, fecha_pago }
--   * { op: 'update', id, cuenta_bancaria_id, monto, fecha_pago }
--
-- Las eliminaciones físicas no viajan dentro de p_pagos: se indican aparte con
-- p_pagos_eliminar_ids en update_pedido_with_items y update_pedido_pagos.
-- Una lista vacía es válida (pedido sin pagos). Las operaciones sobre pagos
-- existentes solo se permiten al editar un pedido o al administrar sus pagos.

create or replace function public.pagos_payload(p_pagos jsonb, p_permitir_existentes boolean)
returns table (
  op text,
  pago_id uuid,
  cuenta_bancaria_id uuid,
  monto numeric,
  fecha_pago date
)
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_claves text[];
  v_op text;
  v_pago_id uuid;
  v_cuenta_id uuid;
  v_monto numeric;
  v_fecha date;
  v_ops text[] := '{}';
  v_pago_ids uuid[] := '{}';
  v_cuenta_ids uuid[] := '{}';
  v_montos numeric[] := '{}';
  v_fechas date[] := '{}';
  v_total integer;
  v_indice integer;
  v_uuid_pattern constant text :=
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if p_pagos is null or pg_catalog.jsonb_typeof(p_pagos) <> 'array' then
    raise exception 'Los pagos del pedido deben enviarse como un array JSON.'
      using errcode = '22023';
  end if;

  v_total := pg_catalog.jsonb_array_length(p_pagos);

  if v_total > 200 then
    raise exception 'Un pedido admite como máximo 200 pagos.'
      using errcode = '23514';
  end if;

  for v_item in
    select elemento.value
    from pg_catalog.jsonb_array_elements(p_pagos) as elemento(value)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada pago del pedido debe ser un objeto JSON.'
        using errcode = '22023';
    end if;

    select pg_catalog.array_agg(t.clave)::text[]
      into v_claves
    from pg_catalog.jsonb_object_keys(v_item) as t(clave);

    if exists (
      select 1
      from pg_catalog.unnest(v_claves) as t(clave)
      where t.clave not in ('op', 'id', 'cuenta_bancaria_id', 'monto', 'fecha_pago')
    ) then
      raise exception 'El pago contiene campos no permitidos.'
        using errcode = '22023';
    end if;

    v_op := v_item ->> 'op';

    if v_op is null or v_op not in ('insert', 'update') then
      raise exception 'Cada pago debe indicar una operación válida (insert o update).'
        using errcode = '22023';
    end if;

    if not p_permitir_existentes and v_op <> 'insert' then
      raise exception 'Al crear un pedido solo se pueden registrar pagos nuevos.'
        using errcode = '22023';
    end if;

    if v_op = 'update' then
      if not (v_item ? 'id')
        or pg_catalog.jsonb_typeof(v_item -> 'id') <> 'string'
        or (v_item ->> 'id') !~ v_uuid_pattern then
        raise exception 'La edición de un pago requiere un identificador válido.'
          using errcode = '22023';
      end if;

      v_pago_id := (v_item ->> 'id')::uuid;
    else
      if v_item ? 'id' and pg_catalog.jsonb_typeof(v_item -> 'id') <> 'null' then
        raise exception 'Un pago nuevo no debe incluir identificador.'
          using errcode = '22023';
      end if;

      v_pago_id := null;
    end if;

    if not (v_item ? 'cuenta_bancaria_id')
      or pg_catalog.jsonb_typeof(v_item -> 'cuenta_bancaria_id') <> 'string'
      or (v_item ->> 'cuenta_bancaria_id') !~ v_uuid_pattern then
      raise exception 'Cada pago requiere una cuenta bancaria válida.'
        using errcode = '22023';
    end if;

    v_cuenta_id := (v_item ->> 'cuenta_bancaria_id')::uuid;

    if not (v_item ? 'monto')
      or pg_catalog.jsonb_typeof(v_item -> 'monto') <> 'number' then
      raise exception 'Cada pago requiere un monto numérico.'
        using errcode = '22023';
    end if;

    v_monto := (v_item ->> 'monto')::numeric;

    if v_monto is null or v_monto <= 0 then
      raise exception 'El monto del pago debe ser mayor que cero.'
        using errcode = '23514';
    end if;

    if v_monto <> pg_catalog.trunc(v_monto) then
      raise exception 'El monto del pago debe expresarse en pesos enteros.'
        using errcode = '23514';
    end if;

    if v_monto > 999999999999 then
      raise exception 'El monto del pago supera el máximo permitido.'
        using errcode = '23514';
    end if;

    if not (v_item ? 'fecha_pago')
      or pg_catalog.jsonb_typeof(v_item -> 'fecha_pago') <> 'string'
      or (v_item ->> 'fecha_pago') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Cada pago requiere una fecha válida (YYYY-MM-DD).'
        using errcode = '22023';
    end if;

    v_fecha := (v_item ->> 'fecha_pago')::date;

    if v_pago_id is not null
      and pg_catalog.array_position(v_pago_ids, v_pago_id) is not null then
      raise exception 'El pago está repetido en la solicitud.'
        using errcode = '22023';
    end if;

    v_ops := pg_catalog.array_append(v_ops, v_op);
    v_pago_ids := pg_catalog.array_append(v_pago_ids, v_pago_id);
    v_cuenta_ids := pg_catalog.array_append(v_cuenta_ids, v_cuenta_id);
    v_montos := pg_catalog.array_append(v_montos, v_monto);
    v_fechas := pg_catalog.array_append(v_fechas, v_fecha);
  end loop;

  for v_indice in 1 .. v_total loop
    op := v_ops[v_indice];
    pago_id := v_pago_ids[v_indice];
    cuenta_bancaria_id := v_cuenta_ids[v_indice];
    monto := v_montos[v_indice];
    fecha_pago := v_fechas[v_indice];
    return next;
  end loop;
end;
$$;

comment on function public.pagos_payload(jsonb, boolean) is
  'Valida y tipa las operaciones de pago: inserts y updates con campos permitidos, montos enteros positivos y fechas calendario.';

revoke all on function public.pagos_payload(jsonb, boolean) from public;
revoke all on function public.pagos_payload(jsonb, boolean) from anon;
revoke all on function public.pagos_payload(jsonb, boolean) from authenticated;

-- Firmas anteriores de las RPC de Pedidos ------------------------------------------
-- Se retiran las versiones sin pagos para que no exista un camino que omita la
-- validación financiera. Los consumidores se actualizan a las firmas nuevas.

drop function if exists public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb);
drop function if exists public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb);
drop function if exists public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb);

-- RPC: crear pedido con sus productos y pagos (una sola transacción) ---------------

create or replace function public.create_pedido_with_items(
  p_nombre_cliente text,
  p_telefono_cliente text,
  p_fecha_entrega date,
  p_empresa_id uuid,
  p_entregado boolean,
  p_items jsonb,
  p_pagos jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_nombre text;
  v_telefono text;
  v_pedido_id uuid;
  v_item record;
  v_catalogo record;
  v_entregado boolean := coalesce(p_entregado, false);
  v_total numeric;
  v_abonado numeric := 0;
  v_pago record;
  v_cuenta_activa boolean;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para crear pedidos.'
      using errcode = '42501';
  end if;

  v_nombre := public.validate_pedido_nombre_cliente(p_nombre_cliente);
  v_telefono := public.validate_pedido_telefono(p_telefono_cliente);

  if p_fecha_entrega is null then
    raise exception 'La fecha de entrega es obligatoria.'
      using errcode = '23514';
  end if;

  if p_empresa_id is not null
    and not exists (select 1 from public.empresas e where e.id = p_empresa_id) then
    raise exception 'La empresa seleccionada ya no existe.'
      using errcode = '23503';
  end if;

  -- Valida todo el payload antes de escribir. Un error aborta la transacción completa.
  perform pg_catalog.count(*)
  from public.pedido_items_payload(p_items, false) as payload;

  perform pg_catalog.count(*)
  from public.pagos_payload(p_pagos, false) as payload;

  insert into public.pedidos (nombre_cliente, telefono_cliente, fecha_entrega, empresa_id)
  values (v_nombre, v_telefono, p_fecha_entrega, p_empresa_id)
  returning id into v_pedido_id;

  for v_item in
    select payload.producto_id, payload.variante_id, payload.medidas,
           payload.precio, payload.cantidad, payload.completo
    from public.pedido_items_payload(p_items, false) as payload
  loop
    select c.nombre, c.tipo_prenda, c.empresa, c.talla
      into v_catalogo
    from public.pedido_item_catalogo(v_item.producto_id, v_item.variante_id) as c;

    if not found then
      raise exception 'El producto o la talla seleccionada ya no está disponible.'
        using errcode = '23514',
              hint = 'Actualiza el catálogo y vuelve a seleccionar el producto.';
    end if;

    insert into public.pedido_items (
      pedido_id,
      nombre,
      tipo_prenda,
      medidas,
      empresa,
      talla,
      precio,
      cantidad,
      completo
    )
    values (
      v_pedido_id,
      v_catalogo.nombre,
      v_catalogo.tipo_prenda,
      coalesce(v_item.medidas, '{}'::jsonb),
      v_catalogo.empresa,
      v_catalogo.talla,
      v_item.precio,
      coalesce(v_item.cantidad, 1),
      coalesce(v_item.completo, false)
    );
  end loop;

  if v_entregado then
    if exists (
      select 1
      from public.pedido_items i
      where i.pedido_id = v_pedido_id
        and i.completo = false
    ) then
      raise exception 'No se puede entregar un pedido con productos incompletos.'
        using errcode = '23514';
    end if;

    update public.pedidos
       set entregado = true
     where id = v_pedido_id;
  end if;

  -- Total oficial desde PostgreSQL y validación del saldo de los pagos nuevos.
  select coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)
    into v_total
  from public.pedido_items i
  where i.pedido_id = v_pedido_id;

  for v_pago in
    select payload.cuenta_bancaria_id, payload.monto, payload.fecha_pago
    from public.pagos_payload(p_pagos, false) as payload
  loop
    select c.activo
      into v_cuenta_activa
    from public.cuentas_bancarias c
    where c.id = v_pago.cuenta_bancaria_id;

    if not found then
      raise exception 'La cuenta bancaria seleccionada ya no existe.'
        using errcode = '23503';
    end if;

    if v_cuenta_activa is not true then
      raise exception 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
        using errcode = '23514';
    end if;

    v_abonado := v_abonado + v_pago.monto;

    if v_abonado > v_total then
      raise exception 'El total abonado no puede superar el total del pedido.'
        using errcode = '23514',
              hint = 'Ajusta los pagos antes de guardar el pedido.';
    end if;

    insert into public.pagos (
      pedido_id,
      cuenta_bancaria_id,
      monto,
      fecha_pago,
      created_by,
      updated_by
    )
    values (
      v_pedido_id,
      v_pago.cuenta_bancaria_id,
      v_pago.monto,
      v_pago.fecha_pago,
      auth.uid(),
      auth.uid()
    );
  end loop;

  return v_pedido_id;
end;
$$;

comment on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb) is
  'Crea un pedido, sus líneas y sus pagos en una sola transacción, validando cuentas activas y saldo pendiente.';

revoke all on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb) from public;
revoke all on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb) from anon;
grant execute on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb, jsonb) to authenticated;

-- RPC: actualizar pedido, productos y pagos (una sola transacción) -----------------
-- Bloquea la fila del pedido con FOR UPDATE, recalcula el total oficial y el total
-- abonado dentro de la misma transacción y aplica solo las operaciones de pago
-- indicadas: los pagos omitidos permanecen intactos. Los pagos indicados en
-- p_pagos_eliminar_ids se eliminan físicamente mediante DELETE.

create or replace function public.update_pedido_with_items(
  p_pedido_id uuid,
  p_nombre_cliente text,
  p_telefono_cliente text,
  p_fecha_entrega date,
  p_empresa_id uuid,
  p_entregado boolean,
  p_items jsonb,
  p_pagos jsonb,
  p_pagos_eliminar_ids uuid[] default '{}'::uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_nombre text;
  v_telefono text;
  v_entregado_actual boolean;
  v_entregado boolean := coalesce(p_entregado, false);
  v_item_ids uuid[];
  v_item record;
  v_catalogo record;
  v_actualizada uuid;
  v_pago_ids_existentes uuid[];
  v_pagos_eliminar uuid[] := '{}';
  v_eliminar_id uuid;
  v_eliminados integer;
  v_pago record;
  v_pago_actual_monto numeric;
  v_pago_actual_cuenta uuid;
  v_cuenta_activa boolean;
  v_total numeric;
  v_abonado numeric;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para actualizar pedidos.'
      using errcode = '42501';
  end if;

  select p.entregado into v_entregado_actual
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  if v_entregado_actual then
    raise exception 'Un pedido entregado ya no puede modificarse; solo puede desactivarse o reactivarse.'
      using errcode = '23514';
  end if;

  v_nombre := public.validate_pedido_nombre_cliente(p_nombre_cliente);
  v_telefono := public.validate_pedido_telefono(p_telefono_cliente);

  if p_fecha_entrega is null then
    raise exception 'La fecha de entrega es obligatoria.'
      using errcode = '23514';
  end if;

  if p_empresa_id is not null
    and not exists (select 1 from public.empresas e where e.id = p_empresa_id) then
    raise exception 'La empresa seleccionada ya no existe.'
      using errcode = '23503';
  end if;

  select coalesce(
    pg_catalog.array_agg(payload.item_id) filter (where payload.item_id is not null),
    '{}'
  )
    into v_item_ids
  from public.pedido_items_payload(p_items, true) as payload;

  if exists (
    select 1
    from pg_catalog.unnest(v_item_ids) as t(item_id)
    where not exists (
      select 1
      from public.pedido_items i
      where i.id = t.item_id
        and i.pedido_id = p_pedido_id
    )
  ) then
    raise exception 'Una de las líneas no pertenece a este pedido.'
      using errcode = '22023';
  end if;

  -- Pagos: valida el payload y que los pagos existentes pertenezcan al pedido.
  perform pg_catalog.count(*)
  from public.pagos_payload(p_pagos, true) as payload;

  select coalesce(
    pg_catalog.array_agg(payload.pago_id) filter (where payload.pago_id is not null),
    '{}'
  )
    into v_pago_ids_existentes
  from public.pagos_payload(p_pagos, true) as payload;

  if exists (
    select 1
    from pg_catalog.unnest(v_pago_ids_existentes) as t(pago_id)
    where not exists (
      select 1
      from public.pagos p
      where p.id = t.pago_id
        and p.pedido_id = p_pedido_id
    )
  ) then
    raise exception 'Uno de los pagos no pertenece a este pedido.'
      using errcode = '22023';
  end if;

  -- Eliminaciones físicas: lista explícita de UUID, sin duplicados, todos del pedido.
  if p_pagos_eliminar_ids is not null then
    if exists (
      select 1
      from pg_catalog.unnest(p_pagos_eliminar_ids) as t(pago_id)
      where t.pago_id is null
    ) then
      raise exception 'La lista de pagos a eliminar contiene identificadores no válidos.'
        using errcode = '22023';
    end if;

    if pg_catalog.array_length(p_pagos_eliminar_ids, 1) is not null
      and pg_catalog.array_length(p_pagos_eliminar_ids, 1) <> (
        select pg_catalog.count(distinct t.pago_id)::integer
        from pg_catalog.unnest(p_pagos_eliminar_ids) as t(pago_id)
      ) then
      raise exception 'Un pago a eliminar está repetido en la solicitud.'
        using errcode = '22023';
    end if;

    v_pagos_eliminar := p_pagos_eliminar_ids;
  end if;

  if exists (
    select 1
    from pg_catalog.unnest(v_pagos_eliminar) as t(pago_id)
    where not exists (
      select 1
      from public.pagos p
      where p.id = t.pago_id
        and p.pedido_id = p_pedido_id
    )
  ) then
    raise exception 'Uno de los pagos a eliminar no existe o no pertenece a este pedido.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.unnest(v_pago_ids_existentes) as t(pago_id)
    where t.pago_id = any (v_pagos_eliminar)
  ) then
    raise exception 'Un pago no puede modificarse y eliminarse en la misma solicitud.'
      using errcode = '22023';
  end if;

  -- Quita las líneas omitidas. Los estados y valores de las conservadas no se
  -- tocan salvo que el payload los modifique expresamente.
  delete from public.pedido_items i
  where i.pedido_id = p_pedido_id
    and not (i.id = any (v_item_ids));

  for v_item in
    select payload.item_id, payload.producto_id, payload.variante_id,
           payload.medidas, payload.precio, payload.cantidad, payload.completo
    from public.pedido_items_payload(p_items, true) as payload
  loop
    if v_item.item_id is null then
      select c.nombre, c.tipo_prenda, c.empresa, c.talla
        into v_catalogo
      from public.pedido_item_catalogo(v_item.producto_id, v_item.variante_id) as c;

      if not found then
        raise exception 'El producto o la talla seleccionada ya no está disponible.'
          using errcode = '23514',
                hint = 'Actualiza el catálogo y vuelve a seleccionar el producto.';
      end if;

      insert into public.pedido_items (
        pedido_id,
        nombre,
        tipo_prenda,
        medidas,
        empresa,
        talla,
        precio,
        cantidad,
        completo
      )
      values (
        p_pedido_id,
        v_catalogo.nombre,
        v_catalogo.tipo_prenda,
        coalesce(v_item.medidas, '{}'::jsonb),
        v_catalogo.empresa,
        v_catalogo.talla,
        v_item.precio,
        coalesce(v_item.cantidad, 1),
        coalesce(v_item.completo, false)
      );
    else
      v_actualizada := null;

      update public.pedido_items i
         set medidas = coalesce(v_item.medidas, i.medidas),
             precio = v_item.precio,
             cantidad = coalesce(v_item.cantidad, i.cantidad),
             completo = coalesce(v_item.completo, i.completo)
       where i.id = v_item.item_id
         and i.pedido_id = p_pedido_id
       returning i.id into v_actualizada;

      if v_actualizada is null then
        raise exception 'Una de las líneas no pertenece a este pedido.'
          using errcode = '22023';
      end if;
    end if;
  end loop;

  if not exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
  ) then
    raise exception 'El pedido debe conservar al menos un producto.'
      using errcode = '23514';
  end if;

  if v_entregado and exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
      and i.completo = false
  ) then
    raise exception 'No se puede entregar un pedido con productos incompletos.'
      using errcode = '23514';
  end if;

  -- Total oficial del pedido recalculado desde PostgreSQL.
  select coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)
    into v_total
  from public.pedido_items i
  where i.pedido_id = p_pedido_id;

  -- Total abonado actual y saldo resultante después de todas las operaciones.
  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_abonado
  from public.pagos pa
  where pa.pedido_id = p_pedido_id;

  for v_pago in
    select payload.op, payload.pago_id, payload.cuenta_bancaria_id,
           payload.monto, payload.fecha_pago
    from public.pagos_payload(p_pagos, true) as payload
  loop
    if v_pago.op = 'insert' then
      select c.activo
        into v_cuenta_activa
      from public.cuentas_bancarias c
      where c.id = v_pago.cuenta_bancaria_id;

      if not found then
        raise exception 'La cuenta bancaria seleccionada ya no existe.'
          using errcode = '23503';
      end if;

      if v_cuenta_activa is not true then
        raise exception 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
          using errcode = '23514';
      end if;

      v_abonado := v_abonado + v_pago.monto;
    elsif v_pago.op = 'update' then
      select p.monto, p.cuenta_bancaria_id
        into v_pago_actual_monto, v_pago_actual_cuenta
      from public.pagos p
      where p.id = v_pago.pago_id
        and p.pedido_id = p_pedido_id;

      if not found then
        raise exception 'Uno de los pagos no pertenece a este pedido.'
          using errcode = '22023';
      end if;

      -- La cuenta actual puede estar inactiva; cambiarla exige una cuenta activa.
      if v_pago.cuenta_bancaria_id is distinct from v_pago_actual_cuenta then
        select c.activo
          into v_cuenta_activa
        from public.cuentas_bancarias c
        where c.id = v_pago.cuenta_bancaria_id;

        if not found then
          raise exception 'La cuenta bancaria seleccionada ya no existe.'
            using errcode = '23503';
        end if;

        if v_cuenta_activa is not true then
          raise exception 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
            using errcode = '23514';
        end if;
      end if;

      v_abonado := v_abonado - v_pago_actual_monto + v_pago.monto;
    end if;
  end loop;

  -- Los pagos eliminados físicamente descuentan su monto del total abonado.
  for v_eliminar_id in
    select t.pago_id
    from pg_catalog.unnest(v_pagos_eliminar) as t(pago_id)
  loop
    select p.monto
      into v_pago_actual_monto
    from public.pagos p
    where p.id = v_eliminar_id
      and p.pedido_id = p_pedido_id;

    if not found then
      raise exception 'Uno de los pagos a eliminar no existe o no pertenece a este pedido.'
        using errcode = '22023';
    end if;

    v_abonado := v_abonado - v_pago_actual_monto;
  end loop;

  if v_abonado < 0 then
    raise exception 'El total abonado no puede ser negativo.'
      using errcode = '23514';
  end if;

  if v_abonado > v_total then
    raise exception 'El total abonado no puede superar el total del pedido.'
      using errcode = '23514',
            hint = 'Si el total del pedido baja, ajusta los pagos antes de guardar.';
  end if;

  -- Aplica las operaciones de pago: altas y ediciones.
  for v_pago in
    select payload.op, payload.pago_id, payload.cuenta_bancaria_id,
           payload.monto, payload.fecha_pago
    from public.pagos_payload(p_pagos, true) as payload
  loop
    if v_pago.op = 'insert' then
      insert into public.pagos (
        pedido_id,
        cuenta_bancaria_id,
        monto,
        fecha_pago,
        created_by,
        updated_by
      )
      values (
        p_pedido_id,
        v_pago.cuenta_bancaria_id,
        v_pago.monto,
        v_pago.fecha_pago,
        auth.uid(),
        auth.uid()
      );
    elsif v_pago.op = 'update' then
      update public.pagos p
         set cuenta_bancaria_id = v_pago.cuenta_bancaria_id,
             monto = v_pago.monto,
             fecha_pago = v_pago.fecha_pago,
             updated_by = auth.uid()
       where p.id = v_pago.pago_id
         and p.pedido_id = p_pedido_id;

      if not found then
        raise exception 'Uno de los pagos no pertenece a este pedido.'
          using errcode = '22023';
      end if;
    end if;
  end loop;

  -- Eliminación física de los pagos indicados, dentro de la misma transacción.
  if pg_catalog.array_length(v_pagos_eliminar, 1) is not null then
    delete from public.pagos p
    where p.id = any (v_pagos_eliminar)
      and p.pedido_id = p_pedido_id;

    get diagnostics v_eliminados = row_count;

    if v_eliminados <> pg_catalog.array_length(v_pagos_eliminar, 1) then
      raise exception 'No se pudieron eliminar todos los pagos solicitados.'
        using errcode = '22023';
    end if;
  end if;

  update public.pedidos p
     set nombre_cliente = v_nombre,
         telefono_cliente = v_telefono,
         fecha_entrega = p_fecha_entrega,
         empresa_id = p_empresa_id,
         entregado = v_entregado
   where p.id = p_pedido_id;
end;
$$;

comment on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb, uuid[]) is
  'Actualiza un pedido, sincroniza sus líneas, aplica altas y ediciones de pagos y elimina físicamente los pagos indicados en p_pagos_eliminar_ids en una sola transacción, validando el saldo pendiente.';

revoke all on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb, uuid[]) from public;
revoke all on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb, uuid[]) from anon;
grant execute on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb, uuid[]) to authenticated;

-- RPC: administrar solo los pagos de un pedido -------------------------------------
-- Equivale a la migración 20261215000100_pedido_entregado_pagos.sql. Opera
-- exclusivamente sobre public.pagos (altas, ediciones y eliminaciones físicas)
-- sin modificar public.pedidos ni public.pedido_items, por lo que sigue
-- disponible aunque el pedido esté entregado.
-- Bloquea la fila del pedido con FOR UPDATE, valida pertenencia, cuentas
-- activas y que el total abonado no supere el total oficial del pedido.

create or replace function public.update_pedido_pagos(
  p_pedido_id uuid,
  p_pagos jsonb,
  p_pagos_eliminar_ids uuid[] default '{}'::uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_pedido_id uuid;
  v_pago_ids_existentes uuid[];
  v_pagos_eliminar uuid[] := '{}';
  v_eliminar_id uuid;
  v_eliminados integer;
  v_pago record;
  v_pago_actual_monto numeric;
  v_pago_actual_cuenta uuid;
  v_cuenta_activa boolean;
  v_total numeric;
  v_abonado numeric;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para actualizar pagos de pedidos.'
      using errcode = '42501';
  end if;

  -- Bloquea la fila del pedido para serializar operaciones concurrentes sobre
  -- sus pagos y el cálculo del saldo pendiente.
  select p.id into v_pedido_id
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  -- Pagos: valida el payload y que los pagos existentes pertenezcan al pedido.
  perform pg_catalog.count(*)
  from public.pagos_payload(p_pagos, true) as payload;

  select coalesce(
    pg_catalog.array_agg(payload.pago_id) filter (where payload.pago_id is not null),
    '{}'
  )
    into v_pago_ids_existentes
  from public.pagos_payload(p_pagos, true) as payload;

  if exists (
    select 1
    from pg_catalog.unnest(v_pago_ids_existentes) as t(pago_id)
    where not exists (
      select 1
      from public.pagos p
      where p.id = t.pago_id
        and p.pedido_id = p_pedido_id
    )
  ) then
    raise exception 'Uno de los pagos no pertenece a este pedido.'
      using errcode = '22023';
  end if;

  -- Eliminaciones físicas: lista explícita de UUID, sin duplicados, todos del pedido.
  if p_pagos_eliminar_ids is not null then
    if exists (
      select 1
      from pg_catalog.unnest(p_pagos_eliminar_ids) as t(pago_id)
      where t.pago_id is null
    ) then
      raise exception 'La lista de pagos a eliminar contiene identificadores no válidos.'
        using errcode = '22023';
    end if;

    if pg_catalog.array_length(p_pagos_eliminar_ids, 1) is not null
      and pg_catalog.array_length(p_pagos_eliminar_ids, 1) <> (
        select pg_catalog.count(distinct t.pago_id)::integer
        from pg_catalog.unnest(p_pagos_eliminar_ids) as t(pago_id)
      ) then
      raise exception 'Un pago a eliminar está repetido en la solicitud.'
        using errcode = '22023';
    end if;

    v_pagos_eliminar := p_pagos_eliminar_ids;
  end if;

  if exists (
    select 1
    from pg_catalog.unnest(v_pagos_eliminar) as t(pago_id)
    where not exists (
      select 1
      from public.pagos p
      where p.id = t.pago_id
        and p.pedido_id = p_pedido_id
    )
  ) then
    raise exception 'Uno de los pagos a eliminar no existe o no pertenece a este pedido.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.unnest(v_pago_ids_existentes) as t(pago_id)
    where t.pago_id = any (v_pagos_eliminar)
  ) then
    raise exception 'Un pago no puede modificarse y eliminarse en la misma solicitud.'
      using errcode = '22023';
  end if;

  -- Total oficial del pedido calculado desde PostgreSQL.
  select coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)
    into v_total
  from public.pedido_items i
  where i.pedido_id = p_pedido_id;

  -- Total abonado actual y saldo resultante después de todas las operaciones.
  select coalesce(pg_catalog.sum(pa.monto), 0)
    into v_abonado
  from public.pagos pa
  where pa.pedido_id = p_pedido_id;

  for v_pago in
    select payload.op, payload.pago_id, payload.cuenta_bancaria_id,
           payload.monto, payload.fecha_pago
    from public.pagos_payload(p_pagos, true) as payload
  loop
    if v_pago.op = 'insert' then
      select c.activo
        into v_cuenta_activa
      from public.cuentas_bancarias c
      where c.id = v_pago.cuenta_bancaria_id;

      if not found then
        raise exception 'La cuenta bancaria seleccionada ya no existe.'
          using errcode = '23503';
      end if;

      if v_cuenta_activa is not true then
        raise exception 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
          using errcode = '23514';
      end if;

      v_abonado := v_abonado + v_pago.monto;
    elsif v_pago.op = 'update' then
      select p.monto, p.cuenta_bancaria_id
        into v_pago_actual_monto, v_pago_actual_cuenta
      from public.pagos p
      where p.id = v_pago.pago_id
        and p.pedido_id = p_pedido_id;

      if not found then
        raise exception 'Uno de los pagos no pertenece a este pedido.'
          using errcode = '22023';
      end if;

      -- La cuenta actual puede estar inactiva; cambiarla exige una cuenta activa.
      if v_pago.cuenta_bancaria_id is distinct from v_pago_actual_cuenta then
        select c.activo
          into v_cuenta_activa
        from public.cuentas_bancarias c
        where c.id = v_pago.cuenta_bancaria_id;

        if not found then
          raise exception 'La cuenta bancaria seleccionada ya no existe.'
            using errcode = '23503';
        end if;

        if v_cuenta_activa is not true then
          raise exception 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
            using errcode = '23514';
        end if;
      end if;

      v_abonado := v_abonado - v_pago_actual_monto + v_pago.monto;
    end if;
  end loop;

  -- Los pagos eliminados físicamente descuentan su monto del total abonado.
  for v_eliminar_id in
    select t.pago_id
    from pg_catalog.unnest(v_pagos_eliminar) as t(pago_id)
  loop
    select p.monto
      into v_pago_actual_monto
    from public.pagos p
    where p.id = v_eliminar_id
      and p.pedido_id = p_pedido_id;

    if not found then
      raise exception 'Uno de los pagos a eliminar no existe o no pertenece a este pedido.'
        using errcode = '22023';
    end if;

    v_abonado := v_abonado - v_pago_actual_monto;
  end loop;

  if v_abonado < 0 then
    raise exception 'El total abonado no puede ser negativo.'
      using errcode = '23514';
  end if;

  if v_abonado > v_total then
    raise exception 'El total abonado no puede superar el total del pedido.'
      using errcode = '23514',
            hint = 'Ajusta el monto del pago al saldo pendiente antes de guardar.';
  end if;

  -- Aplica las operaciones de pago: altas y ediciones.
  for v_pago in
    select payload.op, payload.pago_id, payload.cuenta_bancaria_id,
           payload.monto, payload.fecha_pago
    from public.pagos_payload(p_pagos, true) as payload
  loop
    if v_pago.op = 'insert' then
      insert into public.pagos (
        pedido_id,
        cuenta_bancaria_id,
        monto,
        fecha_pago,
        created_by,
        updated_by
      )
      values (
        p_pedido_id,
        v_pago.cuenta_bancaria_id,
        v_pago.monto,
        v_pago.fecha_pago,
        auth.uid(),
        auth.uid()
      );
    elsif v_pago.op = 'update' then
      update public.pagos p
         set cuenta_bancaria_id = v_pago.cuenta_bancaria_id,
             monto = v_pago.monto,
             fecha_pago = v_pago.fecha_pago,
             updated_by = auth.uid()
       where p.id = v_pago.pago_id
         and p.pedido_id = p_pedido_id;

      if not found then
        raise exception 'Uno de los pagos no pertenece a este pedido.'
          using errcode = '22023';
      end if;
    end if;
  end loop;

  -- Eliminación física de los pagos indicados, dentro de la misma transacción.
  if pg_catalog.array_length(v_pagos_eliminar, 1) is not null then
    delete from public.pagos p
    where p.id = any (v_pagos_eliminar)
      and p.pedido_id = p_pedido_id;

    get diagnostics v_eliminados = row_count;

    if v_eliminados <> pg_catalog.array_length(v_pagos_eliminar, 1) then
      raise exception 'No se pudieron eliminar todos los pagos solicitados.'
        using errcode = '22023';
    end if;
  end if;
end;
$$;

comment on function public.update_pedido_pagos(uuid, jsonb, uuid[]) is
  'Administra solo los pagos de un pedido (altas, ediciones y eliminaciones físicas) en una sola transacción. No modifica pedidos ni pedido_items, por lo que sigue disponible para pedidos entregados.';

revoke all on function public.update_pedido_pagos(uuid, jsonb, uuid[]) from public;
revoke all on function public.update_pedido_pagos(uuid, jsonb, uuid[]) from anon;
grant execute on function public.update_pedido_pagos(uuid, jsonb, uuid[]) to authenticated;

-- RPC de consulta: cuentas con pagos asociados ------------------------------------
-- Devuelve las cuentas que tienen pagos registrados para deshabilitar su
-- eliminación sin consultas N+1. La FK ON DELETE RESTRICT es la protección
-- definitiva.

create or replace function public.cuentas_bancarias_con_pagos()
returns table (cuenta_bancaria_id uuid)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if public.current_app_role() is null
    or public.current_app_role() not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar los pagos de las cuentas bancarias.'
      using errcode = '42501';
  end if;

  return query
  select distinct p.cuenta_bancaria_id
  from public.pagos p;
end;
$$;

comment on function public.cuentas_bancarias_con_pagos() is
  'Devuelve las cuentas bancarias con pagos registrados asociados en una sola consulta agregada.';

revoke all on function public.cuentas_bancarias_con_pagos() from public;
revoke all on function public.cuentas_bancarias_con_pagos() from anon;
grant execute on function public.cuentas_bancarias_con_pagos() to authenticated;

-- RLS y privilegios de pagos ------------------------------------------------------
-- Las escrituras directas quedan revocadas: los pagos solo se crean, editan y
-- eliminan mediante las RPC transaccionales de Pedidos.

alter table public.pagos enable row level security;

revoke all on public.pagos from public;
revoke all on public.pagos from anon;
revoke all on public.pagos from authenticated;
grant select on public.pagos to authenticated;

drop policy if exists "pagos_select_admins_managers" on public.pagos;
create policy "pagos_select_admins_managers"
  on public.pagos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

-- Verificación final -------------------------------------------------------------
do $$
declare
  v_efectivo integer;
  v_activo boolean;
begin
  select count(*), bool_and(c.activo)
    into v_efectivo, v_activo
  from public.cuentas_bancarias c
  where c.es_efectivo;

  if v_efectivo <> 1 then
    raise exception 'No existe exactamente una cuenta bancaria EFECTIVO tras aplicar el script.';
  end if;

  if v_activo is not true then
    raise exception 'La cuenta bancaria EFECTIVO existe pero no está activa.';
  end if;
end;
$$;

commit;
