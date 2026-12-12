-- PRISMAR SUITE · Productos y variantes por talla: creación segura y RLS
-- -----------------------------------------------------------------------------
-- Crea el módulo Productos sobre los catálogos existentes (Tallas, Empresas y
-- Tipos de prenda):
--
--   * public.productos          → producto general (nombre único y normalizado).
--   * public.producto_variantes → una fila por talla, con precio y stock.
--
-- Incluye desde la creación:
--   * Normalización UPPERCASE + trim del nombre en INSERT/UPDATE (trigger) y
--     restricciones canónicas que protegen el invariante aunque el trigger no
--     se ejecute.
--   * Unicidad global del nombre, también para productos inactivos.
--   * FK opcionales a public.tipo_prenda y public.empresas con ON DELETE RESTRICT.
--   * FK a public.tallas con ON DELETE RESTRICT y UNIQUE (producto_id, talla_id).
--   * Precio numeric(12,0) no negativo y stock entero opcional (NULL = sin
--     ingresar, 0 = sin existencias).
--   * updated_at automático en productos y variantes; cualquier cambio de una
--     variante (precio, stock, alta o baja) actualiza también el producto.
--   * Constraint triggers diferidos que impiden confirmar un producto existente
--     sin variantes, incluidos los borrados en cascada del producto.
--   * RPC transaccionales create_producto_with_variantes y
--     update_producto_with_variantes, SECURITY INVOKER y search_path = ''.
--   * RLS por rol y privilegios SQL mínimos; anon sin acceso.
--
-- Depende de:
--   * 20261212000000_create_users_rbac.sql          (public.current_app_role()).
--   * 20261213000000_create_tallas_secure.sql       (public.tallas).
--   * 20261213000100_create_empresas_secure.sql     (public.empresas).
--   * 20261213000200_create_tipos_prenda_secure.sql (public.tipo_prenda).
--
-- Esta migración crea las tablas desde cero. No elimina tablas ni datos y no
-- modifica los catálogos existentes.

begin;

-- Normalización y validación del nombre ---------------------------------------

-- Función pura: solo transforma el valor recibido. Se comparte entre triggers y
-- RPC para que todas las capas apliquen exactamente la misma regla.
create function public.validate_producto_nombre(p_nombre text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_nombre text;
begin
  v_nombre := pg_catalog.upper(pg_catalog.btrim(coalesce(p_nombre, '')));

  if v_nombre = '' then
    raise exception 'El nombre del producto no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa un nombre con al menos un carácter distinto de espacios.';
  end if;

  if pg_catalog.char_length(v_nombre) > 120 then
    raise exception 'El nombre del producto admite como máximo 120 caracteres.'
      using errcode = '23514';
  end if;

  return v_nombre;
end;
$$;

comment on function public.validate_producto_nombre(text) is
  'Normaliza y valida el nombre de un producto: UPPERCASE, sin espacios externos, entre 1 y 120 caracteres.';

revoke all on function public.validate_producto_nombre(text) from public;
revoke all on function public.validate_producto_nombre(text) from anon;
grant execute on function public.validate_producto_nombre(text) to authenticated;

-- Tablas ----------------------------------------------------------------------

create table public.productos (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  tipo_prenda_id uuid,
  empresa_id uuid,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint productos_pkey primary key (id),
  constraint productos_nombre_unique unique (nombre),
  constraint productos_tipo_prenda_id_fkey
    foreign key (tipo_prenda_id) references public.tipo_prenda (id) on delete restrict,
  constraint productos_empresa_id_fkey
    foreign key (empresa_id) references public.empresas (id) on delete restrict,
  constraint productos_nombre_not_blank check (
    char_length(btrim(nombre)) between 1 and 120
  ),
  constraint productos_nombre_canonical_check check (
    nombre = upper(btrim(nombre))
  )
);

comment on table public.productos is
  'Producto general de Prismar. Cada producto agrupa una o más variantes por talla.';

comment on column public.productos.nombre is
  'Nombre canónico: UPPERCASE, sin espacios externos, entre 1 y 120 caracteres. Único incluso para productos inactivos.';

comment on column public.productos.tipo_prenda_id is
  'Tipo de prenda opcional (public.tipo_prenda). ON DELETE RESTRICT.';

comment on column public.productos.empresa_id is
  'Empresa o colegio opcional (public.empresas). Máximo una empresa por producto. ON DELETE RESTRICT.';

comment on column public.productos.activo is
  'Estado comercial. false desactiva el producto sin borrar datos; se usa para desactivar y reactivar.';

comment on column public.productos.updated_at is
  'Se actualiza automáticamente con cualquier cambio del producto o de sus variantes.';

create table public.producto_variantes (
  id uuid not null default gen_random_uuid(),
  producto_id uuid not null,
  talla_id uuid not null,
  precio numeric(12, 0) not null,
  stock integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint producto_variantes_pkey primary key (id),
  constraint producto_variantes_producto_talla_unique unique (producto_id, talla_id),
  constraint producto_variantes_producto_id_fkey
    foreign key (producto_id) references public.productos (id) on delete cascade,
  constraint producto_variantes_talla_id_fkey
    foreign key (talla_id) references public.tallas (id) on delete restrict,
  constraint producto_variantes_precio_check check (precio >= 0),
  constraint producto_variantes_stock_check check (stock is null or stock >= 0)
);

comment on table public.producto_variantes is
  'Variantes de un producto: una fila por talla, con su precio y su stock.';

comment on column public.producto_variantes.producto_id is
  'Producto al que pertenece la variante. ON DELETE CASCADE: al eliminar el producto se eliminan sus variantes.';

comment on column public.producto_variantes.talla_id is
  'Talla del catálogo. ON DELETE RESTRICT: no se puede eliminar una talla en uso.';

comment on column public.producto_variantes.precio is
  'Precio en pesos chilenos, entero y no negativo (numeric(12,0), nunca float).';

comment on column public.producto_variantes.stock is
  'Stock de la talla. NULL = sin stock ingresado; 0 = sin existencias; n = unidades disponibles.';

create index producto_variantes_talla_id_idx
  on public.producto_variantes (talla_id);

create index productos_empresa_id_idx
  on public.productos (empresa_id);

create index productos_tipo_prenda_id_idx
  on public.productos (tipo_prenda_id);

-- Ordenación estable del listado: actualizado primero, con criterios secundarios.
create index productos_updated_at_idx
  on public.productos (updated_at desc, created_at desc, id desc);

-- Fechas automáticas -----------------------------------------------------------

create function public.set_productos_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- clock_timestamp() refleja el instante real del cambio (now() devuelve el
  -- inicio de la transacción y no variaría dentro de una misma operación).
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_productos_timestamps() is
  'Mantiene created_at y updated_at de public.productos; ignora los valores enviados por el cliente.';

create trigger productos_set_timestamps
  before insert or update on public.productos
  for each row
  execute function public.set_productos_timestamps();

revoke all on function public.set_productos_timestamps() from public;
revoke all on function public.set_productos_timestamps() from anon;

create function public.set_producto_variantes_timestamps()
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

comment on function public.set_producto_variantes_timestamps() is
  'Mantiene created_at y updated_at de public.producto_variantes; ignora los valores enviados por el cliente.';

create trigger producto_variantes_set_timestamps
  before insert or update on public.producto_variantes
  for each row
  execute function public.set_producto_variantes_timestamps();

revoke all on function public.set_producto_variantes_timestamps() from public;
revoke all on function public.set_producto_variantes_timestamps() from anon;

-- Normalización del nombre -----------------------------------------------------

create function public.normalize_productos_nombre()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nombre := public.validate_producto_nombre(new.nombre);
  return new;
end;
$$;

comment on function public.normalize_productos_nombre() is
  'Normaliza public.productos.nombre a UPPERCASE sin espacios externos y rechaza valores vacíos.';

create trigger productos_normalize_nombre
  before insert or update of nombre on public.productos
  for each row
  execute function public.normalize_productos_nombre();

revoke all on function public.normalize_productos_nombre() from public;
revoke all on function public.normalize_productos_nombre() from anon;

-- Propagación de cambios de variantes hacia el producto ------------------------
-- Una modificación de precio o stock, o el alta/baja de una variante, debe hacer
-- que el producto aparezca como actualizado recientemente.

create function public.touch_producto_from_variante()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.productos
       set updated_at = pg_catalog.clock_timestamp()
     where id = old.producto_id;

    return null;
  end if;

  update public.productos
     set updated_at = pg_catalog.clock_timestamp()
   where id = new.producto_id;

  if tg_op = 'UPDATE' and old.producto_id <> new.producto_id then
    update public.productos
       set updated_at = pg_catalog.clock_timestamp()
     where id = old.producto_id;
  end if;

  return null;
end;
$$;

comment on function public.touch_producto_from_variante() is
  'Actualiza public.productos.updated_at cuando cambia cualquiera de sus variantes.';

create trigger producto_variantes_touch_producto
  after insert or update or delete on public.producto_variantes
  for each row
  execute function public.touch_producto_from_variante();

revoke all on function public.touch_producto_from_variante() from public;
revoke all on function public.touch_producto_from_variante() from anon;

-- Invariante: todo producto existente tiene al menos una variante ---------------
-- Los constraint triggers son DEFERRABLE INITIALLY DEFERRED: se evalúan al
-- finalizar la transacción, de modo que una RPC puede insertar el producto y sus
-- variantes en la misma operación. Si la transacción confirma dejando un producto
-- existente sin variantes, PostgreSQL la rechaza.
--
-- Al eliminar un producto, la FK ON DELETE CASCADE elimina sus variantes en la
-- misma transacción. La comprobación ignora los productos que ya no existen.

create function public.assert_producto_tiene_variantes(p_producto_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_producto_id is null then
    return;
  end if;

  if not exists (select 1 from public.productos p where p.id = p_producto_id) then
    return;
  end if;

  if not exists (
    select 1
    from public.producto_variantes v
    where v.producto_id = p_producto_id
  ) then
    raise exception 'El producto debe registrar al menos una variante.'
      using errcode = '23514',
            hint = 'Crea o actualiza el producto con sus tallas en la misma operación.';
  end if;
end;
$$;

comment on function public.assert_producto_tiene_variantes(uuid) is
  'Rechaza un producto existente sin variantes. Ignora los productos ya eliminados (cascada).';

revoke all on function public.assert_producto_tiene_variantes(uuid) from public;
revoke all on function public.assert_producto_tiene_variantes(uuid) from anon;
grant execute on function public.assert_producto_tiene_variantes(uuid) to authenticated;

create function public.check_producto_tiene_variantes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_producto_tiene_variantes(new.id);
  return null;
end;
$$;

comment on function public.check_producto_tiene_variantes() is
  'Constraint trigger diferido: todo producto insertado debe tener variantes al confirmar.';

create constraint trigger productos_min_one_variante
  after insert on public.productos
  deferrable initially deferred
  for each row
  execute function public.check_producto_tiene_variantes();

revoke all on function public.check_producto_tiene_variantes() from public;
revoke all on function public.check_producto_tiene_variantes() from anon;

create function public.check_producto_variantes_min()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.assert_producto_tiene_variantes(old.producto_id);
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    perform public.assert_producto_tiene_variantes(new.producto_id);
  end if;

  return null;
end;
$$;

comment on function public.check_producto_variantes_min() is
  'Constraint trigger diferido: no se puede confirmar la eliminación de la última variante de un producto existente.';

create constraint trigger producto_variantes_min_one
  after insert or update or delete on public.producto_variantes
  deferrable initially deferred
  for each row
  execute function public.check_producto_variantes_min();

revoke all on function public.check_producto_variantes_min() from public;
revoke all on function public.check_producto_variantes_min() from anon;

-- Validación del array de variantes --------------------------------------------
-- Función pura que valida y tipa el JSON recibido por las RPC. Evita SQL dinámico
-- y rechaza campos no permitidos. Devuelve una fila por variante.

create function public.producto_variantes_payload(p_variantes jsonb, p_permitir_id boolean)
returns table (variante_id uuid, talla_id uuid, precio numeric, stock integer)
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_claves text[];
  v_variante_id uuid;
  v_talla_id uuid;
  v_precio numeric;
  v_stock integer;
  v_variante_ids uuid[] := '{}';
  v_talla_ids uuid[] := '{}';
  v_precios numeric[] := '{}';
  v_stocks integer[] := '{}';
  v_total integer;
  v_indice integer;
begin
  if p_variantes is null or pg_catalog.jsonb_typeof(p_variantes) <> 'array' then
    raise exception 'Las variantes deben enviarse como un array JSON.'
      using errcode = '22023';
  end if;

  v_total := pg_catalog.jsonb_array_length(p_variantes);

  if v_total = 0 then
    raise exception 'El producto debe tener al menos una variante.'
      using errcode = '23514';
  end if;

  if v_total > 200 then
    raise exception 'Un producto admite como máximo 200 variantes.'
      using errcode = '23514';
  end if;

  for v_item in
    select elemento.value
    from pg_catalog.jsonb_array_elements(p_variantes) as elemento(value)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada variante debe ser un objeto JSON.'
        using errcode = '22023';
    end if;

    select pg_catalog.array_agg(t.clave)::text[]
      into v_claves
    from pg_catalog.jsonb_object_keys(v_item) as t(clave);

    if exists (
      select 1
      from pg_catalog.unnest(v_claves) as t(clave)
      where t.clave not in ('talla_id', 'precio', 'stock')
        and not (p_permitir_id and t.clave = 'id')
    ) then
      raise exception 'La variante contiene campos no permitidos.'
        using errcode = '22023';
    end if;

    if not (v_item ? 'talla_id') or not (v_item ? 'precio') then
      raise exception 'Cada variante requiere talla_id y precio.'
        using errcode = '22023';
    end if;

    v_talla_id := (v_item ->> 'talla_id')::uuid;

    if pg_catalog.array_position(v_talla_ids, v_talla_id) is not null then
      raise exception 'La misma talla no puede repetirse en un producto.'
        using errcode = '23505';
    end if;

    v_precio := (v_item ->> 'precio')::numeric;

    if v_precio is null or v_precio < 0 then
      raise exception 'El precio de la talla no puede ser negativo.'
        using errcode = '23514';
    end if;

    if v_precio <> pg_catalog.trunc(v_precio) then
      raise exception 'El precio debe expresarse en pesos enteros.'
        using errcode = '23514';
    end if;

    if v_precio > 999999999999 then
      raise exception 'El precio de la talla supera el máximo permitido.'
        using errcode = '23514';
    end if;

    if v_item ? 'stock' and pg_catalog.jsonb_typeof(v_item -> 'stock') <> 'null' then
      v_stock := (v_item ->> 'stock')::integer;

      if v_stock < 0 then
        raise exception 'El stock de la talla no puede ser negativo.'
          using errcode = '23514';
      end if;
    else
      v_stock := null;
    end if;

    if p_permitir_id
      and v_item ? 'id'
      and pg_catalog.jsonb_typeof(v_item -> 'id') <> 'null' then
      v_variante_id := (v_item ->> 'id')::uuid;

      if pg_catalog.array_position(v_variante_ids, v_variante_id) is not null then
        raise exception 'La variante está repetida en la solicitud.'
          using errcode = '22023';
      end if;
    else
      v_variante_id := null;
    end if;

    v_variante_ids := pg_catalog.array_append(v_variante_ids, v_variante_id);
    v_talla_ids := pg_catalog.array_append(v_talla_ids, v_talla_id);
    v_precios := pg_catalog.array_append(v_precios, v_precio);
    v_stocks := pg_catalog.array_append(v_stocks, v_stock);
  end loop;

  for v_indice in 1 .. v_total loop
    variante_id := v_variante_ids[v_indice];
    talla_id := v_talla_ids[v_indice];
    precio := v_precios[v_indice];
    stock := v_stocks[v_indice];
    return next;
  end loop;
end;
$$;

comment on function public.producto_variantes_payload(jsonb, boolean) is
  'Valida el JSON de variantes de una RPC: array no vacío, campos permitidos, precios y stocks válidos y tallas sin duplicados.';

revoke all on function public.producto_variantes_payload(jsonb, boolean) from public;
revoke all on function public.producto_variantes_payload(jsonb, boolean) from anon;
grant execute on function public.producto_variantes_payload(jsonb, boolean) to authenticated;

-- RPC: crear producto con variantes (una sola transacción) ---------------------
-- SECURITY INVOKER: respeta RLS y privilegios de tabla. El rol se comprueba
-- explícitamente con public.current_app_role(); nunca se confía en el cliente.

create function public.create_producto_with_variantes(
  p_nombre text,
  p_tipo_prenda_id uuid,
  p_empresa_id uuid,
  p_variantes jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_nombre text;
  v_producto_id uuid;
  v_item record;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para crear productos.'
      using errcode = '42501';
  end if;

  v_nombre := public.validate_producto_nombre(p_nombre);

  -- Valida el array completo antes de escribir. Un array vacío, una talla
  -- repetida o un precio/stock inválido aborta toda la operación.
  perform pg_catalog.count(*)
  from public.producto_variantes_payload(p_variantes, false) as payload;

  insert into public.productos (nombre, tipo_prenda_id, empresa_id)
  values (v_nombre, p_tipo_prenda_id, p_empresa_id)
  returning id into v_producto_id;

  for v_item in
    select payload.talla_id, payload.precio, payload.stock
    from public.producto_variantes_payload(p_variantes, false) as payload
  loop
    insert into public.producto_variantes (producto_id, talla_id, precio, stock)
    values (v_producto_id, v_item.talla_id, v_item.precio, v_item.stock);
  end loop;

  return v_producto_id;
end;
$$;

comment on function public.create_producto_with_variantes(text, uuid, uuid, jsonb) is
  'Crea un producto y todas sus variantes en una sola transacción. Devuelve el id del producto.';

revoke all on function public.create_producto_with_variantes(text, uuid, uuid, jsonb) from public;
revoke all on function public.create_producto_with_variantes(text, uuid, uuid, jsonb) from anon;
grant execute on function public.create_producto_with_variantes(text, uuid, uuid, jsonb) to authenticated;

-- RPC: actualizar producto y sincronizar variantes ------------------------------
-- Conserva los identificadores existentes que el cliente envíe. Las variantes
-- omitidas se eliminan (solo Admin); las nuevas se insertan. Todo ocurre en la
-- misma transacción que la actualización del producto.

create function public.update_producto_with_variantes(
  p_producto_id uuid,
  p_nombre text,
  p_tipo_prenda_id uuid,
  p_empresa_id uuid,
  p_variantes jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_nombre text;
  v_ids uuid[];
  v_item record;
  v_actualizada uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para actualizar productos.'
      using errcode = '42501';
  end if;

  v_nombre := public.validate_producto_nombre(p_nombre);

  if not exists (select 1 from public.productos p where p.id = p_producto_id) then
    raise exception 'El producto no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  select coalesce(
    pg_catalog.array_agg(payload.variante_id) filter (where payload.variante_id is not null),
    '{}'
  )
    into v_ids
  from public.producto_variantes_payload(p_variantes, true) as payload;

  -- Manager puede editar y agregar variantes, pero no eliminarlas.
  if v_role <> 'admin' and exists (
    select 1
    from public.producto_variantes v
    where v.producto_id = p_producto_id
      and not (v.id = any (v_ids))
  ) then
    raise exception 'Solo un administrador puede eliminar variantes de un producto.'
      using errcode = '42501';
  end if;

  delete from public.producto_variantes v
  where v.producto_id = p_producto_id
    and not (v.id = any (v_ids));

  for v_item in
    select payload.variante_id, payload.talla_id, payload.precio, payload.stock
    from public.producto_variantes_payload(p_variantes, true) as payload
  loop
    if v_item.variante_id is null then
      insert into public.producto_variantes (producto_id, talla_id, precio, stock)
      values (p_producto_id, v_item.talla_id, v_item.precio, v_item.stock);
    else
      v_actualizada := null;

      update public.producto_variantes v
         set talla_id = v_item.talla_id,
             precio = v_item.precio,
             stock = v_item.stock
       where v.id = v_item.variante_id
         and v.producto_id = p_producto_id
       returning v.id into v_actualizada;

      if v_actualizada is null then
        raise exception 'La variante indicada no pertenece a este producto.'
          using errcode = '22023';
      end if;
    end if;
  end loop;

  update public.productos p
     set nombre = v_nombre,
         tipo_prenda_id = p_tipo_prenda_id,
         empresa_id = p_empresa_id
   where p.id = p_producto_id;

  if not exists (
    select 1
    from public.producto_variantes v
    where v.producto_id = p_producto_id
  ) then
    raise exception 'El producto debe conservar al menos una variante.'
      using errcode = '23514';
  end if;
end;
$$;

comment on function public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb) is
  'Actualiza un producto y sincroniza sus variantes en una sola transacción, conservando los identificadores existentes.';

revoke all on function public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb) from public;
revoke all on function public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb) from anon;
grant execute on function public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb) to authenticated;

-- RLS y privilegios ------------------------------------------------------------

alter table public.productos enable row level security;
alter table public.producto_variantes enable row level security;

revoke all on public.productos from public;
revoke all on public.productos from anon;
revoke all on public.productos from authenticated;
grant select, insert, update, delete on public.productos to authenticated;

revoke all on public.producto_variantes from public;
revoke all on public.producto_variantes from anon;
revoke all on public.producto_variantes from authenticated;
grant select, insert, update, delete on public.producto_variantes to authenticated;

-- El rol de aplicación se lee de public.users mediante current_app_role().
-- El módulo /productos está reservado a Admin y Manager por la guardia de ruta;
-- RLS aplica exactamente la misma matriz.
--
-- DELETE queda restringido a Admin. Para authenticated el privilegio SQL existe
-- (PostgREST necesita poder solicitar el borrado) y RLS es el control efectivo:
-- Manager, User y anon no eliminan filas.

create policy "productos_select_admins_managers"
  on public.productos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "productos_insert_admins_managers"
  on public.productos
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "productos_update_admins_managers"
  on public.productos
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "productos_delete_admin"
  on public.productos
  for delete
  to authenticated
  using (public.current_app_role() = 'admin');

create policy "producto_variantes_select_admins_managers"
  on public.producto_variantes
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "producto_variantes_insert_admins_managers"
  on public.producto_variantes
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "producto_variantes_update_admins_managers"
  on public.producto_variantes
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "producto_variantes_delete_admin"
  on public.producto_variantes
  for delete
  to authenticated
  using (public.current_app_role() = 'admin');

commit;







