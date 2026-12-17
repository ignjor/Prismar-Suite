-- PRISMAR SUITE · Datos de prueba para el Dashboard (50 pedidos)
-- -----------------------------------------------------------------------------
-- Qué hace:
--   Inserta exactamente 50 pedidos de demostración de septiembre a diciembre de
--   2026 (sep 11 · oct 14 · nov 10 · dic 15), con sus líneas de producto
--   (copias históricas desde el catálogo real) y pagos distribuidos entre las
--   cuentas bancarias activas reales.
--
-- Cuándo usarlo:
--   Solo para validar el Dashboard en un entorno de pruebas o staging. No forma
--   parte del pipeline de despliegue ni se ejecuta automáticamente.
--
-- Seguridad:
--   * Se ejecuta en una única transacción: si algo falla no queda nada creado.
--   * No modifica productos, tallas, cuentas, empresas, usuarios, RLS, RPC ni
--     esquema. Solo inserta en public.pedidos, public.pedido_items y public.pagos.
--   * Usa el catálogo real (productos activos, variantes y tallas) y las cuentas
--     activas reales. No crea catálogos, cuentas ni empresas ficticias.
--   * Identifica todos los registros con UUID deterministas reservados:
--       Pedidos: d3a00000-0000-4000-8000-000000000001 .. ...000000000050
--       Líneas:  d3a00001-0000-4000-8000-000000000001 .. (correlativo)
--       Pagos:   d3a00002-0000-4000-8000-000000000001 .. (correlativo)
--     La limpieza se realiza con supabase/snippets/dashboard_demo_cleanup.sql.
--   * Si los identificadores reservados ya existen, aborta sin modificar datos.
--   * Requiere al menos 2 productos activos y 3 variantes con precio > 0, y al
--     menos una cuenta bancaria activa (EFECTIVO existe por defecto).
--
-- Notas del esquema real verificado (supabase/schema/):
--   * public.pedidos.numero_pedido es GENERATED ALWAYS AS IDENTITY: PostgreSQL
--     asigna los números y la secuencia avanza 50 posiciones. La limpieza no
--     revierte la secuencia: los números no se reutilizan, igual que en el uso
--     normal de Prismar Suite.
--   * El trigger public.set_pedidos_timestamps() sobrescribe created_at en el
--     INSERT. Para que cada pedido quede en su mes histórico, este script
--     actualiza created_at del pedido de prueba justo después de insertarlo
--     (el trigger solo fuerza created_at en INSERT; en UPDATE solo toca
--     updated_at).
--   * Las líneas son copias históricas sin FK al catálogo. Se construyen con los
--     mismos campos que public.pedido_item_catalogo(): nombre del producto,
--     tipo_prenda, empresa, talla y precio actual de la variante.
--   * Los pagos usan fecha_pago (DATE) y nunca superan el total oficial del
--     pedido (assert_pedido_pagos_integridad se cumple al confirmar).
--   * Diciembre usa fechas de creación y de pago hasta el 16-12-2026 inclusive.
--
-- Efectos secundarios conocidos y no revertidos por la limpieza:
--   * La secuencia de public.pedidos.numero_pedido avanza 50 posiciones.
--   * Los triggers de fechas actualizan updated_at de los pedidos de prueba y
--     el trigger de líneas actualiza pedidos.updated_at.
--   * No se descuenta stock, no se crean notas y no se modifican productos,
--     variantes, tallas, cuentas ni otras tablas.

begin;

do $$
declare
  v_anio constant integer := 2026;
  v_hoy_limite constant date := date '2026-12-16';

  v_pedido_id uuid;
  v_item_id uuid;
  v_pago_id uuid;
  v_item_seq integer := 0;
  v_pago_seq integer := 0;
  v_pedido_ids uuid[] := '{}'::uuid[];

  v_n integer;
  v_j integer;
  v_k integer;
  v_mes integer;
  v_dia integer;
  v_hora integer;
  v_minuto integer;
  v_dias_mes integer[];
  v_fecha_creacion date;
  v_fecha_entrega date;
  v_created_at timestamptz;
  v_entregado boolean;

  v_nombres text[] := array[
    'MARIA', 'JUAN', 'CARLA', 'LUIS', 'ANA',
    'PEDRO', 'SOFIA', 'DIEGO', 'VALENTINA', 'JORGE'
  ];
  v_apellidos text[] := array['GONZALEZ', 'PEREZ', 'SOTO', 'ROJAS', 'DIAZ'];
  v_nombre_cliente text;
  v_telefono_cliente text;

  v_variantes_disponibles integer;
  v_productos_disponibles integer;
  v_cuentas_ids uuid[];
  v_cuentas integer;

  v_catalogo record;
  v_offset integer;
  v_lineas integer;
  v_cantidad integer;
  v_completo_linea boolean;
  v_medidas jsonb;
  v_total numeric;

  v_porcentajes integer[];
  v_dias integer[];
  v_planes integer;
  v_suma_porcentajes integer;
  v_restante numeric;
  v_monto numeric;
  v_fecha_pago date;
  v_cuenta_idx integer;

  v_pedidos_creados integer;
  v_items_creados integer;
  v_pagos_creados integer;
  v_pedidos_sin_items integer;
  v_sep integer;
  v_oct integer;
  v_nov integer;
  v_dic integer;
begin
  -- 1. Esquema requerido
  if to_regclass('public.pedidos') is null
    or to_regclass('public.pedido_items') is null
    or to_regclass('public.pagos') is null
    or to_regclass('public.productos') is null
    or to_regclass('public.producto_variantes') is null
    or to_regclass('public.tallas') is null
    or to_regclass('public.cuentas_bancarias') is null then
    raise exception 'Faltan tablas requeridas por el Dashboard (pedidos, pedido_items, pagos, productos, producto_variantes, tallas o cuentas_bancarias). Aplica el esquema actual de Prismar Suite antes de ejecutar este script.';
  end if;

  -- 2. Identificadores reservados libres (idempotencia)
  if exists (select 1 from public.pedidos where id::text like 'd3a00000-%')
    or exists (select 1 from public.pedido_items where id::text like 'd3a00001-%')
    or exists (select 1 from public.pagos where id::text like 'd3a00002-%') then
    raise exception 'Ya existen registros de prueba del Dashboard (prefijos d3a00000-, d3a00001- o d3a00002-).'
      using hint = 'Si son restos de una ejecución anterior, ejecuta primero supabase/snippets/dashboard_demo_cleanup.sql. Este script no modifica datos existentes.';
  end if;

  -- 3. Catálogo real utilizable
  select count(*), count(distinct p.id)
    into v_variantes_disponibles, v_productos_disponibles
  from public.productos p
  join public.producto_variantes v on v.producto_id = p.id
  join public.tallas t on t.id = v.talla_id
  where p.activo = true
    and v.precio > 0;

  if v_productos_disponibles < 2 or v_variantes_disponibles < 3 then
    raise exception 'Catálogo insuficiente para generar los 50 pedidos de prueba: se necesitan al menos 2 productos activos y 3 variantes activas con precio mayor que 0 (disponibles: % productos y % variantes).',
      v_productos_disponibles, v_variantes_disponibles
      using hint = 'Crea o activa productos con variantes en /productos y vuelve a ejecutar el script. No se modificó el catálogo.';
  end if;

  -- 4. Cuentas bancarias activas reales
  select array_agg(c.id order by c."order", c.id)
    into v_cuentas_ids
  from public.cuentas_bancarias c
  where c.activo = true;

  v_cuentas := coalesce(array_length(v_cuentas_ids, 1), 0);

  if v_cuentas = 0 then
    raise exception 'No hay cuentas bancarias activas para registrar los pagos de prueba.'
      using hint = 'Revisa /cuentas-bancarias (EFECTIVO existe por defecto) y vuelve a ejecutar el script.';
  end if;

  -- 5. Generación de los 50 pedidos
  for v_n in 1..50 loop
    -- Mes y día en calendario de Santiago:
    --   sep 11 · oct 14 · nov 10 · dic 15 (diciembre nunca supera el 16-12-2026).
    if v_n <= 11 then
      v_mes := 9;
      v_dias_mes := array[2, 3, 5, 7, 9, 11, 13, 16, 18, 22, 25];
      v_dia := v_dias_mes[v_n];
    elsif v_n <= 25 then
      v_mes := 10;
      v_dias_mes := array[1, 3, 4, 6, 8, 10, 12, 14, 15, 17, 19, 21, 24, 27];
      v_dia := v_dias_mes[v_n - 11];
    elsif v_n <= 35 then
      v_mes := 11;
      v_dias_mes := array[3, 5, 7, 10, 12, 14, 17, 19, 23, 26];
      v_dia := v_dias_mes[v_n - 25];
    else
      v_mes := 12;
      v_dias_mes := array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16];
      v_dia := v_dias_mes[v_n - 35];
    end if;

    v_hora := 9 + ((v_n * 5) % 9);
    v_minuto := (v_n * 7) % 60;
    v_fecha_creacion := make_date(v_anio, v_mes, v_dia);
    v_created_at := make_timestamp(v_anio, v_mes, v_dia, v_hora, v_minuto, 0)
      at time zone 'America/Santiago';
    v_fecha_entrega := least(v_hoy_limite, v_fecha_creacion + (3 + (v_n % 10)));
    v_entregado := v_n <= 25; -- septiembre y octubre quedan entregados

    v_nombre_cliente :=
      v_nombres[((v_n - 1) % 10) + 1] || ' ' ||
      v_apellidos[(((v_n - 1) / 10) % 5) + 1];
    v_telefono_cliente := '+569' || lpad((10000000 + v_n * 7919)::text, 8, '0');

    v_pedido_id := ('d3a00000-0000-4000-8000-' || lpad(v_n::text, 12, '0'))::uuid;
    v_pedido_ids := array_append(v_pedido_ids, v_pedido_id);

    -- El trigger pedidos_set_timestamps sobrescribe created_at en INSERT; se
    -- corrige a la fecha histórica después de insertar las líneas del pedido.
    insert into public.pedidos (
      id, nombre_cliente, telefono_cliente, fecha_entrega, empresa_id, entregado, activo
    )
    values (
      v_pedido_id, v_nombre_cliente, v_telefono_cliente, v_fecha_entrega, null, false, true
    );

    -- Líneas: entre 1 y 3 por pedido, con variantes distintas dentro del pedido.
    -- El catálogo se ordena de forma determinista para que el resultado sea
    -- reproducible con los mismos productos, tallas y precios reales.
    v_lineas := 1 + ((v_n * 7) % 3);

    for v_j in 1..v_lineas loop
      v_offset := (((v_n - 1) * 2) + (v_j - 1)) % v_variantes_disponibles;

      select
        v.id as variante_id,
        p.nombre as producto_nombre,
        tp.nombre as tipo_prenda,
        e.nombre as empresa,
        t.nombre as talla,
        v.precio as precio,
        case
          when jsonb_typeof(tp.medidas) = 'array' then nullif(tp.medidas ->> 0, '')
          else null
        end as primera_medida
        into v_catalogo
      from public.productos p
      join public.producto_variantes v on v.producto_id = p.id
      join public.tallas t on t.id = v.talla_id
      left join public.tipo_prenda tp on tp.id = p.tipo_prenda_id
      left join public.empresas e on e.id = p.empresa_id
      where p.activo = true
        and v.precio > 0
      order by p.nombre, t."order", t.nombre, v.id
      limit 1
      offset v_offset;

      if not found then
        raise exception 'No se encontró una variante de catálogo para la línea % del pedido de prueba %.',
          v_j, v_n;
      end if;

      v_cantidad := 1 + ((v_n + v_j * 2) % 3);
      v_completo_linea := v_entregado or (((v_n + v_j) % 4) = 0);

      -- Medidas: se toma el primer nombre de la plantilla real del tipo de
      -- prenda (si existe) y se asigna un valor de texto simple. Si no hay
      -- plantilla, la línea queda con medidas vacías como permite el sistema.
      v_medidas := '{}'::jsonb;
      if v_catalogo.primera_medida is not null then
        v_medidas := jsonb_build_object(
          v_catalogo.primera_medida,
          (60 + (((v_n + v_j) % 3) * 10))::text || 'CM'
        );
      end if;

      v_item_seq := v_item_seq + 1;
      v_item_id := ('d3a00001-0000-4000-8000-' || lpad(v_item_seq::text, 12, '0'))::uuid;

      insert into public.pedido_items (
        id, pedido_id, nombre, tipo_prenda, medidas, empresa, talla,
        precio, cantidad, completo, created_at
      )
      values (
        v_item_id, v_pedido_id, v_catalogo.producto_nombre, v_catalogo.tipo_prenda,
        v_medidas, v_catalogo.empresa, v_catalogo.talla,
        v_catalogo.precio, v_cantidad, v_completo_linea, v_created_at
      );
    end loop;

    -- Fecha histórica de creación del pedido (el trigger la reemplazó por now()).
    update public.pedidos
       set created_at = v_created_at
     where id = v_pedido_id;

    if v_entregado then
      update public.pedidos
         set entregado = true
       where id = v_pedido_id;
    end if;

    select coalesce(sum(i.precio * i.cantidad), 0)
      into v_total
    from public.pedido_items i
    where i.pedido_id = v_pedido_id;

    -- Escenarios de pago (ciclo de 10 pedidos):
    --   0: completo en 1 pago (mismo mes)
    --   1: completo en 2 pagos (segundo en mes posterior)
    --   2: parcial 60% mismo mes
    --   3: sin pagos
    --   4: parcial 65% en 2 pagos (segundo en mes posterior)
    --   5: completo en 3 pagos repartidos (incluye meses posteriores)
    --   6: parcial 50% en 2 pagos (segundo en mes posterior)
    --   7: sin pagos
    --   8: completo en 1 pago diferido (mes posterior)
    --   9: parcial 25% mismo mes
    case (v_n % 10)
      when 0 then
        v_porcentajes := array[100];
        v_dias := array[3];
      when 1 then
        v_porcentajes := array[40, 60];
        v_dias := array[2, 35];
      when 2 then
        v_porcentajes := array[60];
        v_dias := array[5];
      when 3 then
        v_porcentajes := array[]::integer[];
        v_dias := array[]::integer[];
      when 4 then
        v_porcentajes := array[40, 25];
        v_dias := array[1, 32];
      when 5 then
        v_porcentajes := array[30, 30, 40];
        v_dias := array[4, 30, 65];
      when 6 then
        v_porcentajes := array[20, 30];
        v_dias := array[6, 60];
      when 7 then
        v_porcentajes := array[]::integer[];
        v_dias := array[]::integer[];
      when 8 then
        v_porcentajes := array[100];
        v_dias := array[38];
      else
        v_porcentajes := array[25];
        v_dias := array[7];
    end case;

    v_planes := coalesce(array_length(v_porcentajes, 1), 0);

    if v_planes > 0 then
      select coalesce(sum(x), 0)
        into v_suma_porcentajes
      from unnest(v_porcentajes) as t(x);

      v_restante := v_total;

      for v_k in 1..v_planes loop
        exit when v_restante <= 0;

        if v_k = v_planes and v_suma_porcentajes = 100 then
          -- El último pago de un escenario completo absorbe el redondeo.
          v_monto := v_restante;
        else
          v_monto := floor(v_total * v_porcentajes[v_k] / 100);
          if v_monto <= 0 then
            v_monto := 1;
          end if;
          if v_monto > v_restante then
            v_monto := v_restante;
          end if;
        end if;

        -- Fecha calendario coherente: nunca anterior a la creación del pedido
        -- y nunca posterior al 16-12-2026.
        v_fecha_pago := greatest(
          v_fecha_creacion,
          least(v_hoy_limite, v_fecha_creacion + v_dias[v_k])
        );

        v_pago_seq := v_pago_seq + 1;
        v_cuenta_idx := ((v_pago_seq - 1) % v_cuentas) + 1;
        v_pago_id := ('d3a00002-0000-4000-8000-' || lpad(v_pago_seq::text, 12, '0'))::uuid;

        insert into public.pagos (
          id, pedido_id, cuenta_bancaria_id, monto, fecha_pago
        )
        values (
          v_pago_id, v_pedido_id, v_cuentas_ids[v_cuenta_idx], v_monto, v_fecha_pago
        );

        v_restante := v_restante - v_monto;
      end loop;
    end if;
  end loop;

  -- 6. Comprobaciones finales antes de confirmar la transacción
  select count(*) into v_pedidos_creados
  from public.pedidos
  where id = any(v_pedido_ids);

  select count(*) into v_items_creados
  from public.pedido_items
  where pedido_id = any(v_pedido_ids);

  select count(*) into v_pagos_creados
  from public.pagos
  where pedido_id = any(v_pedido_ids);

  if v_pedidos_creados <> 50 then
    raise exception 'Se esperaban 50 pedidos de prueba y se encontraron %.', v_pedidos_creados;
  end if;

  if v_items_creados <> v_item_seq then
    raise exception 'Se esperaban % líneas de pedido y se encontraron %.', v_item_seq, v_items_creados;
  end if;

  if v_pagos_creados <> v_pago_seq then
    raise exception 'Se esperaban % pagos y se encontraron %.', v_pago_seq, v_pagos_creados;
  end if;

  select count(*) into v_pedidos_sin_items
  from public.pedidos p
  where p.id = any(v_pedido_ids)
    and not exists (
      select 1
      from public.pedido_items i
      where i.pedido_id = p.id
    );

  if v_pedidos_sin_items > 0 then
    raise exception 'Hay % pedidos de prueba sin líneas de producto.', v_pedidos_sin_items;
  end if;

  select
    count(*) filter (where to_char(p.created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-09'),
    count(*) filter (where to_char(p.created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-10'),
    count(*) filter (where to_char(p.created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-11'),
    count(*) filter (where to_char(p.created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-12')
    into v_sep, v_oct, v_nov, v_dic
  from public.pedidos p
  where p.id = any(v_pedido_ids);

  if v_sep <> 11 or v_oct <> 14 or v_nov <> 10 or v_dic <> 15 then
    raise exception 'Distribución mensual inesperada en los pedidos de prueba: sep %, oct %, nov %, dic %.',
      v_sep, v_oct, v_nov, v_dic;
  end if;

  if exists (
    select 1
    from public.pedidos p
    cross join lateral (
      select coalesce(sum(i.precio * i.cantidad), 0) as total
      from public.pedido_items i
      where i.pedido_id = p.id
    ) tp
    cross join lateral (
      select coalesce(sum(pa.monto), 0) as pagado
      from public.pagos pa
      where pa.pedido_id = p.id
    ) pp
    where p.id = any(v_pedido_ids)
      and pp.pagado > tp.total
  ) then
    raise exception 'Hay pedidos de prueba con pagos superiores al total oficial del pedido.';
  end if;

  if exists (
    select 1
    from public.pagos pa
    join public.pedidos p on p.id = pa.pedido_id
    where pa.pedido_id = any(v_pedido_ids)
      and (
        pa.fecha_pago < (p.created_at at time zone 'America/Santiago')::date
        or pa.fecha_pago > date '2026-12-16'
      )
  ) then
    raise exception 'Hay pagos de prueba con fechas anteriores al pedido o posteriores al 16-12-2026.';
  end if;
end;
$$;

commit;

-- Resumen de los registros creados (visible en el SQL Editor)
with demo_pedidos as (
  select p.*
  from public.pedidos p
  where p.id::text like 'd3a00000-%'
),
demo_items as (
  select i.*
  from public.pedido_items i
  join demo_pedidos p on p.id = i.pedido_id
),
demo_pagos as (
  select pa.*
  from public.pagos pa
  join demo_pedidos p on p.id = pa.pedido_id
),
totales_pedido as (
  select i.pedido_id, sum(i.precio * i.cantidad) as total
  from demo_items i
  group by i.pedido_id
),
pagado_pedido as (
  select pa.pedido_id, sum(pa.monto) as pagado
  from demo_pagos pa
  group by pa.pedido_id
),
estados as (
  select
    tp.pedido_id,
    case
      when coalesce(pp.pagado, 0) = 0 then 'sin_pago'
      when pp.pagado = tp.total then 'completo'
      else 'parcial'
    end as estado
  from totales_pedido tp
  left join pagado_pedido pp on pp.pedido_id = tp.pedido_id
)
select
  (select count(*) from demo_pedidos) as pedidos_insertados,
  (select count(*) from demo_pedidos
    where to_char(created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-09') as pedidos_septiembre,
  (select count(*) from demo_pedidos
    where to_char(created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-10') as pedidos_octubre,
  (select count(*) from demo_pedidos
    where to_char(created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-11') as pedidos_noviembre,
  (select count(*) from demo_pedidos
    where to_char(created_at at time zone 'America/Santiago', 'YYYY-MM') = '2026-12') as pedidos_diciembre,
  (select count(*) from demo_items) as detalles_insertados,
  (select count(*) from demo_pagos) as pagos_insertados,
  (select coalesce(sum(total), 0) from totales_pedido) as valor_total_pedidos_clp,
  (select coalesce(sum(pagado), 0) from pagado_pedido) as total_pagos_recibidos_clp,
  (select coalesce(sum(tp.total - coalesce(pp.pagado, 0)), 0)
     from totales_pedido tp
     left join pagado_pedido pp on pp.pedido_id = tp.pedido_id) as saldo_pendiente_clp,
  (select count(*) from estados where estado = 'completo') as pedidos_pagados_completos,
  (select count(*) from estados where estado = 'parcial') as pedidos_con_pago_parcial,
  (select count(*) from estados where estado = 'sin_pago') as pedidos_sin_pagos;
