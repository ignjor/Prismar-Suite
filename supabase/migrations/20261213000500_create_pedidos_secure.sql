-- PRISMAR SUITE · Pedidos y productos del pedido: creación segura y RLS
-- -----------------------------------------------------------------------------
-- Implementa el módulo Pedidos sobre la arquitectura existente:
--
--   * public.pedidos       → pedido con número comercial permanente.
--   * public.pedido_items  → copias históricas de los productos del pedido.
--
-- Decisiones clave:
--   * numero_pedido BIGINT GENERATED ALWAYS AS IDENTITY (START 100001, STEP 1,
--     NO CYCLE): el número lo asigna PostgreSQL, nunca el cliente, y la
--     secuencia no retrocede aunque se eliminen pedidos o falle una transacción.
--   * Los productos del pedido son copias independientes del catálogo: no hay
--     FK hacia productos, producto_variantes, tallas, tipo_prenda ni empresas.
--   * La creación y la actualización son transaccionales (RPC), con validación
--     del catálogo vigente solo al agregar líneas nuevas.
--   * Los totales se calculan con SUM(pedido_items.precio); no se almacena una
--     columna total duplicada.
--   * RLS: lectura, alta y edición para Admin/Manager; eliminación solo Admin.
--
-- Depende de:
--   * 20261212000000_create_users_rbac.sql          (public.current_app_role()).
--   * 20261213000100_create_empresas_secure.sql     (public.empresas).
--   * 20261213000300_create_productos_secure.sql    (productos, variantes, tallas).

begin;

-- Validaciones puras -----------------------------------------------------------

-- Nombre del cliente: sin espacios externos, espacios internos colapsados a uno
-- y entre 1 y 120 caracteres. Se conserva el uso de mayúsculas y minúsculas.
create function public.validate_pedido_nombre_cliente(p_nombre text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_nombre text;
begin
  v_nombre := pg_catalog.regexp_replace(
    pg_catalog.btrim(coalesce(p_nombre, '')),
    '\s+',
    ' ',
    'g'
  );

  if v_nombre = '' then
    raise exception 'El nombre del cliente no puede estar vacío.'
      using errcode = '23514',
            hint = 'Ingresa el nombre de la persona que recibe el pedido.';
  end if;

  if pg_catalog.char_length(v_nombre) > 120 then
    raise exception 'El nombre del cliente admite como máximo 120 caracteres.'
      using errcode = '23514';
  end if;

  return v_nombre;
end;
$$;

comment on function public.validate_pedido_nombre_cliente(text) is
  'Normaliza el nombre del cliente: sin espacios externos, espacios internos simples y entre 1 y 120 caracteres.';

-- Estructura E.164. La validez real del número se comprueba en el frontend con
-- libphonenumber-js; PostgreSQL garantiza el formato almacenado.
create function public.validate_pedido_telefono(p_telefono text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_telefono text;
begin
  v_telefono := pg_catalog.btrim(coalesce(p_telefono, ''));

  if v_telefono !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'El teléfono del cliente debe tener formato internacional E.164.'
      using errcode = '23514',
            hint = 'Ejemplo: +56912345678.';
  end if;

  return v_telefono;
end;
$$;

comment on function public.validate_pedido_telefono(text) is
  'Valida la estructura E.164 del teléfono (+ y entre 7 y 15 dígitos, sin empezar en 0).';

revoke all on function public.validate_pedido_nombre_cliente(text) from public;
revoke all on function public.validate_pedido_nombre_cliente(text) from anon;
revoke all on function public.validate_pedido_telefono(text) from public;
revoke all on function public.validate_pedido_telefono(text) from anon;

grant execute on function public.validate_pedido_nombre_cliente(text) to authenticated;
grant execute on function public.validate_pedido_telefono(text) to authenticated;

-- Medidas personalizadas de una línea del pedido ------------------------------
-- Se almacenan como objeto JSON: { "CADERA": "20CM", "LARGO": "40CM" }.
-- Las claves se normalizan a UPPERCASE y sin espacios externos, se rechazan
-- duplicados después de normalizar, valores vacíos y longitudes excesivas.
-- Se admite {} cuando el tipo de prenda no requiere medidas.

create function public.pedido_item_medidas_normalize(p_medidas jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_medidas jsonb;
  v_clave text;
  v_clave_normalizada text;
  v_valor jsonb;
  v_claves text[] := '{}';
  v_salida jsonb := '{}'::jsonb;
begin
  v_medidas := coalesce(p_medidas, '{}'::jsonb);

  if pg_catalog.jsonb_typeof(v_medidas) <> 'object' then
    raise exception 'Las medidas deben enviarse como un objeto JSON.'
      using errcode = '22023';
  end if;

  if (
    select pg_catalog.count(*)
    from pg_catalog.jsonb_object_keys(v_medidas) as t(clave)
  ) > 10 then
    raise exception 'Un producto admite como máximo 10 medidas.'
      using errcode = '23514';
  end if;

  for v_clave, v_valor in
    select m.key, m.value
    from pg_catalog.jsonb_each(v_medidas) as m(key, value)
  loop
    v_clave_normalizada := pg_catalog.upper(pg_catalog.btrim(v_clave));

    if v_clave_normalizada = '' or pg_catalog.char_length(v_clave_normalizada) > 60 then
      raise exception 'Cada nombre de medida debe tener entre 1 y 60 caracteres.'
        using errcode = '23514';
    end if;

    if pg_catalog.array_position(v_claves, v_clave_normalizada) is not null then
      raise exception 'No puedes repetir la misma medida después de normalizarla.'
        using errcode = '23505';
    end if;

    if pg_catalog.jsonb_typeof(v_valor) <> 'string' then
      raise exception 'Cada medida debe tener un valor de texto.'
        using errcode = '22023';
    end if;

    if pg_catalog.btrim(v_valor #>> '{}') = ''
      or pg_catalog.char_length(pg_catalog.btrim(v_valor #>> '{}')) > 60 then
      raise exception 'Cada valor de medida debe tener entre 1 y 60 caracteres.'
        using errcode = '23514';
    end if;

    v_claves := pg_catalog.array_append(v_claves, v_clave_normalizada);
    v_salida := v_salida || pg_catalog.jsonb_build_object(
      v_clave_normalizada,
      pg_catalog.btrim(v_valor #>> '{}')
    );
  end loop;

  return v_salida;
end;
$$;

comment on function public.pedido_item_medidas_normalize(jsonb) is
  'Normaliza y valida las medidas de una línea: objeto JSON, claves UPPERCASE sin duplicados, valores de texto y máximo 10.';

-- Predicado inmutable que respalda la restricción CHECK aunque el trigger no se
-- ejecute. No lanza excepciones: solo devuelve si la forma es canónica.
create function public.pedido_item_medidas_valid(p_medidas jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_medidas is null or pg_catalog.jsonb_typeof(p_medidas) <> 'object' then false
    when (
      select pg_catalog.count(*)
      from pg_catalog.jsonb_object_keys(p_medidas) as t(clave)
    ) > 10 then false
    when exists (
      select 1
      from pg_catalog.jsonb_each(p_medidas) as m(clave, valor)
      where pg_catalog.jsonb_typeof(m.valor) <> 'string'
        or pg_catalog.btrim(m.clave) = ''
        or m.clave <> pg_catalog.upper(pg_catalog.btrim(m.clave))
        or pg_catalog.char_length(m.clave) > 60
        or pg_catalog.btrim(m.valor #>> '{}') = ''
        or pg_catalog.char_length(pg_catalog.btrim(m.valor #>> '{}')) > 60
    ) then false
    else true
  end;
$$;

comment on function public.pedido_item_medidas_valid(jsonb) is
  'Indica si las medidas ya están en forma canónica: objeto, claves UPPERCASE, valores de texto y máximo 10.';

revoke all on function public.pedido_item_medidas_normalize(jsonb) from public;
revoke all on function public.pedido_item_medidas_normalize(jsonb) from anon;
revoke all on function public.pedido_item_medidas_valid(jsonb) from public;
revoke all on function public.pedido_item_medidas_valid(jsonb) from anon;

grant execute on function public.pedido_item_medidas_normalize(jsonb) to authenticated;
grant execute on function public.pedido_item_medidas_valid(jsonb) to authenticated;

-- Tablas ----------------------------------------------------------------------

create table public.pedidos (
  id uuid not null default gen_random_uuid(),
  numero_pedido bigint
    generated always as identity (start with 100001 increment by 1 minvalue 100001 no cycle),
  nombre_cliente text not null,
  telefono_cliente text not null,
  fecha_entrega date not null,
  entregado boolean not null default false,
  empresa_id uuid,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint pedidos_pkey primary key (id),
  constraint pedidos_numero_pedido_unique unique (numero_pedido),
  constraint pedidos_empresa_id_fkey
    foreign key (empresa_id) references public.empresas (id) on delete restrict,
  constraint pedidos_nombre_cliente_check check (
    nombre_cliente = regexp_replace(btrim(nombre_cliente), '\s+', ' ', 'g')
    and char_length(nombre_cliente) between 1 and 120
  ),
  constraint pedidos_telefono_cliente_check check (
    telefono_cliente = btrim(telefono_cliente)
    and telefono_cliente ~ '^\+[1-9][0-9]{6,14}$'
  )
);

comment on table public.pedidos is
  'Pedido de un cliente de Prismar. Mantiene el número comercial permanente y el estado de entrega.';

comment on column public.pedidos.numero_pedido is
  'Número comercial permanente asignado por PostgreSQL (IDENTITY). Empieza en 100001, incrementa de 1 y no cicla ni reutiliza números.';

comment on column public.pedidos.telefono_cliente is
  'Teléfono en formato internacional E.164, por ejemplo +56912345678.';

comment on column public.pedidos.fecha_entrega is
  'Fecha calendario de entrega (DATE, sin hora). Los cálculos usan la zona America/Santiago.';

comment on column public.pedidos.empresa_id is
  'Empresa o colegio opcional del pedido. ON DELETE RESTRICT: no se puede eliminar una empresa usada en pedidos.';

comment on column public.pedidos.entregado is
  'Entrega global del pedido. Solo puede ser true cuando todas sus líneas están completas.';

comment on column public.pedidos.activo is
  'false desactiva el pedido sin borrar datos ni productos; se usa para desactivar y reactivar.';

create table public.pedido_items (
  id uuid not null default gen_random_uuid(),
  pedido_id uuid not null,
  nombre text not null,
  tipo_prenda text,
  medidas jsonb not null default '{}'::jsonb,
  empresa text,
  talla text not null,
  precio numeric(12, 0) not null,
  completo boolean not null default false,
  created_at timestamptz not null default now(),

  constraint pedido_items_pkey primary key (id),
  constraint pedido_items_pedido_id_fkey
    foreign key (pedido_id) references public.pedidos (id) on delete cascade,
  constraint pedido_items_nombre_check check (
    char_length(btrim(nombre)) between 1 and 120
  ),
  constraint pedido_items_talla_check check (
    talla = btrim(talla) and char_length(talla) between 1 and 40
  ),
  constraint pedido_items_precio_check check (precio >= 0),
  constraint pedido_items_medidas_object_check check (
    jsonb_typeof(medidas) = 'object'
  ),
  constraint pedido_items_medidas_canonical_check check (
    public.pedido_item_medidas_valid(medidas)
  )
);

comment on table public.pedido_items is
  'Copia histórica e independiente de cada producto agregado a un pedido. No tiene FK hacia el catálogo.';

comment on column public.pedido_items.nombre is
  'Nombre del producto copiado al crear la línea. No cambia si el catálogo cambia.';

comment on column public.pedido_items.tipo_prenda is
  'Nombre del tipo de prenda copiado al crear la línea.';

comment on column public.pedido_items.empresa is
  'Nombre de la empresa copiado al crear la línea (texto, no una relación).';

comment on column public.pedido_items.talla is
  'Talla copiada como texto, no como FK al catálogo.';

comment on column public.pedido_items.medidas is
  'Valores personalizados de medidas del cliente, por ejemplo {"CADERA":"20CM"}.';

comment on column public.pedido_items.precio is
  'Importe de la línea en pesos chilenos enteros y no negativos. El total del pedido es SUM(precio).';

comment on column public.pedido_items.completo is
  'Indica si la prenda de esta línea está terminada. Es independiente de pedidos.entregado.';

-- Índices respaldados por las consultas reales --------------------------------
create index pedidos_categoria_idx
  on public.pedidos (activo, entregado, fecha_entrega);

create index pedidos_orden_idx
  on public.pedidos (fecha_entrega asc, numero_pedido desc);

create index pedidos_empresa_id_idx
  on public.pedidos (empresa_id);

create index pedido_items_pedido_id_idx
  on public.pedido_items (pedido_id);

-- Triggers de fechas, normalización y protección ------------------------------

create function public.set_pedidos_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- clock_timestamp() refleja el instante real (now() no cambia dentro de una
  -- misma transacción).
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_pedidos_timestamps() is
  'Mantiene created_at y updated_at de public.pedidos; ignora los valores enviados por el cliente.';

create trigger pedidos_set_timestamps
  before insert or update on public.pedidos
  for each row
  execute function public.set_pedidos_timestamps();

create function public.normalize_pedidos_datos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nombre_cliente := public.validate_pedido_nombre_cliente(new.nombre_cliente);
  new.telefono_cliente := public.validate_pedido_telefono(new.telefono_cliente);
  return new;
end;
$$;

comment on function public.normalize_pedidos_datos() is
  'Normaliza nombre y teléfono del pedido antes de las restricciones.';

create trigger pedidos_normalize_datos
  before insert or update of nombre_cliente, telefono_cliente on public.pedidos
  for each row
  execute function public.normalize_pedidos_datos();

-- El número es un identificador comercial permanente. GENERATED ALWAYS ya
-- impide asignarlo; este trigger añade un mensaje explícito y protege el
-- invariante si la columna cambiara de definición.
create function public.prevent_pedido_numero_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.numero_pedido is distinct from old.numero_pedido then
    raise exception 'El número de pedido es permanente y no puede modificarse.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.prevent_pedido_numero_update() is
  'Impide modificar public.pedidos.numero_pedido.';

create trigger pedidos_prevent_numero_update
  before update of numero_pedido on public.pedidos
  for each row
  execute function public.prevent_pedido_numero_update();

-- Un pedido entregado no se reabre ni se edita: solo puede desactivarse o
-- reactivarse. Los productos de un pedido entregado tampoco cambian.
create function public.guard_pedido_entregado_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.entregado then
    if new.entregado = false then
      raise exception 'Un pedido entregado no puede reabrirse.'
        using errcode = '23514';
    end if;

    if new.nombre_cliente is distinct from old.nombre_cliente
      or new.telefono_cliente is distinct from old.telefono_cliente
      or new.fecha_entrega is distinct from old.fecha_entrega
      or new.empresa_id is distinct from old.empresa_id then
      raise exception 'Un pedido entregado ya no puede modificarse; solo puede desactivarse o reactivarse.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.guard_pedido_entregado_update() is
  'Bloquea la reapertura y la edición de los datos de un pedido entregado.';

create trigger pedidos_guard_entregado
  before update on public.pedidos
  for each row
  execute function public.guard_pedido_entregado_update();

create function public.guard_pedido_items_entregado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_entregado boolean;
  v_pedido_id uuid;
begin
  -- La RPC delete_pedido autoriza el borrado en cascada de un pedido entregado.
  -- La marca es transaccional y no está expuesta a los clientes.
  if tg_op = 'DELETE'
    and coalesce(
      pg_catalog.current_setting('prismar.autoriza_borrado_pedido', true),
      ''
    ) = 'on' then
    return old;
  end if;

  if tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;

    if tg_op = 'UPDATE' and new.pedido_id is distinct from old.pedido_id then
      raise exception 'Una línea no puede cambiar de pedido.'
        using errcode = '22023';
    end if;
  end if;

  select p.entregado into v_entregado
  from public.pedidos p
  where p.id = v_pedido_id;

  -- Sin pedido no hay nada que proteger (borrado en cascada).
  if v_entregado is true then
    raise exception 'Los productos de un pedido entregado no pueden modificarse.'
      using errcode = '23514';
  end if;

  return coalesce(new, old);
end;
$$;

comment on function public.guard_pedido_items_entregado() is
  'Impide insertar, editar o quitar líneas de un pedido entregado.';

create trigger pedido_items_guard_entregado
  before insert or update or delete on public.pedido_items
  for each row
  execute function public.guard_pedido_items_entregado();

-- Normalización de medidas al escribir directamente en la tabla.
create function public.normalize_pedido_items_medidas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.medidas := public.pedido_item_medidas_normalize(new.medidas);
  return new;
end;
$$;

comment on function public.normalize_pedido_items_medidas() is
  'Normaliza y valida pedido_items.medidas antes de las restricciones.';

create trigger pedido_items_normalize_medidas
  before insert or update of medidas on public.pedido_items
  for each row
  execute function public.normalize_pedido_items_medidas();

-- Cualquier cambio de una línea refresca la fecha del pedido.
create function public.touch_pedido_from_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.pedidos
       set updated_at = pg_catalog.clock_timestamp()
     where id = old.pedido_id;

    return null;
  end if;

  update public.pedidos
     set updated_at = pg_catalog.clock_timestamp()
   where id = new.pedido_id;

  if tg_op = 'UPDATE' and old.pedido_id is distinct from new.pedido_id then
    update public.pedidos
       set updated_at = pg_catalog.clock_timestamp()
     where id = old.pedido_id;
  end if;

  return null;
end;
$$;

comment on function public.touch_pedido_from_item() is
  'Actualiza public.pedidos.updated_at cuando cambia cualquiera de sus líneas.';

create trigger pedido_items_touch_pedido
  after insert or update or delete on public.pedido_items
  for each row
  execute function public.touch_pedido_from_item();

-- Invariantes diferidos --------------------------------------------------------
-- Se evalúan al confirmar la transacción, de modo que la RPC puede insertar el
-- pedido, sus líneas y el estado de entrega en una sola operación.

create function public.assert_pedido_integridad(p_pedido_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_entregado boolean;
begin
  if p_pedido_id is null then
    return;
  end if;

  select p.entregado into v_entregado
  from public.pedidos p
  where p.id = p_pedido_id;

  -- Sin pedido no hay nada que comprobar (borrado en cascada).
  if not found then
    return;
  end if;

  if not exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
  ) then
    raise exception 'El pedido debe tener al menos un producto.'
      using errcode = '23514',
            hint = 'Agrega productos antes de guardar el pedido.';
  end if;

  if v_entregado and exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
      and i.completo = false
  ) then
    raise exception 'No se puede entregar un pedido con productos incompletos.'
      using errcode = '23514',
            hint = 'Marca todos los productos como completos antes de entregar.';
  end if;
end;
$$;

comment on function public.assert_pedido_integridad(uuid) is
  'Verifica que el pedido conserva al menos una línea y que entregado solo es true con todas las líneas completas.';

create function public.check_pedido_integridad()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pedido_id uuid;
begin
  if tg_table_name = 'pedidos' then
    v_pedido_id := new.id;
  elsif tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;
  end if;

  perform public.assert_pedido_integridad(v_pedido_id);
  return null;
end;
$$;

comment on function public.check_pedido_integridad() is
  'Constraint trigger diferido sobre pedido_items: mantiene los invariantes del pedido padre.';

create constraint trigger pedidos_integridad
  after insert or update on public.pedidos
  deferrable initially deferred
  for each row
  execute function public.check_pedido_integridad();

create constraint trigger pedido_items_integridad
  after insert or update or delete on public.pedido_items
  deferrable initially deferred
  for each row
  execute function public.check_pedido_integridad();

revoke all on function public.set_pedidos_timestamps() from public;
revoke all on function public.set_pedidos_timestamps() from anon;
revoke all on function public.normalize_pedidos_datos() from public;
revoke all on function public.normalize_pedidos_datos() from anon;
revoke all on function public.prevent_pedido_numero_update() from public;
revoke all on function public.prevent_pedido_numero_update() from anon;
revoke all on function public.guard_pedido_entregado_update() from public;
revoke all on function public.guard_pedido_entregado_update() from anon;
revoke all on function public.guard_pedido_items_entregado() from public;
revoke all on function public.guard_pedido_items_entregado() from anon;
revoke all on function public.normalize_pedido_items_medidas() from public;
revoke all on function public.normalize_pedido_items_medidas() from anon;
revoke all on function public.touch_pedido_from_item() from public;
revoke all on function public.touch_pedido_from_item() from anon;
revoke all on function public.assert_pedido_integridad(uuid) from public;
revoke all on function public.assert_pedido_integridad(uuid) from anon;
grant execute on function public.assert_pedido_integridad(uuid) to authenticated;
revoke all on function public.check_pedido_integridad() from public;
revoke all on function public.check_pedido_integridad() from anon;

-- Payload de líneas ------------------------------------------------------------
-- Valida y tipa el JSON recibido por las RPC sin SQL dinámico. Acepta:
--   * Alta:     { producto_id, variante_id, medidas?, precio, completo? }
--   * Edición:  { id, medidas?, precio, completo? }  (copia histórica)
--               { producto_id, variante_id, medidas?, precio, completo? }
-- Devuelve una fila por línea. La RPC de actualización comprueba después que
-- los id existentes pertenecen al pedido editado.

create function public.pedido_items_payload(p_items jsonb, p_permitir_id boolean)
returns table (
  item_id uuid,
  producto_id uuid,
  variante_id uuid,
  medidas jsonb,
  precio numeric,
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
  v_completo boolean;
  v_item_ids uuid[] := '{}';
  v_producto_ids uuid[] := '{}';
  v_variante_ids uuid[] := '{}';
  v_medidas_list jsonb[] := '{}';
  v_precios numeric[] := '{}';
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
      where t.clave not in ('producto_id', 'variante_id', 'medidas', 'precio', 'completo')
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

    if v_item ? 'completo' then
      if pg_catalog.jsonb_typeof(v_item -> 'completo') <> 'boolean' then
        raise exception 'El estado completo de la línea debe ser booleano.'
          using errcode = '22023';
      end if;

      v_completo := (v_item ->> 'completo')::boolean;
    else
      v_completo := null;
    end if;

    -- null significa «no se envía»: en una línea existente se conserva el valor
    -- actual y en una línea nueva se usa el objeto vacío / false.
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
    v_completos := pg_catalog.array_append(v_completos, v_completo);
  end loop;

  for v_indice in 1 .. v_total loop
    item_id := v_item_ids[v_indice];
    producto_id := v_producto_ids[v_indice];
    variante_id := v_variante_ids[v_indice];
    medidas := v_medidas_list[v_indice];
    precio := v_precios[v_indice];
    completo := v_completos[v_indice];
    return next;
  end loop;
end;
$$;

comment on function public.pedido_items_payload(jsonb, boolean) is
  'Valida y tipa las líneas de un pedido: array no vacío, campos permitidos, precios enteros, medidas normalizadas y producto/variante para líneas nuevas.';

revoke all on function public.pedido_items_payload(jsonb, boolean) from public;
revoke all on function public.pedido_items_payload(jsonb, boolean) from anon;
revoke all on function public.pedido_items_payload(jsonb, boolean) from authenticated;

-- Copia histórica desde el catálogo vigente ----------------------------------
-- Solo se usa al agregar una línea nueva. Devuelve los textos que se copiarán
-- y exige que el producto esté activo y que la variante le pertenezca.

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

-- RPC: crear pedido con sus productos (una sola transacción) -------------------
-- SECURITY DEFINER justificado: las tablas de pedidos revocan INSERT/UPDATE/
-- DELETE a authenticated para que las líneas solo se gestionen mediante estas
-- operaciones controladas. La función comprueba explícitamente el rol con
-- public.current_app_role(), usa search_path = '' y referencias calificadas.
-- El número de pedido lo asigna la identidad de PostgreSQL.

create function public.create_pedido_with_items(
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

  -- Valida todo el array antes de escribir. Un array vacío, un precio inválido
  -- o una medida no canónica aborta la operación completa.
  perform pg_catalog.count(*)
  from public.pedido_items_payload(p_items, false) as payload;

  insert into public.pedidos (nombre_cliente, telefono_cliente, fecha_entrega, empresa_id)
  values (v_nombre, v_telefono, p_fecha_entrega, p_empresa_id)
  returning id into v_pedido_id;

  for v_item in
    select payload.producto_id, payload.variante_id, payload.medidas, payload.precio, payload.completo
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
  'Crea un pedido y todas sus líneas en una sola transacción, copiando el catálogo vigente y asignando el número por identidad.';

revoke all on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb) from public;
revoke all on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb) from anon;
grant execute on function public.create_pedido_with_items(text, text, date, uuid, boolean, jsonb) to authenticated;

-- RPC: actualizar pedido y sincronizar sus productos ---------------------------
-- Conserva las copias históricas de las líneas existentes (solo permite editar
-- medidas, precio y completo), agrega líneas nuevas desde el catálogo vigente y
-- elimina las omitidas. Todo ocurre en una sola transacción. Un pedido entregado
-- no puede modificarse.

create function public.update_pedido_with_items(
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

  -- Todas las líneas existentes deben pertenecer al pedido que se edita.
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

  -- Quita las líneas omitidas. Los estados y valores de las conservadas no se
  -- tocan salvo que el payload los modifique expresamente.
  delete from public.pedido_items i
  where i.pedido_id = p_pedido_id
    and not (i.id = any (v_item_ids));

  for v_item in
    select payload.item_id, payload.producto_id, payload.variante_id,
           payload.medidas, payload.precio, payload.completo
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
        coalesce(v_item.completo, false)
      );
    else
      v_actualizada := null;

      update public.pedido_items i
         set medidas = coalesce(v_item.medidas, i.medidas),
             precio = v_item.precio,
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
  'Actualiza un pedido y sincroniza sus líneas en una sola transacción, conservando las copias históricas de las líneas mantenidas.';

revoke all on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb) from public;
revoke all on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb) from anon;
grant execute on function public.update_pedido_with_items(uuid, text, text, date, uuid, boolean, jsonb) to authenticated;

-- RPC: desactivar o reactivar un pedido ---------------------------------------
-- Operación controlada: no borra datos, no modifica productos ni la fecha. Un
-- pedido entregado también puede desactivarse y reactivarse.

create function public.set_pedido_activo(p_pedido_id uuid, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_actualizado uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para cambiar el estado de pedidos.'
      using errcode = '42501';
  end if;

  if p_activo is null then
    raise exception 'El estado activo del pedido es obligatorio.'
      using errcode = '23514';
  end if;

  update public.pedidos p
     set activo = p_activo
   where p.id = p_pedido_id
   returning p.id into v_actualizado;

  if v_actualizado is null then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.set_pedido_activo(uuid, boolean) is
  'Desactiva o reactiva un pedido sin borrar datos ni modificar sus productos.';

revoke all on function public.set_pedido_activo(uuid, boolean) from public;
revoke all on function public.set_pedido_activo(uuid, boolean) from anon;
grant execute on function public.set_pedido_activo(uuid, boolean) to authenticated;

-- RPC: eliminar definitivamente un pedido (solo Admin) ------------------------
-- La FK ON DELETE CASCADE elimina las líneas. No se reutiliza el número.

create function public.delete_pedido(p_pedido_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_eliminado uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role <> 'admin' then
    raise exception 'Solo un administrador puede eliminar pedidos.'
      using errcode = '42501';
  end if;

  -- Autoriza el borrado en cascada de las líneas de un pedido entregado.
  perform pg_catalog.set_config('prismar.autoriza_borrado_pedido', 'on', true);

  delete from public.pedidos p
  where p.id = p_pedido_id
  returning p.id into v_eliminado;

  perform pg_catalog.set_config('prismar.autoriza_borrado_pedido', 'off', true);

  if v_eliminado is null then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.delete_pedido(uuid) is
  'Elimina definitivamente un pedido y sus líneas en cascada. Solo Admin.';

revoke all on function public.delete_pedido(uuid) from public;
revoke all on function public.delete_pedido(uuid) from anon;
grant execute on function public.delete_pedido(uuid) to authenticated;

-- Consultas de listado y contadores -------------------------------------------
-- La clasificación se calcula en el servidor con una fecha de referencia de
-- America/Santiago validada por el frontend (YYYY-MM-DD). Las categorías son
-- excluyentes y respetan la prioridad Inactivos > Entregados > Atrasados > Activos.

create function public.pedidos_resumen(p_fecha_referencia date)
returns table (activos bigint, atrasados bigint, entregados bigint, inactivos bigint)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para consultar pedidos.'
      using errcode = '42501';
  end if;

  if p_fecha_referencia is null then
    raise exception 'La fecha de referencia es obligatoria.'
      using errcode = '23514';
  end if;

  return query
  select
    count(*) filter (
      where p.activo and not p.entregado and p.fecha_entrega >= p_fecha_referencia
    )::bigint as activos,
    count(*) filter (
      where p.activo and not p.entregado and p.fecha_entrega < p_fecha_referencia
    )::bigint as atrasados,
    count(*) filter (
      where p.activo and p.entregado
    )::bigint as entregados,
    count(*) filter (
      where not p.activo
    )::bigint as inactivos
  from public.pedidos p;
end;
$$;

comment on function public.pedidos_resumen(date) is
  'Cuenta los pedidos de cada categoría con una sola consulta agregada y una fecha de referencia de Santiago.';

revoke all on function public.pedidos_resumen(date) from public;
revoke all on function public.pedidos_resumen(date) from anon;
grant execute on function public.pedidos_resumen(date) to authenticated;

create function public.list_pedidos(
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

  -- La búsqueda por número admite PED-100001 y 100001. El resto se trata como
  -- texto parcial sobre el cliente o la empresa, escapando los comodines.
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
    coalesce(pg_catalog.sum(i.precio), 0)::numeric as total,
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
  'Listado paginado por categoría, con búsqueda por cliente, empresa o número y total agregado sin consultas N+1.';

revoke all on function public.list_pedidos(text, text, date, integer, integer) from public;
revoke all on function public.list_pedidos(text, text, date, integer, integer) from anon;
grant execute on function public.list_pedidos(text, text, date, integer, integer) to authenticated;

-- RLS y privilegios ------------------------------------------------------------

alter table public.pedidos enable row level security;
alter table public.pedido_items enable row level security;

revoke all on public.pedidos from public;
revoke all on public.pedidos from anon;
revoke all on public.pedidos from authenticated;

-- Las escrituras solo se realizan mediante las RPC controladas. authenticated
-- conserva SELECT para el listado y el detalle; RLS filtra las filas.
grant select on public.pedidos to authenticated;

revoke all on public.pedido_items from public;
revoke all on public.pedido_items from anon;
revoke all on public.pedido_items from authenticated;
grant select on public.pedido_items to authenticated;

-- La matriz es la misma que la del módulo Productos:
--   * SELECT / INSERT / UPDATE: Admin y Manager.
--   * DELETE de pedidos: solo Admin.
-- Las líneas se gestionan mediante las RPC del pedido; aun así Manager
-- conserva DELETE sobre pedido_items porque la RPC de actualización elimina las
-- líneas omitidas. Los invariantes diferidos impiden dejar un pedido vacío y el
-- trigger de entrega impide tocar las líneas de un pedido entregado.

create policy "pedidos_select_admins_managers"
  on public.pedidos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_insert_admins_managers"
  on public.pedidos
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_update_admins_managers"
  on public.pedidos
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedidos_delete_admin"
  on public.pedidos
  for delete
  to authenticated
  using (public.current_app_role() = 'admin');

create policy "pedido_items_select_admins_managers"
  on public.pedido_items
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "pedido_items_insert_admins_managers"
  on public.pedido_items
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedido_items_update_admins_managers"
  on public.pedido_items
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "pedido_items_delete_admins_managers"
  on public.pedido_items
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;
