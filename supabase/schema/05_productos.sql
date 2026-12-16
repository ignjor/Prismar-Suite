-- PRISMAR SUITE · Productos (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a: supabase/migrations/20261213000300_create_productos_secure.sql
-- (tabla public.productos y objetos propios).
-- Requiere: 01_users.sql, 02_tallas.sql, 03_empresas.sql, 04_tipo_prenda.sql

begin;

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

create index productos_empresa_id_idx
  on public.productos (empresa_id);

create index productos_tipo_prenda_id_idx
  on public.productos (tipo_prenda_id);

-- Ordenación estable del listado: actualizado primero, con criterios secundarios.
create index productos_updated_at_idx
  on public.productos (updated_at desc, created_at desc, id desc);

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

-- RLS y privilegios de public.productos
alter table public.productos enable row level security;

revoke all on public.productos from public;
revoke all on public.productos from anon;
revoke all on public.productos from authenticated;
grant select, insert, update, delete on public.productos to authenticated;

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

commit;
