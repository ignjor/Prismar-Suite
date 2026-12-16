-- PRISMAR SUITE · Cuentas bancarias (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a: supabase/migrations/20261214000000_create_cuentas_bancarias_pagos.sql
-- Requiere: 01_users.sql. Incluye la siembra idempotente de la cuenta EFECTIVO.

begin;

create function public.cuenta_bancaria_banco_valido(p_banco text)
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

create function public.cuenta_bancaria_tipo_valido(p_tipo text)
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

create table public.cuentas_bancarias (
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
create unique index cuentas_bancarias_efectivo_unique
  on public.cuentas_bancarias (es_efectivo)
  where es_efectivo;

create function public.normalize_cuenta_bancaria_datos()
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
create trigger cuentas_bancarias_normalize_datos
  before insert or update on public.cuentas_bancarias
  for each row
  execute function public.normalize_cuenta_bancaria_datos();

revoke all on function public.normalize_cuenta_bancaria_datos() from public;
revoke all on function public.normalize_cuenta_bancaria_datos() from anon;

create function public.assign_cuentas_bancarias_order()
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
create trigger cuentas_bancarias_assign_order
  before insert on public.cuentas_bancarias
  for each row
  execute function public.assign_cuentas_bancarias_order();

revoke all on function public.assign_cuentas_bancarias_order() from public;
revoke all on function public.assign_cuentas_bancarias_order() from anon;

create function public.set_cuentas_bancarias_timestamps()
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
create trigger cuentas_bancarias_set_timestamps
  before insert or update on public.cuentas_bancarias
  for each row
  execute function public.set_cuentas_bancarias_timestamps();

revoke all on function public.set_cuentas_bancarias_timestamps() from public;
revoke all on function public.set_cuentas_bancarias_timestamps() from anon;

create function public.guard_cuenta_bancaria_efectivo()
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
create trigger cuentas_bancarias_guard_efectivo
  before insert or update or delete on public.cuentas_bancarias
  for each row
  execute function public.guard_cuenta_bancaria_efectivo();

revoke all on function public.guard_cuenta_bancaria_efectivo() from public;
revoke all on function public.guard_cuenta_bancaria_efectivo() from anon;

create function public.reorder_cuenta_bancaria(p_cuenta_bancaria_id uuid, p_action text)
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
create policy "cuentas_bancarias_select_admins_managers"
  on public.cuentas_bancarias
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));
create policy "cuentas_bancarias_insert_admins_managers"
  on public.cuentas_bancarias
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));
create policy "cuentas_bancarias_update_admins_managers"
  on public.cuentas_bancarias
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));
create policy "cuentas_bancarias_delete_admins_managers"
  on public.cuentas_bancarias
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;
