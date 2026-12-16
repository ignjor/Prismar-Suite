-- PRISMAR SUITE · Actualización de bases existentes: filtro «Todos» en pedidos
-- -----------------------------------------------------------------------------
-- Añade la categoría 'todos' a public.list_pedidos: devuelve todos los pedidos
-- activos (Activos, Atrasados y Entregados) y excluye los inactivos.
-- Equivalente a 20261216000000_pedidos_filtro_todos.sql.
--
-- Características:
--   * No elimina tablas, columnas ni datos existentes.
--   * Es idempotente: puede ejecutarse de nuevo sin efectos adicionales.
--   * No cambia las categorías existentes ni sus criterios de clasificación.
--
-- Requisitos:
--   * public.current_app_role() debe existir (RBAC de 20261212000000).
--   * public.pedidos y public.pedido_items deben existir (Pedidos de
--     20261213000500 y cantidad por línea de 20261213000700).
--
-- Ejecutar manualmente en el SQL Editor con un rol administrativo dentro de su
-- transacción. No se ejecutó contra el proyecto remoto.

begin;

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

  if v_categoria not in ('activos', 'atrasados', 'entregados', 'todos', 'inactivos') then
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
      or (v_categoria = 'todos' and p.activo)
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
