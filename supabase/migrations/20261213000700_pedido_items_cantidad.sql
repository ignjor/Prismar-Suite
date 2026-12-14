-- Cantidad por línea de pedido ------------------------------------------------
-- Añade pedido_items.cantidad (integer, default 1, CHECK >= 1) y adapta el
-- payload, las RPC transaccionales y el listado.
-- Los pedidos históricos quedan con cantidad = 1, de modo que sus importes no
-- cambian. No se alteran identificadores, precios, medidas, fechas ni estados.

begin;

alter table public.pedido_items
  add column if not exists cantidad integer;

update public.pedido_items
   set cantidad = 1
 where cantidad is null;

alter table public.pedido_items
  alter column cantidad set default 1;

alter table public.pedido_items
  alter column cantidad set not null;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conname = 'pedido_items_cantidad_check'
      and c.conrelid = 'public.pedido_items'::regclass
  ) then
    alter table public.pedido_items
      add constraint pedido_items_cantidad_check check (cantidad >= 1);
  end if;
end;
$$;

comment on column public.pedido_items.cantidad is
  'Cantidad de unidades de la línea: entero positivo. El importe de la línea es precio × cantidad.';

-- Payload de líneas con cantidad -----------------------------------------------
-- El tipo de retorno cambia, por lo que la función se recrea. Solo la usan las
-- RPC de este mismo archivo y no expone EXECUTE a ningún rol.

drop function if exists public.pedido_items_payload(jsonb, boolean);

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

-- RPC: crear pedido con sus productos -----------------------------------------

create or replace function public.create_pedido_with_items(
  p_nombre_cliente text,
  p_telefono_cliente text,
  p_fecha_entrega date,
  p_empresa_id uuid,
  p_entregado boolean,
  p_items jsonb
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

  perform pg_catalog.count(*)
  from public.pedido_items_payload(p_items, false) as payload;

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

  return v_pedido_id;
end;
$$;

comment on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb) is
  'Crea un pedido y todas sus líneas en una sola transacción, copiando el catálogo vigente, la cantidad indicada y asignando el número por identidad.';

-- RPC: actualizar pedido y sincronizar sus productos ---------------------------
-- Conserva las copias históricas de las líneas existentes y su cantidad cuando
-- el payload no la envía. Cada línea repetida del mismo producto se mantiene
-- como un registro independiente.

create or replace function public.update_pedido_with_items(
  p_pedido_id uuid,
  p_nombre_cliente text,
  p_telefono_cliente text,
  p_fecha_entrega date,
  p_empresa_id uuid,
  p_entregado boolean,
  p_items jsonb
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

  update public.pedidos p
     set nombre_cliente = v_nombre,
         telefono_cliente = v_telefono,
         fecha_entrega = p_fecha_entrega,
         empresa_id = p_empresa_id,
         entregado = v_entregado
   where p.id = p_pedido_id;
end;
$$;

comment on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb) is
  'Actualiza un pedido y sincroniza sus líneas en una sola transacción, conservando las copias históricas y la cantidad de las líneas mantenidas.';

-- Listado con total por cantidad ----------------------------------------------

create or replace function public.list_pedidos(
  p_categoria text,
  p_busqueda text,
  p_fecha_referencia date,
  p_page integer,
  p_page_size integer
)
returns table (
  id uuid,
  numero_pedido bigint,
  nombre_cliente text,
  telefono_cliente text,
  fecha_entrega date,
  entregado boolean,
  activo boolean,
  empresa_nombre text,
  total numeric,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_categoria text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_categoria, '')));
  v_busqueda text := pg_catalog.btrim(coalesce(p_busqueda, ''));
  v_patron text;
  v_numero bigint := null;
  v_page integer := coalesce(p_page, 1);
  v_page_size integer := coalesce(p_page_size, 25);
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar pedidos.'
      using errcode = '42501';
  end if;

  if v_categoria not in ('activos', 'atrasados', 'entregados', 'inactivos') then
    raise exception 'La categoría de pedidos no es válida.'
      using errcode = '22023';
  end if;

  if p_fecha_referencia is null then
    raise exception 'La fecha de referencia es obligatoria.'
      using errcode = '23514';
  end if;

  if v_page < 1 then
    raise exception 'La página debe ser mayor o igual a 1.'
      using errcode = '22023';
  end if;

  if v_page_size < 1 or v_page_size > 50 then
    raise exception 'El tamaño de página debe estar entre 1 y 50.'
      using errcode = '22023';
  end if;

  if v_busqueda ~* '^PED-[0-9]{1,18}$' then
    v_numero := pg_catalog.substring(v_busqueda, 5)::bigint;
  elsif v_busqueda ~ '^[0-9]{1,18}$' then
    v_numero := v_busqueda::bigint;
  end if;

  v_patron := '%' || pg_catalog.replace(
    pg_catalog.replace(
      pg_catalog.replace(v_busqueda, '\', '\\'),
      '%',
      '\%'
    ),
    '_',
    '\_'
  ) || '%';

  return query
  select
    p.id,
    p.numero_pedido,
    p.nombre_cliente,
    p.telefono_cliente,
    p.fecha_entrega,
    p.entregado,
    p.activo,
    e.nombre as empresa_nombre,
    coalesce(pg_catalog.sum(i.precio * i.cantidad), 0)::numeric as total,
    pg_catalog.count(*) over ()::bigint as total_count
  from public.pedidos p
  left join public.empresas e on e.id = p.empresa_id
  left join public.pedido_items i on i.pedido_id = p.id
  where (
      (v_categoria = 'inactivos' and not p.activo)
      or (v_categoria = 'entregados' and p.activo and p.entregado)
      or (
        v_categoria = 'atrasados'
        and p.activo and not p.entregado and p.fecha_entrega < p_fecha_referencia
      )
      or (
        v_categoria = 'activos'
        and p.activo and not p.entregado and p.fecha_entrega >= p_fecha_referencia
      )
    )
    and (
      v_busqueda = ''
      or (v_numero is not null and p.numero_pedido = v_numero)
      or (
        v_numero is null
        and (
          p.nombre_cliente ilike v_patron escape '\'
          or coalesce(e.nombre, '') ilike v_patron escape '\'
        )
      )
    )
  group by p.id, e.nombre
  order by p.fecha_entrega asc, p.numero_pedido desc
  offset ((v_page - 1) * v_page_size)
  limit v_page_size;
end;
$$;

comment on function public.list_pedidos(text, text, date, integer, integer) is
  'Listado paginado por categoría, con búsqueda por cliente, empresa o número y total SUM(precio × cantidad) sin consultas N+1.';

commit;

