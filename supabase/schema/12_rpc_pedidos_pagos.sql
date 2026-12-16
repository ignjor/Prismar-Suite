-- PRISMAR SUITE · RPC transaccionales de Pedidos y Pagos (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Reúne las funciones que operan conjuntamente sobre pedidos, pedido_items y pagos:
--   * pedido_items_payload (20261213000700_pedido_items_cantidad.sql)
--   * pedido_item_catalogo (20261213000500_create_pedidos_secure.sql)
--   * create_pedido_with_items y update_pedido_with_items (20261214000000 / 20261214000100)
-- Requiere: 07_pedidos.sql, 08_pedido_items.sql, 10_pagos.sql

begin;

create function public.pedido_items_payload(p_items jsonb, p_permitir_id boolean)
returns table (
  item_id uuid,
  producto_id uuid,
  variante_id uuid,
  medidas jsonb,
  precio numeric,
  cantidad integer,
  completo boolean
)
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_claves text[];
  v_item_id uuid;
  v_producto_id uuid;
  v_variante_id uuid;
  v_medidas jsonb;
  v_precio numeric;
  v_cantidad integer;
  v_cantidad_num numeric;
  v_completo boolean;
  v_item_ids uuid[] := '{}';
  v_producto_ids uuid[] := '{}';
  v_variante_ids uuid[] := '{}';
  v_medidas_list jsonb[] := '{}';
  v_precios numeric[] := '{}';
  v_cantidades integer[] := '{}';
  v_completos boolean[] := '{}';
  v_total integer;
  v_indice integer;
begin
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' then
    raise exception 'Los productos del pedido deben enviarse como un array JSON.'
      using errcode = '22023';
  end if;

  v_total := pg_catalog.jsonb_array_length(p_items);

  if v_total = 0 then
    raise exception 'El pedido debe tener al menos un producto.'
      using errcode = '23514';
  end if;

  if v_total > 200 then
    raise exception 'Un pedido admite como máximo 200 productos.'
      using errcode = '23514';
  end if;

  for v_item in
    select elemento.value
    from pg_catalog.jsonb_array_elements(p_items) as elemento(value)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada producto del pedido debe ser un objeto JSON.'
        using errcode = '22023';
    end if;

    select pg_catalog.array_agg(t.clave)::text[]
      into v_claves
    from pg_catalog.jsonb_object_keys(v_item) as t(clave);

    if exists (
      select 1
      from pg_catalog.unnest(v_claves) as t(clave)
      where t.clave not in (
        'producto_id', 'variante_id', 'medidas', 'precio', 'cantidad', 'completo'
      )
        and not (p_permitir_id and t.clave = 'id')
    ) then
      raise exception 'El producto del pedido contiene campos no permitidos.'
        using errcode = '22023';
    end if;

    if not (v_item ? 'precio') then
      raise exception 'Cada producto del pedido requiere un precio.'
        using errcode = '22023';
    end if;

    v_precio := (v_item ->> 'precio')::numeric;

    if v_precio is null or v_precio < 0 then
      raise exception 'El precio de la línea no puede ser negativo.'
        using errcode = '23514';
    end if;

    if v_precio <> pg_catalog.trunc(v_precio) then
      raise exception 'El precio debe expresarse en pesos enteros.'
        using errcode = '23514';
    end if;

    if v_precio > 999999999999 then
      raise exception 'El precio de la línea supera el máximo permitido.'
        using errcode = '23514';
    end if;

    -- null significa «no se envía»: la creación usa 1 y la edición conserva la
    -- cantidad actual de las líneas existentes.
    if v_item ? 'cantidad' then
      if pg_catalog.jsonb_typeof(v_item -> 'cantidad') <> 'number' then
        raise exception 'La cantidad de la línea debe ser un número entero.'
          using errcode = '22023';
      end if;

      v_cantidad_num := (v_item ->> 'cantidad')::numeric;

      if v_cantidad_num is null
        or v_cantidad_num <> pg_catalog.trunc(v_cantidad_num)
        or v_cantidad_num < 1
        or v_cantidad_num > 2147483647 then
        raise exception 'La cantidad de la línea debe ser un entero entre 1 y 2147483647.'
          using errcode = '23514';
      end if;

      v_cantidad := v_cantidad_num::integer;
    else
      v_cantidad := null;
    end if;

    if v_item ? 'completo' then
      if pg_catalog.jsonb_typeof(v_item -> 'completo') <> 'boolean' then
        raise exception 'El estado completo de la línea debe ser booleano.'
          using errcode = '22023';
      end if;

      v_completo := (v_item ->> 'completo')::boolean;
    else
      v_completo := null;
    end if;

    if v_item ? 'medidas' then
      v_medidas := public.pedido_item_medidas_normalize(v_item -> 'medidas');
    else
      v_medidas := null;
    end if;

    if p_permitir_id and v_item ? 'id' and pg_catalog.jsonb_typeof(v_item -> 'id') <> 'null' then
      if v_item ? 'producto_id' or v_item ? 'variante_id' then
        raise exception 'Una línea existente no puede cambiar de producto ni de variante.'
          using errcode = '22023';
      end if;

      v_item_id := (v_item ->> 'id')::uuid;

      if pg_catalog.array_position(v_item_ids, v_item_id) is not null then
        raise exception 'La línea está repetida en la solicitud.'
          using errcode = '22023';
      end if;

      v_producto_id := null;
      v_variante_id := null;
    else
      if not (v_item ? 'producto_id') or not (v_item ? 'variante_id') then
        raise exception 'Cada producto nuevo requiere producto_id y variante_id.'
          using errcode = '22023';
      end if;

      v_item_id := null;
      v_producto_id := (v_item ->> 'producto_id')::uuid;
      v_variante_id := (v_item ->> 'variante_id')::uuid;
    end if;

    v_item_ids := pg_catalog.array_append(v_item_ids, v_item_id);
    v_producto_ids := pg_catalog.array_append(v_producto_ids, v_producto_id);
    v_variante_ids := pg_catalog.array_append(v_variante_ids, v_variante_id);
    v_medidas_list := pg_catalog.array_append(v_medidas_list, v_medidas);
    v_precios := pg_catalog.array_append(v_precios, v_precio);
    v_cantidades := pg_catalog.array_append(v_cantidades, v_cantidad);
    v_completos := pg_catalog.array_append(v_completos, v_completo);
  end loop;

  for v_indice in 1 .. v_total loop
    item_id := v_item_ids[v_indice];
    producto_id := v_producto_ids[v_indice];
    variante_id := v_variante_ids[v_indice];
    medidas := v_medidas_list[v_indice];
    precio := v_precios[v_indice];
    cantidad := v_cantidades[v_indice];
    completo := v_completos[v_indice];
    return next;
  end loop;
end;
$$;

comment on function public.pedido_items_payload(jsonb, boolean) is
  'Valida y tipa las líneas de un pedido: array no vacío, campos permitidos, precios enteros, cantidad entera positiva, medidas normalizadas y producto/variante para líneas nuevas.';

revoke all on function public.pedido_items_payload(jsonb, boolean) from public;
revoke all on function public.pedido_items_payload(jsonb, boolean) from anon;
revoke all on function public.pedido_items_payload(jsonb, boolean) from authenticated;

create function public.pedido_item_catalogo(p_producto_id uuid, p_variante_id uuid)
returns table (nombre text, tipo_prenda text, empresa text, talla text)
language sql
stable
set search_path = ''
as $$
  select
    p.nombre,
    tp.nombre,
    e.nombre,
    t.nombre
  from public.productos p
  join public.producto_variantes v on v.producto_id = p.id
  join public.tallas t on t.id = v.talla_id
  left join public.tipo_prenda tp on tp.id = p.tipo_prenda_id
  left join public.empresas e on e.id = p.empresa_id
  where p.id = p_producto_id
    and v.id = p_variante_id
    and p.activo = true;
$$;

comment on function public.pedido_item_catalogo(uuid, uuid) is
  'Resuelve las copias históricas de una línea nueva desde el catálogo vigente; exige producto activo y variante del producto.';

revoke all on function public.pedido_item_catalogo(uuid, uuid) from public;
revoke all on function public.pedido_item_catalogo(uuid, uuid) from anon;
revoke all on function public.pedido_item_catalogo(uuid, uuid) from authenticated;

create function public.create_pedido_with_items(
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

create function public.update_pedido_with_items(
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

commit;
