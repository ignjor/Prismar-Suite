-- PRISMAR SUITE · Limpieza de datos de prueba del Dashboard
-- -----------------------------------------------------------------------------
-- Qué hace:
--   Elimina exclusivamente los registros creados por
--   supabase/snippets/dashboard_demo_seed.sql:
--     * Pagos con prefijo d3a00002- asociados a los 50 pedidos reservados.
--     * Líneas con prefijo d3a00001- asociadas a los 50 pedidos reservados.
--     * Los 50 pedidos d3a00000-0000-4000-8000-000000000001 .. ...000000000050.
--
-- Garantías:
--   * No usa borrados totales de tabla ni borrados por fecha o por rangos
--     compartidos con datos reales. Solo toca identificadores de la prueba.
--   * No elimina productos, tallas, empresas, cuentas bancarias ni usuarios.
--   * No modifica el esquema, RLS, RPC, triggers ni catálogos.
--   * Comprueba que no existan líneas o pagos ajenos bajo los pedidos de
--     prueba ni registros reservados fuera de esos pedidos; si detecta una
--     inconsistencia, aborta sin eliminar nada.
--   * Usa transacción: cualquier error revierte toda la limpieza.
--   * Es idempotente: si ya no existen los datos de prueba termina sin errores
--     e informa 0 registros eliminados.
--   * Marca transaccionalmente prismar.autoriza_borrado_pedido = 'on' (misma
--     marca que usa la RPC delete_pedido) para poder borrar líneas de pedidos
--     de prueba que fueron creados como entregados; al terminar la restablece.
--
-- Cómo usarlo:
--   Ejecutar este archivo completo en el SQL Editor de Supabase después de
--   dashboard_demo_seed.sql (o si el seed quedó a medias, aunque el seed es
--   transaccional y no deja restos). No depende de variables ni tablas
--   temporales creadas por el script de inserción.

begin;

do $$
declare
  v_pedidos uuid[] := array(
    select ('d3a00000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
    from generate_series(1, 50) as g
  );

  v_pedidos_existentes integer;
  v_items_existentes integer;
  v_pagos_existentes integer;
  v_ajenos integer;
  v_pedidos_eliminados integer := 0;
  v_items_eliminados integer := 0;
  v_pagos_eliminados integer := 0;
begin
  if to_regclass('public.pedidos') is null
    or to_regclass('public.pedido_items') is null
    or to_regclass('public.pagos') is null then
    raise exception 'Faltan tablas requeridas (pedidos, pedido_items o pagos). No se eliminó ningún dato.';
  end if;

  perform set_config('dashboard_demo.cleanup_resumen', '{}', false);

  -- 1. Verificaciones de seguridad previas a cualquier eliminación
  --    a) Ningún registro con prefijo reservado puede pertenecer a un pedido
  --       que no sea uno de los 50 pedidos de prueba.
  if exists (
    select 1
    from public.pedido_items i
    where i.id::text like 'd3a00001-%'
      and not (i.pedido_id = any(v_pedidos))
  ) then
    raise exception 'Se encontraron líneas con prefijo reservado d3a00001- que no pertenecen a los 50 pedidos de prueba. Limpieza abortada para no eliminar datos ajenos.';
  end if;

  if exists (
    select 1
    from public.pagos pa
    where pa.id::text like 'd3a00002-%'
      and not (pa.pedido_id = any(v_pedidos))
  ) then
    raise exception 'Se encontraron pagos con prefijo reservado d3a00002- que no pertenecen a los 50 pedidos de prueba. Limpieza abortada para no eliminar datos ajenos.';
  end if;

  --    b) Los pedidos de prueba no pueden tener líneas o pagos ajenos creados
  --       por otros medios (por ejemplo, desde la aplicación).
  select count(*) into v_ajenos
  from public.pedido_items i
  where i.pedido_id = any(v_pedidos)
    and i.id::text not like 'd3a00001-%';

  if v_ajenos > 0 then
    raise exception 'Los pedidos de prueba tienen % líneas que no fueron creadas por dashboard_demo_seed.sql. Limpieza abortada para no eliminar registros ajenos.', v_ajenos;
  end if;

  select count(*) into v_ajenos
  from public.pagos pa
  where pa.pedido_id = any(v_pedidos)
    and pa.id::text not like 'd3a00002-%';

  if v_ajenos > 0 then
    raise exception 'Los pedidos de prueba tienen % pagos que no fueron creados por dashboard_demo_seed.sql. Limpieza abortada para no eliminar registros ajenos.', v_ajenos;
  end if;

  if to_regclass('public.notas') is not null then
    select count(*) into v_ajenos
    from public.notas n
    where n.pedido_id = any(v_pedidos);

    if v_ajenos > 0 then
      raise exception 'Los pedidos de prueba tienen % notas del taller que no fueron creadas por dashboard_demo_seed.sql. Limpieza abortada para no eliminar registros ajenos.', v_ajenos;
    end if;
  end if;

  -- 2. Conteo previo (permite informar cuántos registros se eliminan)
  select count(*) into v_pedidos_existentes
  from public.pedidos p
  where p.id = any(v_pedidos);

  select count(*) into v_items_existentes
  from public.pedido_items i
  where i.pedido_id = any(v_pedidos);

  select count(*) into v_pagos_existentes
  from public.pagos pa
  where pa.pedido_id = any(v_pedidos);

  -- 3. Eliminación en orden compatible con las claves foráneas:
  --    pagos (FK RESTRICT) -> líneas (FK CASCADE) -> pedidos.
  perform set_config('prismar.autoriza_borrado_pedido', 'on', true);

  delete from public.pagos pa
  where pa.pedido_id = any(v_pedidos)
    and pa.id::text like 'd3a00002-%';
  get diagnostics v_pagos_eliminados = row_count;

  delete from public.pedido_items i
  where i.pedido_id = any(v_pedidos)
    and i.id::text like 'd3a00001-%';
  get diagnostics v_items_eliminados = row_count;

  delete from public.pedidos p
  where p.id = any(v_pedidos)
    and p.id::text like 'd3a00000-%';
  get diagnostics v_pedidos_eliminados = row_count;

  perform set_config('prismar.autoriza_borrado_pedido', 'off', true);

  -- 4. Verificación posterior: si no se eliminó todo lo esperado se revierte.
  if v_pedidos_eliminados <> v_pedidos_existentes
    or v_items_eliminados <> v_items_existentes
    or v_pagos_eliminados <> v_pagos_existentes then
    raise exception 'La limpieza no eliminó todos los registros de prueba esperados: pedidos eliminados %, esperados %; líneas eliminadas %, esperadas %; pagos eliminados %, esperados %. Se revierte la transacción.',
      v_pedidos_eliminados, v_pedidos_existentes,
      v_items_eliminados, v_items_existentes,
      v_pagos_eliminados, v_pagos_existentes;
  end if;

  if exists (
    select 1 from public.pedidos p where p.id = any(v_pedidos)
  ) or exists (
    select 1 from public.pedido_items i where i.pedido_id = any(v_pedidos)
  ) or exists (
    select 1 from public.pagos pa where pa.pedido_id = any(v_pedidos)
  ) then
    raise exception 'Quedaron registros de prueba después de la limpieza. Se revierte la transacción.';
  end if;

  -- El resumen se guarda en una variable de sesión propia de esta limpieza para
  -- mostrarlo en la grilla de resultados después de confirmar la transacción.
  perform set_config(
    'dashboard_demo.cleanup_resumen',
    jsonb_build_object(
      'pedidos_eliminados', v_pedidos_eliminados,
      'detalles_eliminados', v_items_eliminados,
      'pagos_eliminados', v_pagos_eliminados
    )::text,
    false
  );
end;
$$;

commit;

select
  coalesce((current_setting('dashboard_demo.cleanup_resumen', true)::jsonb ->> 'pedidos_eliminados')::bigint, 0) as pedidos_eliminados,
  coalesce((current_setting('dashboard_demo.cleanup_resumen', true)::jsonb ->> 'detalles_eliminados')::bigint, 0) as detalles_eliminados,
  coalesce((current_setting('dashboard_demo.cleanup_resumen', true)::jsonb ->> 'pagos_eliminados')::bigint, 0) as pagos_eliminados;
