-- PRISMAR SUITE · Eliminación física de pagos (aplicación manual, idempotente)
-- -----------------------------------------------------------------------------
-- Snippet equivalente a la migración
-- 20261214000100_eliminar_anulacion_pagos.sql. Sirve para adaptar una base
-- existente desde el SQL Editor de Supabase:
--
--   * Elimina físicamente los pagos antiguos con anulado = true.
--   * Conserva intactos los pagos con anulado = false (montos, cuentas, fechas e ids).
--   * Retira columnas, restricciones, índices, triggers y funciones de anulación.
--   * Recrea las RPC transaccionales: update_pedido_with_items recibe
--     p_pagos_eliminar_ids y ejecuta DELETE físico dentro de la misma transacción.
--   * Mantiene las FK ON DELETE RESTRICT de pagos.pedido_id y
--     pagos.cuenta_bancaria_id.
--
-- * No recrea tablas, no reinicia secuencias y no modifica tablas ajenas.
-- * Se puede ejecutar más de una vez sin efectos adicionales.
-- * Se ejecuta dentro de una transacción y aborta sin cambios si public.pagos no
--   existe o si las FK no usan ON DELETE RESTRICT.
-- * No se ejecuta automáticamente ni desde el pipeline de despliegue.
-- -----------------------------------------------------------------------------

begin;

-- 1. Preflight --------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'pagos'
  ) then
    raise exception 'La tabla public.pagos no existe; la migración no puede aplicarse.'
      using errcode = '42P01';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.pagos'::regclass
      and c.conname in ('pagos_pedido_id_fkey', 'pagos_cuenta_bancaria_id_fkey')
      and c.confdeltype <> 'r'
  ) then
    raise exception 'Las claves foráneas de public.pagos deben usar ON DELETE RESTRICT; la migración se aborta sin cambios.'
      using errcode = '23514';
  end if;
end;
$$;

-- 2. Retirar triggers y funciones obsoletas ----------------------------------------

drop trigger if exists pagos_guard_update on public.pagos;
drop function if exists public.guard_pagos_update();

drop trigger if exists pagos_prevent_delete on public.pagos;
drop function if exists public.prevent_pagos_delete();

-- 3. Eliminar físicamente los pagos anulados ----------------------------------------

do $$
declare
  v_existe_anulado boolean;
  v_total bigint;
  v_anulados bigint := 0;
  v_activos bigint := 0;
  v_eliminados bigint := 0;
begin
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'pagos'
      and column_name = 'anulado'
  )
    into v_existe_anulado;

  select count(*)
    into v_total
  from public.pagos;

  if v_existe_anulado then
    execute 'select count(*) from public.pagos where anulado' into v_anulados;
    execute 'select count(*) from public.pagos where not anulado' into v_activos;

    if v_anulados > 0 then
      execute 'delete from public.pagos where anulado';
      get diagnostics v_eliminados = row_count;
    end if;

    raise notice 'Pagos anulados eliminados físicamente: %', v_eliminados;
    raise notice 'Pagos conservados: %', v_activos;
  else
    raise notice 'La columna public.pagos.anulado no existe; no hay pagos anulados que eliminar. Pagos conservados: %', v_total;
  end if;
end;
$$;

-- 4. Retirar índice parcial, restricciones y columnas de anulación -----------------

drop index if exists public.pagos_activos_pedido_idx;

alter table public.pagos drop constraint if exists pagos_anulado_check;
alter table public.pagos drop constraint if exists pagos_anulado_by_fkey;

alter table public.pagos drop column if exists anulado;
alter table public.pagos drop column if exists anulado_at;
alter table public.pagos drop column if exists anulado_by;

-- 5. Índices y claves foráneas definitivas -----------------------------------------

create index if not exists pagos_pedido_id_idx
  on public.pagos (pedido_id);

create index if not exists pagos_cuenta_bancaria_id_idx
  on public.pagos (cuenta_bancaria_id);

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.pagos'::regclass
      and conname = 'pagos_pedido_id_fkey'
  ) then
    alter table public.pagos
      add constraint pagos_pedido_id_fkey
      foreign key (pedido_id) references public.pedidos (id) on delete restrict;
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.pagos'::regclass
      and conname = 'pagos_cuenta_bancaria_id_fkey'
  ) then
    alter table public.pagos
      add constraint pagos_cuenta_bancaria_id_fkey
      foreign key (cuenta_bancaria_id) references public.cuentas_bancarias (id) on delete restrict;
  end if;
end;
$$;

comment on table public.pagos is
  'Movimientos de pago asociados a pedidos. Un pedido puede tener varios pagos; las eliminaciones son físicas y se ejecutan por las RPC de Pedidos.';

comment on column public.pagos.cuenta_bancaria_id is
  'Cuenta bancaria que recibió el pago. ON DELETE RESTRICT: una cuenta con pagos registrados no puede eliminarse.';

comment on column public.pagos.pedido_id is
  'Pedido al que pertenece el pago. ON DELETE RESTRICT: un pedido con pagos registrados no puede eliminarse.';

-- 6. Protección de la identidad del pago -------------------------------------------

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

-- 7. Integridad financiera diferida -------------------------------------------------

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

-- 8. Payload de pagos: solo insert y update ----------------------------------------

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

-- 9. RPC de Pedidos: firmas anteriores retiradas -----------------------------------

drop function if exists public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb);
drop function if exists public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb);
drop function if exists public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb, jsonb);

-- 10. update_pedido_with_items con eliminación física de pagos ---------------------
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

comment on function public.cuentas_bancarias_con_pagos() is
  'Devuelve las cuentas bancarias con pagos registrados asociados en una sola consulta agregada.';

-- 11. RLS y privilegios definitivos de pagos ---------------------------------------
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

revoke all on function public.cuentas_bancarias_con_pagos() from public;
revoke all on function public.cuentas_bancarias_con_pagos() from anon;
grant execute on function public.cuentas_bancarias_con_pagos() to authenticated;

-- 12. Verificación final ------------------------------------------------------------

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'pagos'
      and column_name in ('anulado', 'anulado_at', 'anulado_by')
  ) then
    raise exception 'La migración no pudo retirar todas las columnas de anulación de public.pagos.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.pagos'::regclass
      and c.conname in ('pagos_pedido_id_fkey', 'pagos_cuenta_bancaria_id_fkey')
      and c.confdeltype <> 'r'
  ) then
    raise exception 'Las claves foráneas de public.pagos no conservan ON DELETE RESTRICT.';
  end if;

  raise notice 'Eliminación física de pagos aplicada correctamente.';
end;
$$;

commit;
