-- PRISMAR SUITE · Productos del pedido (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a:
--   * supabase/migrations/20261213000500_create_pedidos_secure.sql (tabla, triggers y RLS)
--   * supabase/migrations/20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql (medidas vacías)
--   * supabase/migrations/20261213000700_pedido_items_cantidad.sql (cantidad por línea)
-- Requiere: 07_pedidos.sql

begin;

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
  v_valor_texto text;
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

    v_valor_texto := pg_catalog.btrim(v_valor #>> '{}');

    -- El valor puede quedar vacío mientras el pedido está pendiente; solo se
    -- conserva el límite máximo de longitud.
    if pg_catalog.char_length(v_valor_texto) > 60 then
      raise exception 'Cada valor de medida admite como máximo 60 caracteres.'
        using errcode = '23514';
    end if;

    v_claves := pg_catalog.array_append(v_claves, v_clave_normalizada);
    v_salida := v_salida || pg_catalog.jsonb_build_object(
      v_clave_normalizada,
      v_valor_texto
    );
  end loop;

  return v_salida;
end;
$$;

comment on function public.pedido_item_medidas_normalize(jsonb) is
  'Normaliza y valida las medidas de una línea: objeto JSON, claves UPPERCASE sin duplicados, valores de texto que pueden estar vacíos y máximo 10.';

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
        or pg_catalog.char_length(pg_catalog.btrim(m.valor #>> '{}')) > 60
    ) then false
    else true
  end;
$$;

comment on function public.pedido_item_medidas_valid(jsonb) is
  'Indica si las medidas ya están en forma canónica: objeto, claves UPPERCASE, valores de texto que pueden estar vacíos y máximo 10.';

revoke all on function public.pedido_item_medidas_normalize(jsonb) from public;
revoke all on function public.pedido_item_medidas_normalize(jsonb) from anon;
revoke all on function public.pedido_item_medidas_valid(jsonb) from public;
revoke all on function public.pedido_item_medidas_valid(jsonb) from anon;

grant execute on function public.pedido_item_medidas_normalize(jsonb) to authenticated;
grant execute on function public.pedido_item_medidas_valid(jsonb) to authenticated;

create table public.pedido_items (
  id uuid not null default gen_random_uuid(),
  pedido_id uuid not null,
  nombre text not null,
  tipo_prenda text,
  medidas jsonb not null default '{}'::jsonb,
  empresa text,
  talla text not null,
  precio numeric(12, 0) not null,
  cantidad integer not null default 1,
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
  constraint pedido_items_cantidad_check check (cantidad >= 1),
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
  'Valores personalizados de medidas del cliente, por ejemplo {"CADERA":"20CM"}. Admite valores vacíos mientras el pedido está pendiente.';

comment on column public.pedido_items.cantidad is
  'Cantidad de unidades de la línea: entero positivo. El importe de la línea es precio × cantidad.';

comment on column public.pedido_items.precio is
  'Importe de la línea en pesos chilenos enteros y no negativos. El total del pedido es SUM(precio).';

comment on column public.pedido_items.completo is
  'Indica si la prenda de esta línea está terminada. Es independiente de pedidos.entregado.';

create index pedido_items_pedido_id_idx
  on public.pedido_items (pedido_id);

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

create constraint trigger pedido_items_integridad
  after insert or update or delete on public.pedido_items
  deferrable initially deferred
  for each row
  execute function public.check_pedido_integridad();

revoke all on function public.guard_pedido_items_entregado() from public;
revoke all on function public.guard_pedido_items_entregado() from anon;
revoke all on function public.normalize_pedido_items_medidas() from public;
revoke all on function public.normalize_pedido_items_medidas() from anon;
revoke all on function public.touch_pedido_from_item() from public;
revoke all on function public.touch_pedido_from_item() from anon;

-- RLS y privilegios de public.pedido_items
alter table public.pedido_items enable row level security;

revoke all on public.pedido_items from public;
revoke all on public.pedido_items from anon;
revoke all on public.pedido_items from authenticated;
grant select on public.pedido_items to authenticated;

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
