-- -----------------------------------------------------------------------------
-- Administración de pagos en pedidos entregados.
--
-- Un pedido entregado mantiene bloqueada la edición de sus datos generales y
-- de sus líneas (guard_pedido_entregado_update, guard_pedido_items_entregado y
-- update_pedido_with_items). Esta migración agrega una RPC acotada que opera
-- únicamente sobre public.pagos, de modo que los pagos puedan crearse, editarse
-- y eliminarse aunque el pedido esté entregado.
--
-- Cambios mínimos:
--   * Nueva RPC update_pedido_pagos(uuid, jsonb, uuid[]): SECURITY DEFINER,
--     search_path='', valida Admin/Manager, bloquea la fila del pedido con
--     FOR UPDATE, valida pertenencia de pagos y saldo pendiente, y aplica altas,
--     ediciones y eliminaciones físicas en una sola transacción.
--   * No modifica public.pedidos ni public.pedido_items: el estado de entrega,
--     los datos del cliente, los productos y sus totales quedan intactos.
--   * Conserva intactas update_pedido_with_items, las RLS, los privilegios de
--     tabla y las restricciones existentes de pedidos y pagos.
--   * No borra datos ni reconstruye tablas.
-- -----------------------------------------------------------------------------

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
