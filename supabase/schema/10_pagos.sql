-- PRISMAR SUITE · Pagos (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a:
--   * supabase/migrations/20261214000000_create_cuentas_bancarias_pagos.sql
--   * supabase/migrations/20261214000100_eliminar_anulacion_pagos.sql (modelo definitivo sin anulación)
--   * supabase/migrations/20261215000100_pedido_entregado_pagos.sql (update_pedido_pagos)
-- Requiere: 07_pedidos.sql, 08_pedido_items.sql, 09_cuentas_bancarias.sql

begin;

create table public.pagos (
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

create index pagos_pedido_id_idx
  on public.pagos (pedido_id);

create index pagos_cuenta_bancaria_id_idx
  on public.pagos (cuenta_bancaria_id);

-- Dashboard: pagos por rango de fecha_pago (actividad mensual, variación y por cuenta).
create index pagos_fecha_pago_idx
  on public.pagos (fecha_pago);

-- Triggers de fechas y protección de la identidad del pago ------------------------

create function public.set_pagos_timestamps()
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
create trigger pagos_set_timestamps
  before insert or update on public.pagos
  for each row
  execute function public.set_pagos_timestamps();

revoke all on function public.set_pagos_timestamps() from public;
revoke all on function public.set_pagos_timestamps() from anon;

create function public.guard_pagos_update()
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
create trigger pagos_guard_update
  before update on public.pagos
  for each row
  execute function public.guard_pagos_update();

revoke all on function public.guard_pagos_update() from public;
revoke all on function public.guard_pagos_update() from anon;

-- Integridad financiera diferida ---------------------------------------------------
-- El total oficial del pedido es SUM(precio × cantidad) de pedido_items y el total
-- abonado es SUM(monto) de todos los pagos registrados del pedido. Esta comprobación
-- diferida respalda el invariante aunque otra operación directa cambie el total
-- o los pagos.

create function public.assert_pedido_pagos_integridad(p_pedido_id uuid)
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

create function public.check_pedido_pagos_integridad()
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
create constraint trigger pagos_integridad
  after insert or update on public.pagos
  deferrable initially deferred
  for each row
  execute function public.check_pedido_pagos_integridad();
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

create function public.pagos_payload(p_pagos jsonb, p_permitir_existentes boolean)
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

-- RPC: administrar solo los pagos de un pedido -------------------------------------
-- Equivale a la migración 20261215000100_pedido_entregado_pagos.sql. Opera
-- exclusivamente sobre public.pagos (altas, ediciones y eliminaciones físicas)
-- sin modificar public.pedidos ni public.pedido_items, por lo que sigue
-- disponible aunque el pedido esté entregado.
-- Bloquea la fila del pedido con FOR UPDATE, valida pertenencia, cuentas
-- activas y que el total abonado no supere el total oficial del pedido.

create function public.update_pedido_pagos(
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

create function public.cuentas_bancarias_con_pagos()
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
create policy "pagos_select_admins_managers"
  on public.pagos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;
