# Progreso

## 2026-12-18 · Dashboard: Pedidos creados y Valor de pedidos solo con pedidos activos

- Migración `supabase/migrations/20261218000100_dashboard_indicadores_pedidos_activos.sql` y `supabase/schema/14_dashboard_rpc.sql`: el CTE `mes_pedidos` de `dashboard_resumen` filtra `p.activo`, por lo que «Pedidos creados» y «Valor de pedidos» del mes seleccionado solo contabilizan pedidos activos (entregados activos incluidos). Se conservan el total oficial `SUM(precio × cantidad)`, la firma, el retorno jsonb, `SECURITY INVOKER` y los privilegios; el gráfico, los pagos, las cuentas por cobrar y Últimos pedidos no cambian.
- Frontend: textos de las tarjetas (`Activos según fecha de creación`, `Total oficial de pedidos activos`), estados vacíos de Últimos pedidos redactados sobre pedidos activos y comentarios de `IndicadoresDashboard`. Sin cambios en `dashboard.css`.
- Pruebas: `17_dashboard_pedidos_activos.test.sql` ampliado a 44 aserciones y `16_dashboard_rpc.test.sql` ajustado (9 pedidos activos y 305000 en Noviembre).
- Validado en bases temporales locales con pgTAP (17: 44/44; 16: 92/92; 15: 47/47; 11: 193/193), lint/tsc/build correctos (exit 0) e `impeccable detect` sin hallazgos. No aplicado en Supabase remoto; sin prueba autenticada.

## 2026-12-18 · Dashboard: solo pedidos activos y columna Cliente en Últimos pedidos

- Migración `supabase/migrations/20261218000000_dashboard_pedidos_activos.sql` y `supabase/schema/14_dashboard_rpc.sql`: `dashboard_resumen` excluye los pagos de pedidos inactivos en pagos recibidos, variación, actividad de cinco meses y pagos por cuenta, y excluye los pedidos inactivos de las cuentas por cobrar (mes seleccionado y meses anteriores); `dashboard_ultimos_pedidos` filtra `pedidos.activo = true` antes de ordenar y paginar y añade `nombre_cliente` al retorno. Sin cambios en pedidos creados, valor de pedidos, gastos, RLS, privilegios ni `SECURITY INVOKER`.
- Frontend: `dashboard-api.ts` (nombreCliente y filtro de pedidos activos en el mes más antiguo del selector), `DashboardUltimosPedidos.tsx` (Cliente como primera columna; `title` con el nombre completo), `dashboard.css` (grilla de cinco columnas, truncado con elipsis en tabla, filas apiladas en `<=700px`) y `src/types/database.ts`.
- Pruebas: nueva `supabase/tests/database/17_dashboard_pedidos_activos.test.sql` (37 aserciones) y `16_dashboard_rpc.test.sql` actualizado (92 aserciones).
- Validado en base temporal local con pgTAP (17: 37/37; 16: 92/92; 15: 47/47; 11: 193/193), lint/tsc/build correctos, `impeccable detect` sin hallazgos y capturas con CSS compilado a 1440/768/720/390/320 px. No aplicado en Supabase remoto; sin prueba autenticada.

## 2026-12-17 · URL del QR del ticket por variable de entorno

- `src/features/pedidos/impresion/ticket-model.ts`: se eliminó el dominio fijo `TICKET_QR_BASE_URL`; `crearUrlQrPedido` construye `${VITE_PUBLIC_URL}/pedido/{uuid}` (barra final normalizada) y lanza un error claro si la variable falta o está vacía; un UUID inválido sigue devolviendo `null` (sin QR).
- `PedidoImpresionModal.tsx`: `crearTicketPedido` se captura en el `useMemo` (mismo patrón que `encabezado`); el error se muestra en un `banner banner--error` de la vista previa y el botón «Imprimir pedido» queda deshabilitado. Sin cambios en el contenido del ticket, el QR, las impresoras ni las rutas.
- Nuevo `.env.example` con `VITE_PUBLIC_URL=https://example.com`; `src/vite-env.d.ts` (ignorado por git) declara la variable.
- Workflow `deploy-cloudflare.yml`: paso nuevo «Verify public URL environment variable» y `VITE_PUBLIC_URL: ${{ secrets.VITE_PUBLIC_URL }}` en el paso `npm run build`.
- Verificado: lint, `tsc -b`, build con URL de prueba (el bundle incluye la URL inyectada y no el dominio fijo) y comprobaciones Node con esbuild (URL con barra final, UUID inválido, variable ausente/vacía con error claro y item QR del ticket). No se actualizaron `README.md`, `impresion/README.md` ni `AUDITORIA_TECNICA.md`, que aún citan el dominio fijo.

## 2026-12-17 · Optimización del Dashboard y módulo de gastos

- Migración `20261217000000_dashboard_gastos.sql` y snippet alineado `optimizacion_dashboard.sql`: tabla `public.gastos` con RLS Admin/Manager, índices de apoyo y RPC `dashboard_resumen`, `dashboard_ultimos_pedidos` y `dashboard_gastos_mes` (`SECURITY INVOKER`).
- Frontend: Dashboard consume las tres RPC; gráfico de cinco meses apilado (gastos/pagos) con tooltip de gastos y diferencia neta; CxC separada; Últimos pedidos y Gastos del mes con paginación por cursor server-side; `staleTime` de 5 minutos e invalidaciones de pedidos, pagos, gastos y cuentas; modales Nuevo/Editar/Eliminar gasto reutilizando el patrón visual de Nuevo pago.
- Validación local: pgTAP `15_gastos` 47/47 y `16_dashboard_rpc` 92/92; esquema consolidado de 14 archivos ejecutado en base temporal local (12 tablas, 39 políticas, 70 funciones, 35 triggers, 40 índices); lint/tsc/build correctos; fixture visual 1440/1024/768/390/320 px y modales; detector sin anti-patrones. Pendiente aplicar en Supabase y validar HTTP/app autenticada.

## 2026-12-16 · Correcciones del Dashboard (pagos, cuentas por cobrar e historial)

- **Cuarta tarjeta:** «Variación del valor de pagos recibidos», calculada con `pagosRecibidos` del mes seleccionado vs. mes anterior (ambos por `fecha_pago`).
- **Cuentas por cobrar:** ahora suma el saldo pendiente individual de todos los pedidos creados hasta el último día del mes seleccionado (incluye meses anteriores; excluye posteriores), usando el total oficial y todos los pagos de cada pedido. Texto secundario: `$X del saldo pendiente corresponde a pedidos de meses anteriores.` y criterio «Incluye pedidos creados hasta el último día del mes». Se añadieron `finUtcMes` y `etiquetaUltimoDiaMes`; se eliminó `ventanaUtcPedidos`.
- **Últimos pedidos:** la API devuelve todos los pedidos del mes (`pedidosDelMes`); el componente filtra por saldo (Con saldo pendiente predeterminado / Sin saldo pendiente / Todos), muestra 5 iniciales, botón «Cargar todos los pedidos del mes» y «Mostrar menos»; saldo positivo con tokens warning y $0 con tokens success. Al cambiar de mes se reinicia el componente (`key={mes}`). Se actualizaron `DashboardResumenCards`, `DashboardPanelFinanciero`, `DashboardUltimosPedidos`, `DashboardPage`, `dashboard-api`, `dashboard-utils` y `dashboard.css`.
- **Verificado:** lint, `tsc -b`, build (CSS 71,29 kB gzip 11,87; JS 1.131,03 kB gzip 308,97), 11/11 comprobaciones Node de CxC/variación/fechas y `impeccable detect` sin hallazgos; fixture con CSS compilado a 1440/768/390/320 px. Sin cambios en Supabase ni en otros módulos; no probado con sesión autenticada real.

## 2026-12-16 · Scripts manuales de datos demo para el Dashboard (sin ejecutar)

- Nuevos snippets manuales `supabase/snippets/dashboard_demo_seed.sql` y `supabase/snippets/dashboard_demo_cleanup.sql` (no son migraciones). Generan 50 pedidos demo (sep 11, oct 14, nov 10, dic 15 de 2026; diciembre hasta el 16-12-2026) con líneas copiadas del catálogo real y 65 pagos (20 completos, 20 parciales, 10 sin pago) repartidos entre las cuentas bancarias activas reales.
- Identificación exclusiva con UUID deterministas reservados (`d3a00000-` pedidos, `d3a00001-` líneas, `d3a00002-` pagos). El seed es transaccional, preflight de esquema/catálogo/cuentas y aborta si los UUID reservados existen; la limpieza valida pertenencia/prefijos, marca `prismar.autoriza_borrado_pedido`, elimina pagos→líneas→pedidos y es idempotente. No modifica catálogos ni esquema; la secuencia de `numero_pedido` avanza 50 posiciones y `created_at` se corrige tras el INSERT porque el trigger lo sobrescribe.
- **No ejecutado** en Supabase ni PostgreSQL remoto/local. Validado con revisión estática contra `supabase/schema/` y simulación Node de la lógica de fechas, escenarios y distribución (sin ejecutar SQL). No se tocaron archivos de React, estilos, migraciones ni documentación general.

## 2026-12-16 · Dashboard financiero implementado (sin cambios en Supabase)

- `/dashboard` deja de ser placeholder y pasa a ser un panel mensual para Admin/Manager conectado a `pedidos`, `pedido_items`, `pagos` y `cuentas_bancarias` existentes (RLS sin cambios). Selector de mes con mes actual de Santiago; tarjetas de pagos recibidos (`fecha_pago`), pedidos creados y valor oficial (`SUM(precio × cantidad)` por `created_at`) y variación del valor de pedidos (sin base si el mes anterior es 0); gráfico de seis meses terminando en el mes seleccionado con tooltip en portal reutilizando `.menu`; panel de cuentas por cobrar (saldo individual por pedido con todos sus pagos) y pagos por cuenta agrupados por `cuenta_bancaria_id`; últimos 5 pedidos del mes con `RowActionsMenu` → `/pedido/:id`.
- Consultas acotadas, paginadas de 1000 en 1000 y con agregación por mes calendario de `America/Santiago`; claves TanStack bajo la raíz de Pedidos para invalidación automática. Archivos nuevos en `src/features/dashboard/` y `src/styles/dashboard.css`; `App.tsx` y `main.tsx` actualizados.
- Verificado: lint, `tsc -b`, build (JS 1.129,44 kB gzip 308,63; CSS 70,42 kB gzip 11,76), 26/26 comprobaciones Node de cálculos y `impeccable detect` sin hallazgos; capturas con CSS compilado a 1440/768/390/320 px. No se probó con sesión autenticada real; no se modificó la base de datos ni la documentación general del proyecto.

## 2026-12-16 · Colores de «Entrega comprometida» y filtro «Todos» en Pedidos

- **Tonos de entrega:** `tiempoRestante` (`pedido-utils.ts`) añade el tono `warning` con los tokens del sistema: atrasado `urgent` (`--danger`, sin cambios), 0-3 días `warning` (`--warning-ink`), 4-6 días `soon` (`--success-ink`) y 7 días o más `neutral` (`--ink-4`, sin cambios). El banner de `/pedido/:id` estrena `.pedido-detalle__entrega--warning` (tokens `--warning-line`, `--warning-surface`, `--warning-ink`). Pedido entregado muestra «Pedido Entregado» en azul (`--accent`, `.pedido-tiempo--entregado`) en la tabla de `/pedidos` (`PedidoRow`) y en el banner. Textos y cálculos de fechas sin cambios.
- **Filtro «Todos»:** orden Activos → Atrasados → Entregados → Todos → Inactivos en `CATEGORIAS` (`PedidosPage.tsx`) y `PedidoCategoria` (`pedidos-api.ts`). Migración `supabase/migrations/20261216000000_pedidos_filtro_todos.sql` y snippet `supabase/snippets/20261216_pedidos_filtro_todos.sql`: `list_pedidos` acepta `'todos'` (`p.activo`, excluye inactivos); el resto de categorías y la búsqueda no cambian. `10_pedidos.test.sql` ampliado a 187 aserciones. Docs: `PRODUCT.md`, `README.md`.
- **Verificado:** `npm run lint`, `npm run build` e `impeccable detect` sobre los archivos tocados (0 anti-patrones; 2 avisos preexistentes de `font-size: 8px` en `pedidos.css`). **No aplicado** en local ni remoto: Docker no estaba disponible, así que la migración y pgTAP quedaron sin ejecutar. Sin prueba visual en navegador autenticado.

## 2026-12-16 · Orden responsive de «Ver pedido» (Entrega antes que Notas)

- En `src/styles/pedido-detalle.css`, dentro de `@media (max-width: 1023px)`, se intercambiaron los `order` de `.pedido-detalle__entrega` (1) y `.pedido-detalle__notas` (2): el orden responsive queda Entrega comprometida → Notas → Cliente → Productos → Pagos. Escritorio (>1023 px) sin cambios; sin cambios de estilos, tamaños ni lógica.
- **Verificado:** `npm run build` correcto e `impeccable detect` sobre el CSS sin hallazgos. Sin prueba visual en navegador con sesión autenticada.

## 2026-12-16 · Navegación automática a «Ver pedido» tras crear un pedido

- **Flujo:** en `/pedidos`, `handleSave` de `PedidosPage.tsx` usa el UUID que ya devuelve `create_pedido_with_items` (expuesto por `createPedido` / `useCreatePedido`) y, tras confirmar la creación, cierra el modal y navega a `/pedido/:id` con el `useNavigate` existente. La edición sigue igual y un error de guardado no navega. Sin cambios en API, RPC, formulario, diseño ni consultas adicionales.
- **Verificado:** `npx eslint src/features/pedidos/PedidosPage.tsx` y `npm run build` correctos. No probado en app autenticada.

## 2026-12-15 · QR dinámico por pedido y pagos en pedidos entregados (solo local, sin aplicar)

- **QR dinámico:** `ticket-model.ts` reemplazó la URL genérica por `crearUrlQrPedido(pedidoId)` (`https://prismar-suite.jorqware.workers.dev/pedido/{uuid}`, dominio una sola vez, validación UUID); `PedidoImpresionModal` pasa `pedido.id`. Vista previa y ESC/POS comparten el mismo modelo; no se tocó protocolo, módulo 6, nivel M, transporte ni encuadre. Id inválido → sin QR y aviso «QR NO DISPONIBLE: PEDIDO SIN IDENTIFICADOR VÁLIDO». URLs de 86 caracteres, matriz 41 módulos = 246 puntos ≤ 384. `impresion/README.md`, `README.md` y `PRODUCT.md` actualizados.
- **Pagos en entregados:** nueva migración `supabase/migrations/20261215000100_pedido_entregado_pagos.sql` con RPC `update_pedido_pagos(p_pedido_id uuid, p_pagos jsonb, p_pagos_eliminar_ids uuid[])` (`SECURITY DEFINER`, `search_path=''`, Admin/Manager, `FOR UPDATE`, solo `public.pagos`; no modifica `pedidos` ni `pedido_items`). Se conservan `update_pedido_with_items` bloqueando entregados, triggers, RLS y privilegios. Misma RPC añadida al snippet de instalación limpia `supabase/snippets/20261214_cuentas_bancarias_pagos.sql`. Prueba pgTAP nueva `13_pedido_entregado_pagos.test.sql` (35 aserciones, sin ejecutar).
- **Frontend:** `pedidos-api.ts` (`updatePedidoPagos`, scope `pagos`), `use-pedidos.ts` (`useUpdatePedidoPagos`), `PedidoDetallePage.tsx` (altas/ediciones/eliminaciones de pagos por la nueva RPC), `PedidoDetallePagos.tsx` (sin bloqueo por entrega), `types/database.ts`.
- **Verificado:** `npm run lint`, `npx tsc -b`, `npm run build` (JS 1.100,84 kB gzip 301,74; CSS 59,46 kB gzip 10,28), `impeccable detect` en 4 `.tsx` sin anti-patrones (2 avisos preexistentes de font-size literal en el ticket) y prueba Node con `esbuild` de URL/QR/bytes ESC/POS (dos pedidos distintos, comando `GS ( k` con la URL individual). **No** se ejecutaron pgTAP ni integraciones HTTP: Docker no estaba disponible. Nada aplicado en remoto.
## 2026-12-15 · Últimos ajustes de la tabla de productos de «Ver pedido» (solo local)

- Eliminado el título visible de Productos; la tarjeta abre directamente con el `toolbar` reutilizado de `/pedidos` (`pedidos-toolbar`, `pedidos-filtro`, `toolbar__filter`, `toolbar__meta`), compartiendo su línea divisoria inferior sin `border-top` duplicado.
- Añadidos selector Todos/Pendientes/Completos (filtra por `item.completo`) y contador singular/plural de productos visibles; el estado vacío permite limpiar búsqueda y filtro.
- «Entrega comprometida» es ahora un bloque independiente: en escritorio va sobre la tarjeta de Productos y en ≤1023 px queda entre Notas del taller y Cliente y entrega (orden responsive actualizado a Notas → Entrega → Cliente → Productos → Pagos).
- Verificado con `npm run lint`, `npx tsc -b`, `npm run build`, `impeccable detect` sin hallazgos y capturas con CSS compilado en 375, 430, 768, 1024 y 1440 px. No probado en app autenticada.

## 2026-12-15 · Segunda intervención visual de «Ver pedido» (solo local)

- Sustituido el responsive por viewport de productos/pagos por `container-type: inline-size` en las cards (`productos` y `pagos`): la tabla de productos pasa a filas apiladas cuando la card mide ≤579 px; la tabla de pagos ajusta columnas y conserva encabezados en ≤520 px y ≤360 px.
- Productos: buscador sin override propio (mismo patrón de `/pedidos`), cantidad sobre el total en la columna Total, truncado con elipsis y `title` para producto/empresa en modo tabla.
- Pagos: líneas sutiles entre filas, encabezados visibles con «Cuenta bancaria» en dos líneas solo cuando no cabe, nombres en una línea con elipsis y totales en una franja única de 3 columnas desde contenedor ≥360 px (apilada por debajo).
- Validado con `npm run lint`, `npx tsc -b`, `npm run build`, `impeccable detect` sin hallazgos y capturas reales con CSS compilado en 375, 390, 430, 768, 820, 900, 1024, 1280 y 1440 px. No probado en app autenticada.

## 2026-12-15 · Ajustes visuales de «Ver pedido» (solo local)

- Cabecera: enlace `< Volver a pedidos` sobre el título, `h1.page-head__title` y `p.page-head__text` iguales a `/pedidos`, CTA «Marcar como entregado» movido desde Productos y «Enviar WhatsApp» eliminado de la cabecera (el icono de WhatsApp de Cliente y entrega permanece).
- Productos: banner de entrega con icono de calendario y tonos `pedido-tiempo` existentes; tabla con patrón de `/pedidos` (Producto con talla, Empresa, Estado, Total y menú de tres puntos, sin precio unitario ni encabezado «Acciones»); medidas plegables con el patrón de los modales y casos A/B/C usando `useTiposPrendaQuery` para la plantilla.
- Pagos: estado «Pendiente» en `pill--danger`, mensaje de pedido pagado bajo «Nuevo pago», historial sin bordes con cuenta elipsada en una línea y monto centrado; totales en 3 columnas solo en ≥1024 px.
- Verificado: `npm run lint`, `npx tsc -b`, `npm run build` y `impeccable detect` sobre los 6 archivos sin hallazgos. No probado en app autenticada.

## 2026-12-15 · Impeccable actualizado, normalizado e integrado (global + proyecto)

- Skill global actualizada de 4.13.2 a **4.13.16** (canal estable de npm; `latest` = 4.13.16, 4.13.18 está en beta) con motor **0.1.51** verificado por SHA-256 contra `scripts/engine-checksums.txt`. Instalación: `~/.agents/skills/impeccable`; backup íntegro en `~/.impeccable-backup/20261215` (139 archivos, conservado).
- Duplicado eliminado tras backup: `~/.cline/skills/impeccable` (4.7.0 / motor 0.1.16); `cline` no es provider del CLI oficial de Impeccable y Cline lee skills globales desde `~/.agents/skills`. Se eliminó también el motor beta 0.1.53 descargado por el intento con `impeccable@4.13.18`. Quedan `~/.impeccable/bin/0.1.16` y `0.1.36` como caché antigua sin borrar.
- Reglas: global `~/.cline/rules/impeccable-visual-work.md` (todo proyecto, sin depender de `/impeccable`) y local `.clinerules/03-impeccable.md` (ignorado por Git), con rutas absolutas de Windows, flujo `context` → `PRODUCT.md`/`DESIGN.md` → `craft-floor` y cierre con `detect`. No se cablearon manifiestos `.codex/.claude/.cursor/.github/.gemini`; `hooks off` dejó `hook.enabled=false` en `.impeccable/config.json`; telemetría `off` en `~/.impeccable/config.json`.
- `PRODUCT.md`: sello `<!-- impeccable:product-schema 1 -->`, `## Platform` = `web` y secciones `Positioning`, `Operating Context`, `Evidence on Hand`, `Product Principles` derivadas del contenido existente; el resto quedó intacto.
- `DESIGN.md` (MERGE): frontmatter YAML con 27 colores, 8 roles tipográficos, radios (incl. `count` 9px), espaciado y 16 componentes; secciones canónicas `Overview` (North Star «Papel y tinta»), `Colors`, `Typography`, `Layout`, `Elevation & Depth`, `Shapes`, `Components`, `Do's and Don'ts` con 4 reglas nombradas; las 15 secciones originales se conservaron íntegras bajo `## Referencia detallada del proyecto`. Sidecar `.impeccable/design.json` (`schemaVersion 2`): 27 `colorMeta` con ramps OKLCH, 8 `typographyMeta`, sombras, movimiento, breakpoints, 9 componentes `ds-*` y narrative.
- Verificado: `impeccable.cmd --version` = 4.13.16; `doctor --json` solo reporta `design-md-sprawl` (37.298 bytes; `design-compact` no ejecutado porque requiere consentimiento); `context` carga PRODUCT.md y el mapa de DESIGN.md, con `MANUAL_DETECTOR_REQUIRED` (esperado sin hook) e `IMAGE_GEN_AVAILABLE`; `detect src/App.tsx` → `[]`; `detect src/styles/base.css` → `[]` tras documentar literales reales (`#b9b9c0`, `#8a8a93`, `#1f4e79`, `#fef3c7`, `#92400e`, radio 9px, 14px); JSON válido; UTF-8 sin mojibake. `git diff --stat`: solo `PRODUCT.md` y `DESIGN.md` modificados, `.impeccable/` sin trackear; sin commits, sin cambios en `src/` ni `.env`.
- Pendiente: `~/.agents/.skill-lock.json` (de `vercel-labs/skills`) conserva hash y fecha antiguos; un futuro `npx skills update` re-sincronizará con `main` (4.13.16). `design-compact` opcional. Confirmar en una sesión nueva de Cline que carga 4.13.16 y la regla global.

## 2026-12-15 · Vista «Ver pedido» y entrega independiente de productos (solo local)

- Ruta `/pedido/:id` para Admin/Manager; «Ver pedido» habilitado en el menú de fila de `/pedidos` con navegación al UUID real. Listado sin otros cambios.
- Migración `supabase/migrations/20261215000000_pedido_entregado_independiente.sql` (aplicada solo en local): `assert_pedido_integridad` conserva «al menos un producto» y deja de exigir líneas completas para entregar; nueva RPC `set_pedido_entregado(uuid)` (`SECURITY DEFINER`, `search_path=''`, Admin/Manager, idempotente) que solo marca `pedidos.entregado`. Creación, edición, pagos y bloqueos del pedido entregado se mantienen.
- Vista en `src/features/pedidos/`: `PedidoDetallePage.tsx`, cabecera con menú (Imprimir, Editar, Desactivar/Reactivar, Eliminar), WhatsApp con mensaje exacto, tarjetas Productos del pedido y Pagos en la columna principal, Notas del taller (solo estado local) y Cliente y entrega en la secundaria. Reutiliza `PedidoFormModal`, `PedidoImpresionModal`, `PagoFormModal`, `PagoDeleteModal`, `PedidoEstadoModal`, `PedidoDeleteModal`, `RowActionsMenu` y `Modal`; estilos en `src/styles/pedido-detalle.css`.
- Productos: buscador local, entrega comprometida fuera de la tabla y antes del título, cantidad no editable, «Ver medidas y edición» en solo lectura, menú por producto con confirmación y persistencia mediante `update_pedido_with_items`; la entrega global no modifica los estados individuales. Pagos: historial real, Nuevo pago/Editar/Eliminar con las RPC transaccionales y eliminación física; el botón Nuevo pago queda bloqueado con pedido entregado o pagado completo.
- Responsive: ≤1023 px una columna con orden Notas → Cliente → Productos → Pagos; ≤767 px filas de producto y pago apiladas sin scroll horizontal.
- Validación local: **723/723 pgTAP** (nuevo `12_pedido_entregado_independiente.test.sql`, 17 aserciones), 72/72 Pedidos HTTP, lint/tsc/build correctos (JS 1.099,93 kB gzip 301,43; CSS 58,55 kB gzip 10,13), detector de Impeccable sin hallazgos y capturas de fixture con el CSS compilado a 1440/768/390 px. **No** se probó la app autenticada; **nada remoto**.

## 2026-12-14 · Actualización documental: pruebas de impresión y contraste Supabase

- Impresión térmica: documentadas pruebas remotas con Google Chrome en laptop Windows, laptop Windows 10 (el selector de puertos serie funcionó tras actualizar Chrome), tablet Android y teléfono Android: funcionando. En el entorno Apple probado, Chrome, Safari y Brave indicaron incompatibilidad. Edge, Firefox y otros dispositivos no fueron probados. Actualizado `README.md`, `src/features/pedidos/impresion/README.md`, `PRODUCT.md`, `AUDITORIA_TECNICA.md` y `mejoras.md`.
- Supabase: revisados exclusivamente `supabase/migrations/` (11 archivos) y contrastados con el inventario del Dashboard (2026-12-14): 10 tablas, 59 funciones, 33 índices y 6 funciones `SECURITY DEFINER` coincidentes en nombre/estructura; 26 triggers normales, 6 constraint triggers y 34 políticas RLS definidos en SQL, no verificables en producción. `realtime.schema_migrations` (101) y `storage.migrations` (82) no son migraciones propias. `admin-users` existe en `supabase/functions/admin-users/` y en producción (4 despliegues, última actualización observada hace 3 días). Sin cambios en código, configuración ni producción.

## 2026-12-14 · Pagos sin anulación: eliminación física y transaccional (solo local)

- Modelo definitivo de pagos: se retiraron `anulado`, `anulado_at`, `anulado_by`, sus restricciones, índice parcial, trigger/función `prevent_pagos_delete` y la operación `anular`. `guard_pagos_update` solo protege pedido e identificador.
- Migración incremental `supabase/migrations/20261214000100_eliminar_anulacion_pagos.sql` aplicada en local: eliminó 2 pagos anulados y conservó 2. La migración original y el snippet de instalación se actualizaron al esquema definitivo. Nuevo snippet idempotente `supabase/snippets/20261214_eliminar_anulacion_pagos.sql`, ejecutado tres veces.
- `update_pedido_with_items` recibe `p_pagos_eliminar_ids uuid[] default '{}'`; valida pertenencia, duplicados y solapamiento, y ejecuta el `DELETE` físico dentro de la misma transacción. Se retiró la firma de 8 argumentos. FK `ON DELETE RESTRICT` intactas; `authenticated` solo `SELECT` en `pagos`.
- Frontend: «Eliminar pago» guarda el UUID en `pagosEliminarIds` y actualiza totales/panel en local; «Guardar pedido» envía la RPC; «Cancelar» descarta todo. Sin cambios visuales.
- Docs: `README.md`, `PRODUCT.md`, `mejoras.md` (§28). Pruebas: 706/706 pgTAP, 62/62 Cuentas y Pagos, 72/72 Pedidos, 37/37 Productos, 42/42 catálogos, 41/41 `admin-users`, lint/tsc/build correctos. **Nada remoto ni `db reset --local`.**

## 2026-12-14 · Cuentas Bancarias y pagos por pedido (solo local)

- Migración `20261214000000_create_cuentas_bancarias_pagos.sql` y snippets `20261214_cuentas_bancarias_pagos.sql` + `20261214_recrear_cuenta_efectivo.sql`. `cuentas_bancarias` (EFECTIVO único protegido, orden manual, RLS Admin/Manager) y `pagos` (anulación lógica, FK RESTRICT, integridad financiera diferida). RPC de Pedidos con `p_pagos`; firmas antiguas retiradas.
- Módulo `src/features/cuentas-bancarias/` y ruta `/cuentas-bancarias`; Dashboard en `/dashboard`; App Shell reordenado. Pagos integrados en los modales de Pedidos con panel flotante hacia arriba reutilizando `.menu` y `RowActionsMenu`, modales de alta/edición/confirmación y resumen de totales.
- Documentación `DESIGN.md`, `PRODUCT.md` y README actualizado (2026-12-14).
- Verificado en local: 684/684 pgTAP (nuevo archivo con 171 aserciones), 54/54 integración Cuentas y Pagos, 72/72 Pedidos, 37/37 Productos, 42/42 catálogos, 41/41 `admin-users`, lint/tsc/build correctos, `npm audit` 0, Impeccable `detect` sin hallazgos y capturas con fixtures a 1440/768/390 px. **Nada remoto**; app autenticada no capturada.

## 2026-12-14 · Impresión térmica de pedidos (MPT-II)

- Nuevo `src/features/pedidos/impresion/`: modelo único del ticket (`ticket-model.ts`), CP850 (`cp850.ts`), serialización ESC/POS (`escpos.ts`), matriz QR (`qr.ts`), encabezado 384 × 84 con canvas + raster (`encabezado.ts`) y transportes (`transporte.ts`). UI en `PedidoImpresionModal.tsx` y `PedidoTicketPreview.tsx`; estilos en `src/styles/pedido-impresion.css`.
- Windows: Web Serial con UUID SPP, 9600 baudios, bloques de 256 B y 30 ms. Android: Web Bluetooth con prefijo `MPT`, servicio `000018f0-0000-1000-8000-00805f9b34fb`, característica descubierta con `getCharacteristics()`, bloques de 20 B y 25 ms. Desconexión en `finally` y al cerrar el modal; sin persistencia de dispositivos ni MAC.
- Nuevo ítem «Imprimir pedido» en el menú de fila; el resto de `/pedidos` no cambia. El detalle del pedido se obtiene con el hook existente (`usePedidoDetalleQuery`) porque el listado no incluye productos.
- Dependencia nueva `qrcode-generator@1.5.2` solo para el QR de la vista previa; la impresora usa comandos ESC/POS nativos. Sin cambios en Supabase, RLS, Edge Functions, Cloudflare Workers ni `_headers`.
- Verificado: lint/tsc/build PASS (JS 1.038,68 kB, gzip 288,02 kB; CSS 43,94 kB); bytes ESC/POS, CP850 y ajuste a 32 columnas comprobados en Node con esbuild; fixture con CSS compilado a 1440/768/500/390/320 px sin desbordes.
- Pendiente: prueba física en Windows (Web Serial) y Android (Web Bluetooth) y validar en hardware el módulo 6 del QR.

## 2026-12-13 · Cantidad por línea y orden del selector de productos

- Migración `20261213000700_pedido_items_cantidad.sql` + snippet equivalente: `pedido_items.cantidad INTEGER NOT NULL DEFAULT 1` con `CHECK (>= 1)`; históricos en `1`; payload con `cantidad` opcional (entero entre 1 y 2147483647); RPC de alta/edición y `list_pedidos` con `SUM(precio × cantidad)`. Aplicada solo en local; snippet ejecutado dos veces con `ON_ERROR_STOP=1`.
- Frontend: campo `CANTIDAD` junto a `Precio de la línea` (grid `minmax(0, 1fr) minmax(90px, 120px)` también en móvil), cantidad inicial `1`, recuperación al editar, aviso rojo informativo cuando se repite un producto y total del formulario `Σ(precio × cantidad)`. Las líneas repetidas se mantienen separadas, con identidad propia.
- Selector «Agregar producto al pedido»: ordena por el `order` de la empresa, la posición del producto en `/productos` y la talla; sin empresa al final. Sin cambios visuales ni consultas adicionales.
- Verificado en local: 513/513 pgTAP (185 en Pedidos), 72/72 integración Pedidos, lint/tsc/build correctos (JS 1.002,24 kB, CSS 41,52 kB). No se ejecutó nada en remoto.

## 2026-12-13 · Footer institucional global

- Nuevo `src/components/SiteFooter.tsx`: tres líneas exactas, correo `ignaciojorqueradiaz.ij@gmail.com` como enlace `mailto:` y `<footer>` semántico. Estilos propios en `src/styles/site-footer.css` (12 px, 500/600, `--ink-2`/`--ink-3`, cursiva en el crédito), reutilizando la escala de `field__label` sin tocar sus estilos.
- Integrado una sola vez en `src/components/AppShell.tsx` después de `<main>` y en `src/features/auth/LoginPage.tsx` mediante `.login--with-footer`. `.shell__container` pasa a `flex: 1` para que el pie quede al final con poco contenido; sin `position: fixed`, absoluto, márgenes negativos ni alturas rígidas. El login conserva título, subtítulo, icono, tarjeta y espaciados; solo se añadió el pie al final del flujo.
- Validación: `npm run lint`, `npx tsc -b` y `npm run build` correctos (exit 0; JS 1.000,50 kB, CSS 41,42 kB). Detector de Impeccable sin hallazgos. Capturas con `impeccable shot` del login real y de un fixture del CSS compilado del App Shell en 1440x900, 768x1024 y 390x844, con contenido corto, contenido extenso y modal abierto.
- **Limitación:** el App Shell se revisó con un fixture, no con una sesión autenticada real; no se modificaron datos ni configuración para obtener una.

## 2026-12-13 · Módulo Pedidos (solo local)

- Nueva migración `20261213000500_create_pedidos_secure.sql`: `public.pedidos` (IDENTITY ALWAYS desde 100001, único e inmutable; cliente 1–120; teléfono E.164; `fecha_entrega date`; `entregado`; `empresa_id` FK RESTRICT; `activo`) y `public.pedido_items` (copias históricas sin FK al catálogo; `medidas jsonb` máximo 10; precio no negativo; `completo`; FK con CASCADE).
- RPC `create_pedido_with_items`, `update_pedido_with_items`, `set_pedido_activo` y `delete_pedido` (`SECURITY DEFINER`, `search_path = ''`, rol explícito). `authenticated` solo conserva `SELECT`; escrituras directas revocadas. Lectura con `list_pedidos` (búsqueda/categoría/orden/paginación/`SUM`) y `pedidos_resumen`.
- Triggers de normalización, fechas, inmutabilidad del número, bloqueo de pedidos entregados e invariantes diferidos (al menos una línea; entrega solo con líneas completas).
- Frontend `src/features/pedidos/` + `src/styles/pedidos.css`, ruta `/pedidos`, filtros con contadores, búsqueda con debounce, paginación 25, modal con selector de producto/variante, medidas dinámicas, total, entrega, desactivar/reactivar y eliminar solo Admin. «Ver pedido» deshabilitado.
- Pruebas nuevas: `10_pedidos.test.sql` (151 aserciones) y `pedidos-rls.local.mjs` (62 comprobaciones, incluye concurrencia, rollback y escenario PED-100010 → PED-100011). Resultados: **479/479 pgTAP**, **62/62 Pedidos**, 37/37 Productos, 42/42 catálogos, 41/41 `admin-users`; lint/tsc/build correctos; `npm audit` 0.
- Revisión visual con `impeccable shot`: login y listado `/pedidos` en 1440x900, 768x1024 y 390x844 con una sesión local temporal; datos y archivos temporales eliminados. El modal no se capturó. Detector de Impeccable sin hallazgos.
- **No realizado:** ninguna operación remota. La migración solo se aplicó en local.

## 2026-12-12 · Tercera auditoría integral (seguridad, arquitectura, calidad y despliegue)

- Auditoría sobre `development` (HEAD `602de92`), árbol limpio. `main` (`848e82e`) está 15 commits por detrás y **no contiene** `.github/workflows/` ni `wrangler.jsonc`.
- Revisados: `wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml`, `dist/` real, historial Git completo (35 commits), bundle y PostgreSQL local (consultas de solo lectura).
- Verificado en local: 328/328 pgTAP; 42/42 catálogos; 37/37 Productos; 41/41 `admin-users`; `npm run lint`, `npx tsc -b` y `npm run build` correctos (JS 779,60 kB, gzip 220,21 kB; CSS 30,96 kB; sin sourcemaps); `npm audit` 0 vulnerabilidades.
- Verificado con SQL local: 21 políticas RLS sin `USING(true)`; `anon` sin privilegios; `authenticated` solo `SELECT` en `users`; RLS activo en 6 tablas sin `FORCE`; `PUBLIC`/`anon` conservan EXECUTE en `tipo_prenda_medidas_canonical`, `enforce_last_admin` y `set_users_updated_at`.
- Verificado: el bundle no contiene claves (`sb_secret_` solo como literal de detección) y el historial no contiene JWT, `sb_secret_*` ni `sbp_*`.
- Hallazgos nuevos (11): CI-01..CI-07, CF-01..CF-03 y FE-01. Cambios de estado: TEST-02 parcialmente resuelto, EVO-03 resuelto en repositorio, EVO-02 parcialmente resuelto; TEST-04 y SEC-03 precisados.
- `README.md` y `mejoras.md` actualizados al estado real (22 y 26 secciones respectivamente).
- **No realizado:** verificación remota de Supabase, acceso al panel de Cloudflare, despliegue y prueba visual.

## 2026-12-12 · Productos: acordeones por empresa cerrados por defecto

- `src/features/productos/ProductosPage.tsx`: el estado pasó de `gruposCerrados` a `gruposAbiertos` y cada grupo se considera abierto solo cuando su entrada es `true` (`gruposAbiertos[grupo.key] === true`), por lo que todas las empresas aparecen cerradas al entrar en `/productos`.
- `toggleGrupo` abre o cierra el grupo elegido y sigue cerrando el detalle expandido cuando se cierra su empresa. No se modificaron estilos, `hidden`/`aria-expanded`, la agrupación, el orden ni el resto de módulos.
- Validación: `npm run lint`, `npx tsc -b` y `npm run build` correctos (exit 0). **No realizado:** comprobación visual en navegador.

## 2026-12-12 · Restablecimiento del scroll al cambiar de ruta

- Nuevo `src/components/ScrollToTop.tsx`: en cada cambio de `pathname` ejecuta `window.scrollTo(0, 0)` dentro de `useLayoutEffect`, por lo que el reinicio ocurre antes del pintado y abarca los ejes vertical y horizontal. Además fija `window.history.scrollRestoration = 'manual'` una sola vez para que el navegador no restaure la posición al usar atrás/adelante.
- Registrado una sola vez en `src/App.tsx`, junto a `Routes`, para cubrir todas las rutas (incluido `/login`) y cualquier navegación de React Router sin lógica por página.
- Diagnóstico del contenedor: el scroll lo controla el documento. `.shell` usa `min-height: 100vh` con la barra lateral `sticky` y `body` no tiene altura fija ni `overflow` propio; no hay contenedor desplazable en el AppShell. Los modales, menús y selectores mantienen su scroll interno (`overflow-y` en `.overlay`, `.modal__body` y la lista del selector) y el bloqueo temporal de `body` de `Modal` no se modifica.
- Validación: `npm run lint`, `npx tsc -b` y `npm run build` correctos (exit 0; JS 779,52 kB, CSS 30,96 kB). **No realizado:** comprobación visual en navegador (no hay entorno visual disponible).

## 2026-12-12 · Correcciones de responsive, modales y límite de medidas

- Productos: se retiró la empresa de cada fila (sigue en el encabezado de la agrupación) y se compactaron las medidas (10,5 px, ajuste de línea, sin recorte). La grilla queda en 3 columnas en escritorio y en dos áreas (nombre/acciones y tipo) en móvil; la búsqueda, agrupación, orden y expansión no cambian.
- Modales: causa raíz identificada en `.overlay` (flex centrado) y `.modal` sin altura máxima, que dejaba la parte superior fuera del recorrido del scroll. Ahora `.modal` es una columna flex con `max-height: calc(100dvh - 2*gap)`, `margin-block: auto` y solo `.modal__body` desplaza (`overflow-y: auto`, `min-height: 0`). Sin cambios en `Modal.tsx`, foco, Escape, portales ni bloqueo del scroll de fondo.
- Tipos de prenda: máximo de 10 medidas en la interfaz (botón deshabilitado, contador 10/10 y aviso `aria-live`, sin `slice`), en Zod (`.max(10)`) y en PostgreSQL.
- Nueva migración `20261213000400_limit_tipo_prenda_medidas.sql`: preflight que aborta si algún registro supera 10 medidas, `CHECK tipo_prenda_medidas_max_check` y `normalize_tipo_prenda_medidas()` reforzada. Aplicada **solo en local**; `public.tipo_prenda` tenía 0 registros al aplicarla.
- Pruebas: nueva `09_tipo_prenda_medidas_limit.test.sql` (12 aserciones) y 5 comprobaciones HTTP añadidas a `catalogs-rls.local.mjs`. Resultados: **328/328 pgTAP PASS** (9 archivos), **42/42 catálogos PASS**, **37/37 productos PASS**, **41/41 admin-users PASS**, lint/tsc/build correctos.
- **No realizado:** ninguna operación remota ni verificación visual en navegador (no hay entorno visual disponible).


## 2026-12-12 · Módulo Productos con variantes por talla

- Nueva migración `20261213000300_create_productos_secure.sql`: `public.productos` (nombre único y canónico 1–120, tipo de prenda y empresa opcionales con `ON DELETE RESTRICT`, `activo`, `updated_at`) y `public.producto_variantes` (`UNIQUE (producto_id, talla_id)`, `ON DELETE CASCADE` desde el producto, `ON DELETE RESTRICT` desde talla, `precio numeric(12,0) >= 0`, `stock integer NULL` con `>= 0`).
- Triggers: normalización del nombre, `created_at`/`updated_at` con `clock_timestamp()` y propagación de cambios de variantes hacia `productos.updated_at`. Constraint triggers `DEFERRABLE INITIALLY DEFERRED` que impiden confirmar un producto sin variantes y la baja de la última variante, sin bloquear el borrado en cascada.
- RPC `create_producto_with_variantes` y `update_producto_with_variantes` (`SECURITY INVOKER`, `search_path=''`, rol validado, payload JSONB validado sin SQL dinámico). RLS: SELECT/INSERT/UPDATE para Admin/Manager, DELETE solo Admin; `authenticated` conserva privilegios y RLS es el control efectivo del borrado.
- Frontend `src/features/productos/`: página `/productos` agrupada por el `"order"` de Empresas con acordeones, fila expandible (tallas, precios y stock), buscador y filtro de estado, menú de tres puntos por rol, formulario con variantes y selectores en modal (tipo de prenda, empresa y tallas múltiple), desactivación/reactivación y eliminación definitiva con confirmación. Estilos en `src/styles/productos.css`; `Modal` admite `size="wide"`; `src/lib/currency.ts` formatea CLP.
- Pruebas nuevas: `supabase/tests/database/08_productos.test.sql` (78 aserciones) y `supabase/tests/edge/productos-rls.local.mjs` (37 comprobaciones, script `test:productos:local`).
- Validación local: lint, `tsc -b` y build correctos; **316/316 pgTAP PASS**, **41/41 admin-users PASS**, **37/37 catálogos PASS**, **37/37 productos PASS**, `npm audit` 0 vulnerabilidades. El runtime local de Edge Functions estaba detenido y se inició para ejecutar su integración.
- **No realizado:** ninguna operación remota. La migración de Productos solo se aplicó en el stack local; la verificación visual en navegador queda pendiente.


## 2026-12-12 · Auditoría integral, documentación y visibilidad de contraseñas

- Auditoría completa del repositorio (rama `development`, commit `8c0f6dd`): arquitectura, autenticación, autorización, RLS, migraciones, Edge Function, frontend, validaciones, rendimiento y pruebas.
- Verificaciones ejecutadas: `npm run lint`, `npx tsc -b`, `npm run build` (JS 744,39 kB, gzip 212,25 kB; CSS 21,33 kB), `npm audit` (0 vulnerabilidades, 269 dependencias), `npm run test:db` (**238/238 PASS**), `npm run test:functions:local` (**41/41 PASS**) y `npm run test:catalogs:local` (**37/37 PASS**).
- Documentación reescrita y actualizada al estado real: `README.md` (22 secciones, Tallas/Empresas/Tipos de prenda, RBAC, RLS, Edge Function, despliegue y limitaciones) y `mejoras.md` (registro por categorías, 9 elementos resueltos, 1 alta, 14 medias, 47 bajas, 18 informativas y CFG-01).
- Nueva funcionalidad aislada: control para mostrar u ocultar contraseñas en `LoginPage` y `UserFormModal` mediante `src/components/PasswordInput.tsx` (iconos `Eye`/`EyeOff`, `type="button"`, `aria-label`/`aria-pressed`/`aria-controls`, estado local sin persistencia, sin remontaje del input) y estilos en `src/styles/base.css`.
- Confirmado por inspección que `TipoPrendaFormModal` no reemplaza el array de medidas ni remonta las filas (`useFieldArray` + `key={field.id}` + `setValueAs`); la prueba visual del foco sigue pendiente.
- **No realizado:** ninguna operación remota (migraciones, snippets, Edge Function, Auth). No se ejecutó `db push`, `migration up --linked` ni `functions deploy`. La prueba visual en navegador tampoco se ejecutó.

## 2026-12-12 · Corrección de foco al escribir medidas

- Causa raíz: `handleMedidaChange` reemplazaba el array completo con `setValue('medidas', …)` en cada pulsación. En React Hook Form 7.93 eso emite `_subjects.array.next`; `useFieldArray` responde con `setFields(values)` y `ids.current = values.map(generateId)`, regenerando todos los `field.id`. Como cada fila usa `key={field.id}`, React la remontaba y el input perdía el foco tras la primera letra.
- Corrección en `TipoPrendaFormModal.tsx`: se eliminó el `setValue` del array y `getValues`; el estado se normaliza con `setValueAs: (value) => value.toUpperCase()` en el registro de cada medida y el valor visible/caret se normaliza en el evento. Solo se actualiza el campo individual al recortar espacios en `onBlur`. Sin `replace`, `reset`, refs manuales ni recuperación artificial de foco; `key={field.id}` se mantiene.
- Validación: `eslint` sin problemas, `tsc -b` y `npm run build` correctos, **238/238 pgTAP PASS**. Comprobación del mecanismo con `createFormControl`: `setValue('medidas', …)` emite un evento de array y `setValue('medidas.0.nombre', …)` no emite ninguno. La prueba interactiva en navegador queda pendiente (no hay navegador headless en el entorno).

## 2026-12-12 · Módulo Tipos de prenda y plantilla de medidas JSONB

- Nueva migración `20261213000200_create_tipos_prenda_secure.sql`: `public.tipo_prenda` con `nombre` (UPPERCASE, único, 1–80), `medidas jsonb not null default '[]'::jsonb`, `"order" bigint not null` y `created_at`.
- Normalización y validación en PostgreSQL: triggers `tipo_prenda_normalize_nombre` y `tipo_prenda_normalize_medidas`; predicado `IMMUTABLE` `tipo_prenda_medidas_canonical(jsonb)` respaldado por un `CHECK`; `assign_tipo_prenda_order` (`MAX("order") + 1` bajo `pg_advisory_xact_lock`); RPC `reorder_tipo_prenda` (`SECURITY INVOKER`) con `up`, `down`, `first` y `last`.
- RLS: SELECT admin/manager/user; INSERT/UPDATE/DELETE admin/manager; `anon` sin privilegios ni EXECUTE de la RPC. `authenticated` conserva los privilegios de tabla y la RPC.
- Snippet `supabase/snippets/20261213_add_tipos_prenda.sql` idempotente: crea la tabla si no existe, aplica `ALTER TABLE` para columnas faltantes, normaliza datos existentes, no sobrescribe posiciones y recrea funciones, triggers, RPC y políticas. Ejecutado dos veces en local sin errores.
- Frontend: `src/features/tipos-prenda/` (esquema Zod, API, hooks TanStack Query, página, tabla con `RowActionsMenu`, formulario con medidas dinámicas y modal de borrado), `src/styles/tipos-prenda.css`, tipos de Supabase, ruta `/tipos-de-prenda` y menú visible para los tres roles con icono `Shirt`.
- Validación local: **238/238 pgTAP PASS** (7 archivos), lint/tsc/build correctos, detector de diseño de Impeccable sin hallazgos y `401` para `anon` en la tabla y la RPC por REST local. No se modificó Pedidos ni se añadieron valores de medidas de clientes.
- **No realizado:** ningún cambio en Supabase remoto. El script manual queda pendiente de ejecución en el SQL Editor.

## 2026-12-12 · Orden manual de Tallas y Empresas

- Añadido `"order" bigint not null` a `public.tallas` y `public.empresas`, con unicidad diferida (`deferrable initially deferred`) y check `>= 1`.
- Altas: triggers `tallas_assign_order`/`empresas_assign_order` asignan `MAX("order") + 1` bajo `pg_advisory_xact_lock`; el cliente no puede elegir la posición. La inicialización existente usa `created_at ASC, id ASC` y solo rellena NULL.
- RPC atómicas `reorder_talla(uuid,text)` y `reorder_empresa(uuid,text)` con acciones `up`, `down`, `first`, `last`; `SECURITY INVOKER`, `search_path=''`, rol validado con `current_app_role()`; EXECUTE solo `authenticated`, `user` recibe `42501`, `anon` sin acceso. El mismo bloqueo serializa altas y movimientos.
- Frontend: `TallasTable`/`EmpresasTable` usan el menú compartido con el orden exacto Subir, Bajar, Subir al principio, Bajar al final, Editar y Eliminar. Las acciones se deshabilitan en los límites o mientras hay una operación/recarga; cada movimiento llama a una sola RPC, invalida TanStack Query y muestra toast Sonner.
- Consultas `fetchTallas`/`fetchEmpresas` ordenan por `"order"` ascendente; se actualizaron los tipos de Supabase. No existen todavía selectores de productos en el repositorio.
- Migraciones originales `20261213000000_create_tallas_secure.sql` y `20261213000100_create_empresas_secure.sql` ampliadas con `"order"`, restricciones, triggers y RPC. Se añadió `supabase/snippets/20261213_add_catalog_order.sql` para bases existentes (no es migración, no borra datos, idempotente).
- Validación local: **179/179 pgTAP PASS** (6 archivos), **37/37 HTTP de catálogos PASS**, **41/41 admin-users PASS**, lint/tsc/build correctos. El snippet se aplicó dos veces en local y la inicialización determinista se probó en una tabla temporal.
- **No realizado:** ningún cambio en Supabase remoto. Pendiente que el operador ejecute el snippet o las migraciones manualmente.

## 2026-12-12 · Tallas UPPERCASE, módulo Empresas y consolidación de migraciones

- `public.tallas` y `public.empresas` normalizan `nombre` a UPPERCASE con `trigger BEFORE INSERT OR UPDATE`, `trim`, rechazo de vacíos y unicidad canónica; la concurrencia la resuelve el índice único.
- Consolidación: se eliminaron `20261211000000_create_tallas.sql`, `20261212000100_secure_tallas_rls.sql` y `20261212000200_secure_empresas_rls.sql`; se crearon `20261213000000_create_tallas_secure.sql` y `20261213000100_create_empresas_secure.sql` con tabla, restricciones, normalización, RLS, políticas y grants.
- RLS idéntico en ambas tablas: SELECT admin/manager/user; INSERT/UPDATE/DELETE admin/manager; anon sin acceso. Se reutiliza `public.current_app_role()`.
- Frontend: utilidad `normalizeUppercaseText`, Tallas normalizada al escribir/enviar/mostrar; módulo Empresas completo (servicio, hooks, página, tabla, formularios y confirmación), ruta `/empresas` y entrada en el App Shell encima de Tallas.
- Validación local: `db reset --local` con 3 migraciones; **141/141 pgTAP PASS**; **41/41 admin-users PASS**; **31/31 RLS/normalización HTTP de catálogos PASS** (`npm run test:catalogs:local`); `npm run lint`, `npx tsc -b` y `npm run build` correctos.
- **No realizado:** ningún cambio en Supabase remoto. Pendiente revisar el historial remoto, eliminar manualmente las tablas vacías, reconciliar `schema_migrations` y aplicar las migraciones.

## 2026-12-12 · Diagnóstico y corrección del 403 de `admin-users`

- Reporte del operador: `POST /functions/v1/admin-users` devolvía `403 forbidden` con una cuenta `role = 'admin'` del proyecto remoto, pese a existir el perfil y la política `users_select_own_or_admin`.
- Causa inmediata: la función leía el rol con el cliente del solicitante (anon + JWT + RLS) y `.maybeSingle()`; si RLS devolvía 0 filas, respondía `403 forbidden` sin distinguirlo de un rol no admin.
- Corrección en `supabase/functions/admin-users/index.ts`: tras `auth.getUser(jwt)`, el rol se lee con el cliente `service_role` filtrando exclusivamente por el UUID validado. Se añade `profile_missing` para una cuenta sin perfil y logs seguros en los rechazos (`forbidden` queda reservado a un rol distinto de admin). RLS y `verify_jwt` no se modifican.
- Validación local: **41/41 PASS** con el runtime recargado; prueba de humo: sin perfil → `403 profile_missing`, perfil `manager` → `403 forbidden`; `npm run lint` y `npm run build` correctos.
- Resolución de claves: `SUPABASE_PUBLISHABLE_KEYS.default` → `SUPABASE_ANON_KEY` → `SUPABASE_PUBLISHABLE_KEY`, y `SUPABASE_SECRET_KEYS.default` → `SUPABASE_SERVICE_ROLE_KEY`. Validados 10/10 casos de resolución y 41/41 tests locales; la falta de variables produce 500 `misconfigured` con log solo de estados, nunca valores.
- El runtime local no recarga la función por sí solo: fue necesario reiniciar `supabase_edge_runtime_*` para validar el código nuevo.
- Error `42501` en Cloud tras la v2: causa comprobada. Supabase-JS enviaba la secret key nueva (`sb_secret_...`, que no es JWT) también como `Authorization: Bearer`; PostgREST no la autenticaba y ejecutaba la consulta con el rol `anon`, sin `SELECT` en `public.users`. Corregido con un `fetch` del cliente administrativo que deja la clave secreta solo en `apikey`; verificado con mock HTTP y contra el stack local, 41/41 tests, lint y build correctos.
- Pendiente: redesplegar `admin-users` en Cloud y validar con el Admin real.



## 2026-12-12 · Validación local de RBAC y Edge Function

- Supabase CLI 3.6.0 instalada como devDependency; Node v22.22.3 y Docker 29.10.1 verificados.
- `npx supabase start` correcto; stack local en `127.0.0.1:54321/54322`. Ajuste de config exigido por CLI 3.6: `[inbucket]` → `[local_smtp]`.
- `npx supabase db reset --local`: 4 migraciones aplicadas en orden sin errores.
- `npx supabase test db`: **90/90 aserciones PASS** (41 esquema, 17 users, 17 tallas, 15 guardrails).
- Verificación directa: `users` y `tallas` existen; `empresas` no existe en local; 5 políticas, 2 triggers, `current_app_role` SECURITY DEFINER, grants correctos.
- Integración `admin-users` con cuentas temporales: **41/41 comprobaciones PASS**. Sin autenticación 401; Manager/User 403; CRUD Admin correcto; rol degradado 403; cuenta Auth eliminada 401/403; perfil eliminado 403; self-delete/self-role 403.
- Corregida la prueba 01 tras detectar que pgTAP 3.36 no acepta el nombre de restricción en `has_check`; se conservaron las 41 aserciones.
- Pruebas idempotentes: se añadió aislamiento transaccional (limpieza con el trigger de último Admin desactivado solo en setup y reactivado antes de las aserciones). Secuencia final `admin-users` (41 PASS) → pgTAP (90 PASS).
- `.env.local` creado con URL y clave publishable locales; ignorado por Git.
- `npm run lint`, `npx tsc -b` y `npm run build` correctos (JS 710,80 kB, CSS 18,34 kB).
- **Pendiente:** validación visual de la interfaz, migraciones/despliegue remotos y bootstrap del Admin remoto.

## 2026-12-12 · Implementación de RBAC, RLS y gestión de usuarios

- Creado `public.users` versionado en `supabase/migrations/20261212000000_create_users_rbac.sql`: rol obligatorio, FK a `auth.users` con cascada, email único normalizado, RLS de lectura propia/Admin y escrituras solo con `service_role`.
- Añadidos `current_app_role()`, `set_users_updated_at()` y `enforce_last_admin()` con `pg_advisory_xact_lock`.
- Reescritas las políticas de `tallas` en `20261212000100_secure_tallas_rls.sql`; migración condicional para `empresas` en `20261212000200_secure_empresas_rls.sql`.
- Creada la Edge Function `admin-users` (list/create/update/delete) con validación JWT, exigencia de rol Admin, Zod y compensaciones.
- Frontend: perfil y estados de autorización, `RequireRole`, navegación filtrada, Tallas de solo lectura para User y módulo Gestionar usuarios.
- 90 aserciones pgTAP en `supabase/tests/database/` y script `test:db`.
- Verificado: `npm run lint`, `npx tsc -b` y `npm run build` correctos (JS 710,80 kB, CSS 18,34 kB).
- **No realizado en esa entrega:** migraciones remotas y despliegue de la Edge Function. La ejecución de pgTAP y las pruebas de la función se completaron después en local (ver el hito de validación local).
- Documentación actualizada: `README.md`, `MEJORAS.md` (sección 11), `memory-bank/index.md`, `active-context.md` y `architecture.md`.

## 2026-12-12 · Auditoría técnica integral

- Auditoría completa (rama `development`, commit `55934b3`): arquitectura, autenticación, RBAC, RLS, modelo de datos, dependencias, build y documentación.
- Verificación remota en modo lectura: `empresas` y `tallas` existen (`anon` recibe `42501`); el resto de tablas del negocio no existía (`PGRST205`).
- Comprobaciones: `npm run lint` (0 avisos), `npx tsc -b` (correcto), `npm run build` (correcto), `npm audit` (0 vulnerabilidades). Sin pruebas automatizadas.
- Documentación creada/actualizada: `README.md` y `MEJORAS.md` con 39 hallazgos.


## 2026-12-11

- Auditoría inicial del proyecto: stack confirmado en `package.json`, cliente Supabase en `src/lib/supabase.ts`, sistema visual en `src/styles/base.css` y `src/styles/content-gutters.css` (que no estaban importados en la aplicación, ahora sí desde `src/main.tsx`).
- Verificación del esquema remoto en modo lectura: `empresas` existe (acceso anónimo denegado por RLS); `tallas`, `tipos_de_prenda`, `productos`, `productos_tallas`, `perfiles` y `profiles` no existen.
- Primera versión funcional: login con Supabase Auth, rutas protegidas, App Shell, módulo Tallas con TanStack Query, formularios RHF + Zod, notificaciones Sonner y páginas provisionales.
- Verificación: `npm run build` y `npm run lint` sin errores; revisión visual del login, shell, tabla, menú flotante, modales, estados de carga, vacío y error en escritorio y móvil.

## 2026-12-13 · Ajustes funcionales y visuales de Pedidos

- Listado `/pedidos`: skeleton rediseñado con el patrón de Productos y selector de filtros nativo con las cuatro categorías y contadores. El skeleton del modal no se tocó.
- Modales: eliminado «Prenda completa»; «Pedido entregado» transforma todas las líneas a `completo: true` en el envío del formulario, sin cambios en las RPC. Medidas personalizadas convertidas en sección desplegable accesible.
- Medidas: valores vacíos admitidos en Zod, payload y PostgreSQL, manteniendo claves UPPERCASE, máximo 10, unicidad y límites de longitud.
- Nombre del cliente normalizado a MAYÚSCULAS en UI, Zod, API y PostgreSQL; los históricos se rellenan en la migración.
- Migración incremental `20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql` aplicada **solo en local** (`migration up`). Snippet `20261213_pedidos_medidas_vacias_nombre_uppercase.sql` validado dos veces con `ON_ERROR_STOP=1`.
- Verificado en local: 494/494 pgTAP (166 en Pedidos), 67/67 integración Pedidos, lint/tsc/build correctos (JS 998,20 kB, CSS 38,94 kB). `db reset --local` no se ejecutó para no borrar las cuentas locales. Fixture con el CSS real capturado a 1440/768/390 px; app autenticada pendiente.

## 2026-12-13 · Identidad visual con icono Dress

- Nuevo componente reutilizable `src/components/DressIcon.tsx`: SVG con los dos trazados exactos del icono Dress de Lucide (la versión instalada de `lucide-react` no incluye `Dress`), `stroke="#000000"` fijo, `aria-hidden`, tamaño y grosor parametrizables. Sin dependencias nuevas.
- App Shell: icono a la izquierda de «Prismar Suite» en la barra lateral (17 px, `gap: 7px`) y en la marca del topbar móvil (15 px, `gap: 6px`); solo se añadió `display: flex`/`inline-flex` y `align-items: center`. La altura del topbar (52 px) y el espaciado de navegación no cambian.
- Login: icono de 40 px independiente del bloque de texto, posicionado en absoluto en la esquina superior derecha de `.login__card` (`top: 20px; right: 20px`). El texto, el subtítulo y la separación existente quedan intactos.
- Favicon: `public/favicon.svg` reemplazado por un cuadrado blanco de 64×64 con esquinas redondeadas (`rx=14`) y el Dress negro centrado con 12 px de margen; `index.html` apunta a `/favicon.svg?v=2`. Verificado por HTTP (`200`, `image/svg+xml`).
- Validación: `npm run lint`, `npx tsc -b` y `npm run build` correctos (JS 999,72 kB, CSS 40,54 kB); capturas emuladas del login real en 1440/768/390 px sin desbordamiento (`scrollWidth === innerWidth`), App Shell con fixture del CSS compilado y favicon revisado a 64/32/16 px. Sin cambios funcionales, SQL, RPC, RLS, rutas ni autenticación.




## 2026-12-16 · Limpieza SQL consolidada y documentación

- supabase/migrations/ conserva intactas las 15 migraciones para compatibilidad con Supabase CLI (db push, migration list, db reset).
- Nueva carpeta supabase/schema/ con 12 archivos SQL (uno por tabla y las RPC de Pedidos/Pagos) y README.md; reconstruye el estado final consolidado. Validada ejecutándola completa en orden sobre una base PostgreSQL 17 temporal local con esquema uth mínimo: 11 tablas, 35 políticas, 65 funciones, 33 triggers, 35 índices y fila EFECTIVO.
- Snippets redundantes eliminados; se conserva únicamente supabase/snippets/20261214_recrear_cuenta_efectivo.sql como herramienta independiente.
- Documentación actualizada: README.md (organización SQL en §18, notas persistentes, 15 migraciones, 11 tablas) y mejoras.md (PED-16 resuelto, estados actualizados y pendientes reales en §30).
- Sin cambios de código funcional ni operaciones remotas; lint, build, pgTAP e integraciones HTTP no re-ejecutados el 2026-12-16.
