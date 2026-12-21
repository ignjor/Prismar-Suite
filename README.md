<p align="center">
  <picture>
    <img alt="Logo de la app" src="public/favicon.svg" width="70">
  </picture>
</p>

# Prismar Suite

Aplicación web interna de gestión administrativa para **PRISMAR CONFECCIONES**. Es una SPA (React + Vite) que usa Supabase para autenticación, base de datos PostgreSQL con RLS, PostgREST y una Edge Function administrativa, y que se publica como assets estáticos mediante **Cloudflare Workers**.

Este documento describe el estado verificable del repositorio al **2026-12-16**, rama `development` (HEAD `955441b`, con el Dashboard financiero mensual implementado, sus correcciones de pagos/cuentas por cobrar/historial, los scripts manuales de datos demo y el esquema SQL consolidado en `supabase/schema/`). La rama `main` (`848e82e`, 2026-12-11) está **48 commits por detrás** y **todavía no contiene** el workflow de despliegue ni `wrangler.jsonc`.

| Elemento | Estado |
|---|---|
| Código y documentación | Revisados en `development` (HEAD `955441b`); incluye vista de detalle `/pedido/:id`, QR real del ticket, pagos editables en pedidos entregados, notas del taller persistentes, filtro «Todos», Dashboard financiero mensual y scripts manuales demo del Dashboard |
| Lint, TypeScript y build | **Correctos** en la última verificación registrada (2026-12-16, tras la corrección del Dashboard); no se re-ejecutaron pruebas pgTAP ni integraciones HTTP en esa tarea |
| Bundle de producción | JS 1.131,03 kB (gzip 308,97 kB) y CSS 71,29 kB (gzip 11,87 kB), en un único chunk; sin sourcemaps (medición del 2026-12-16) |
| Pruebas pgTAP locales | **17 archivos** en `supabase/tests/database/` (incluye `14_notas_pedido.test.sql`, 50 aserciones, y `17_dashboard_pedidos_activos.test.sql`, 37 aserciones). No re-ejecutadas completas el 2026-12-16. Última ejecución registrada del conjunto (2026-12-15): **723/723 PASS en 12 archivos**; el 2026-12-18 se ejecutaron en una base temporal local `17_dashboard_pedidos_activos.test.sql` (37/37), `16_dashboard_rpc.test.sql` (92/92), `15_gastos.test.sql` (47/47) y `11_cuentas_bancarias_pagos.test.sql` (193/193). `13_pedido_entregado_pagos.test.sql` **falla en el montaje** (35 planificadas, 0 ejecutadas) por un `INSERT` inválido en `cuentas_bancarias` (ver §16) |
| Integración local `admin-users` | **41/41 PASS** (última ejecución: 2026-12-14; no re-ejecutada el 2026-12-15 ni 2026-12-16) |
| Integración local Tallas/Empresas/Tipos de prenda (RLS, orden, normalización, límite) | **42/42 PASS** (última ejecución: 2026-12-14) |
| Integración local Productos (RPC, RLS, invariantes) | **37/37 PASS** (última ejecución: 2026-12-14) |
| Integración local Pedidos (RPC, RLS, numeración, concurrencia, historial, medidas vacías) | **72/72 PASS** (última ejecución: 2026-12-14) |
| Integración local Cuentas Bancarias y Pagos (normalización, EFECTIVO, orden, RLS, reglas financieras, eliminación física) | **62/62 PASS** (última ejecución: 2026-12-14) |
| Dependencias | `npm audit`: **0 vulnerabilidades** (verificado el 2026-12-15) |
| Proyecto remoto de Supabase | **No verificado** desde este entorno |
| Migraciones y esquema SQL | **15 migraciones históricas** conservadas en `supabase/migrations/` y **esquema final consolidado** en `supabase/schema/` (12 archivos: un archivo por tabla más las RPC de Pedidos/Pagos). **3 snippets manuales independientes** en `supabase/snippets/`: recuperación de la cuenta EFECTIVO y scripts `dashboard_demo_seed.sql` / `dashboard_demo_cleanup.sql` para datos de prueba del Dashboard (no son migraciones y no se han ejecutado contra Supabase). Según el contexto del proyecto, todas las migraciones y funciones existentes están aplicadas en la base de datos; no se re-verificó el estado remoto |
| Esquema consolidado | **Validado localmente el 2026-12-16**: los 12 archivos se ejecutaron en orden sin errores sobre una base PostgreSQL 17 temporal con esquema `auth` mínimo; resultado: **11 tablas, 35 políticas RLS, 65 funciones, 33 triggers, 35 índices y la fila EFECTIVO** |
| Hosting | `wrangler.jsonc` y workflow revisados; **el despliegue real y la cuenta de Cloudflare no se verificaron** |
| CI/CD | Workflow `deploy-cloudflare.yml` existe en `development`; **no está en `main`**, por lo que aún no se ejecuta |
| Prueba visual | Fixtures con el CSS compilado real en 1440, 768, 390 y 320 px (tabla de Cuentas, formularios, panel de pagos, menús, resumen y Dashboard); la vista `/pedido/:id` y la app autenticada no se capturaron por no existir un flujo E2E |
| Secretos | No hay archivos de entorno versionados. El bundle no contiene claves (`sb_secret_` aparece solo como literal de detección de `supabase-js`); revisado el 2026-12-14 |

### Índice

1. Descripción general
2. Objetivo y alcance
3. Módulos y funcionalidades
4. Roles y permisos reales
5. Tecnologías y dependencias verificadas
6. Arquitectura general
7. Estructura de carpetas relevante
8. Autenticación, sesiones y recuperación
9. Base de datos y modelo de datos
10. Edge Function `admin-users`
11. Validaciones importantes
12. Visibilidad de contraseñas
13. Postura de seguridad
14. Variables de entorno
15. Instalación y ejecución local
16. Comandos y pruebas
17. Configuración necesaria de Supabase
18. Organización SQL, reconstrucción y aplicación manual
19. Despliegue e infraestructura (Cloudflare Workers y GitHub Actions)
20. Limitaciones actuales
21. Documentación adicional
22. Desarrollador

## 1. Descripción general

| Dato | Valor |
|---|---|
| Nombre | Prismar Suite (`prismar-suite`, versión `0.0.0`, privada) |
| Tipo | SPA empresarial + Supabase (Auth, PostgREST, PostgreSQL y Edge Functions) |
| Propósito | Centralizar la gestión administrativa de PRISMAR CONFECCIONES |
| Rama de trabajo | `development` |
| Estado general | Autenticación, RBAC, catálogos (Tallas, Empresas, Tipos de prenda), administración de usuarios, Productos, Pedidos, vista de detalle «Ver pedido», Cuentas Bancarias, Pagos, Notas del taller persistentes y Dashboard financiero mensual implementados; hosting y despliegue automatizado configurados en código pero **no verificados en producción** |

Prismar Suite **no es un producto terminado**. La implementación actual cubre acceso, autorización por roles, tres catálogos maestros, la administración de cuentas, el catálogo comercial de Productos, el módulo Pedidos con copias históricas, numeración permanente y filtro «Todos», la vista de detalle `/pedido/:id` con entrega global, estados por producto, pagos, notas del taller persistentes por pedido y WhatsApp, el catálogo de Cuentas Bancarias con la cuenta especial EFECTIVO, el registro de pagos por pedido con eliminación física y un Dashboard financiero mensual con indicadores de pagos, pedidos, cuentas por cobrar, pagos por cuenta e historial de pedidos del mes. Reportes adicionales, exportaciones, comprobantes y vista pública por QR todavía no existen.

## 2. Objetivo y alcance

**Objetivo:** disponer de una base administrativa segura y mantenible para los procesos de PRISMAR CONFECCIONES, empezando por el control de acceso, los catálogos básicos y el catálogo comercial de productos.

**Incluido hoy:**

- Autenticación con Supabase Auth (correo y contraseña) y sesión persistida.
- Perfil y rol en `public.users` como fuente de verdad de la autorización.
- Roles `admin`, `manager` y `user`.
- Rutas protegidas y navegación filtrada por rol.
- Módulo **Tallas**: catálogo con nombre normalizado, orden manual y CRUD.
- Módulo **Empresas**: mismo patrón que Tallas.
- Módulo **Tipos de prenda**: catálogo maestro independiente con nombre normalizado y plantilla de medidas en JSONB.
- Módulo **Productos**: producto general con nombre único, tipo de prenda y empresa opcionales, y una o más variantes por talla con precio y stock; RPC transaccionales, desactivación/reactivación, eliminación definitiva solo Admin y listado agrupado por empresa.
- Módulo **Pedidos**: cliente, teléfono E.164, fecha de entrega, empresa opcional y productos con copias históricas independientes del catálogo; número permanente desde `PED-100001`, totales agregados, filtros Activos/Atrasados/Entregados/Todos/Inactivos, búsqueda en servidor, paginación, RPC transaccionales, desactivación/reactivación y eliminación solo Admin (bloqueada si el pedido tiene pagos).
- **Vista de detalle del pedido** (`/pedido/:id`, Admin/Manager): cabecera con estado, entrega global (`set_pedido_entregado`) independiente del estado de las líneas, productos con búsqueda/filtro y cambio de estado por línea, tarjeta de pagos, notas del taller persistentes (tabla `public.notas`, máximo 10), enlace de WhatsApp, impresión, edición y eliminación.
- Módulo **Cuentas Bancarias**: catálogo con nombre normalizado, bancos y tipos de cuenta de Chile centralizados, orden manual y cuenta especial **EFECTIVO** predeterminada y protegida.
- **Pagos por pedido**: en los modales Nuevo Pedido / Editar Pedido el registro, la edición y la eliminación física se confirman al pulsar **Guardar pedido** (panel flotante, validación del saldo pendiente y guardado atómico junto con el pedido). En `/pedido/:id`, la tarjeta Pagos aplica altas, ediciones y eliminaciones al instante mediante `update_pedido_pagos`, también en pedidos entregados.
- **Dashboard financiero** (`/dashboard`, Admin/Manager): selector mensual en Santiago, tarjetas de pagos recibidos, pedidos creados, valor de pedidos y variación de pagos recibidos; gráfico de seis meses con tooltip; cuentas por cobrar con saldo de meses anteriores; pagos por cuenta; e historial de pedidos del mes con filtro por saldo y carga de todos los resultados. Ver «Dashboard financiero (`/dashboard`)».
- Módulo **Gestionar usuarios** (solo Admin) a través de la Edge Function `admin-users`.
- RLS y privilegios SQL por rol en `public.users`, en los tres catálogos y en las tablas de Productos, Pedidos, Cuentas Bancarias y Pagos.
- Controles para mostrar u ocultar contraseñas en el login y en el formulario de usuarios.
- **Impresión térmica de pedidos** sobre la impresora Bluetooth MPT-II desde el navegador (Web Serial en Windows y Web Bluetooth en Android), con vista previa del ticket de 58 mm y QR del pedido hacia `/pedido/{uuid}`. Ver «Impresión térmica de pedidos (MPT-II)».
- Pruebas pgTAP e integraciones locales.

**Fuera del alcance actual:**

- Reportes adicionales, exportaciones, comprobantes y vista pública por QR.
- Notas del taller fuera de `public.notas`: las notas se persisten por pedido (máximo 10) mediante RPC; no hay adjuntos, notas globales ni historial de versiones de notas.
- Vista pública del pedido por QR sin sesión: el QR abre la ruta interna `/pedido/:id`, protegida por sesión y rol Admin/Manager.
- Clientes como entidad independiente: el pedido guarda nombre y teléfono; no existe una tabla de clientes.
- Inventario, movimientos de stock e historial de precios.
- Recuperación de contraseña, cambio de contraseña por el propio usuario, MFA, auditoría funcional y notificaciones por correo.
- Integración de Storage desde la aplicación.
- Verificación del despliegue real en Cloudflare y del estado remoto de Supabase.
- Validaciones automáticas de pruebas, dependencias y seguridad en el pipeline (el workflow actual solo ejecuta lint, build y despliegue).

## 3. Módulos y funcionalidades

| Módulo | Ruta | Estado real | Admin | Manager | User |
|---|---|---|---|---|---|
| Iniciar sesión | `/login` | Implementado | — | — | — |
| Tallas | `/tallas` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Empresas | `/empresas` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Tipos de prenda | `/tipos-de-prenda` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Gestionar usuarios | `/usuarios` | Implementado solo para Admin; usa `admin-users` | CRUD | Sin acceso | Sin acceso |
| Pedidos | `/pedidos` | Implementado; Admin y Manager gestionan, solo Admin elimina; incluye pagos e impresión térmica del ticket | CRUD + eliminar | Crear, editar, desactivar, reactivar | Sin acceso |
| Ver pedido | `/pedido/:id` | Implementado; detalle, entrega global, estado por producto, pagos, notas persistentes e impresión | Acceso + eliminar (solo sin pagos) | Acceso; pagos y estado de líneas (no en entregados); eliminar no | Sin acceso |
| Dashboard | `/dashboard` | Implementado (antes `/cuentas`); panel financiero y operativo mensual | Acceso | Acceso | Sin acceso |
| Cuentas Bancarias | `/cuentas-bancarias` | Catálogo implementado con EFECTIVO protegido y orden manual | CRUD + reordenar | CRUD + reordenar | Sin acceso |
| Productos | `/productos` | Implementado; Admin y Manager gestionan, solo Admin elimina | CRUD + eliminar | Crear, editar, desactivar, reactivar | Sin acceso |

La ruta raíz y las rutas desconocidas redirigen a `/pedidos` (`DEFAULT_ROUTE` en `src/features/auth/RouteGuards.tsx`); el rol `user`, sin acceso a Pedidos, entra en `/tallas` (`FALLBACK_ROUTE`). La antigua ruta `/cuentas` redirige a `/dashboard` por compatibilidad.

### Tallas, Empresas y Tipos de prenda

Los tres catálogos comparten el mismo patrón de implementación:

- Página con búsqueda local, tabla, modales de alta/edición y confirmación de borrado.
- Hooks de TanStack Query con claves que incluyen el `userId` (`['tallas', userId]`, `['empresas', userId]`, `['tipos-prenda', userId]`).
- Acciones por fila: Subir, Bajar, Subir al principio, Bajar al final, Editar y Eliminar.
- El orden se persiste en la columna `"order"`. La interfaz solo lo cambia mediante RPC; PostgreSQL no impide que un Admin/Manager autorizado actualice `"order"` directamente por API (ver DB-10 en `mejoras.md`). La búsqueda no altera el orden.
- Los roles `admin` y `manager` ven y ejecutan las acciones de escritura; `user` solo lectura. La interfaz las oculta y RLS las deniega.

### Tipos de prenda en detalle

- Es un **catálogo maestro independiente**: no tiene claves foráneas ni relaciones con productos, pedidos ni empresas.
- El nombre se normaliza a MAYÚSCULAS sin espacios externos en la interfaz, en Zod, en la API y en PostgreSQL (trigger + restricciones).
- `medidas` es una columna `jsonb not null default '[]'` que contiene **nombres de medidas**, no los valores de cada cliente. Cada elemento se normaliza a MAYÚSCULAS, se rechazan vacíos y duplicados, se conserva el orden de ingreso y se admiten **como máximo 10 medidas** por tipo de prenda.
- El array vacío es válido: un tipo de prenda puede no requerir medidas.
- El orden se persiste en `"order"` (bigint). Las altas reciben `MAX("order") + 1` en PostgreSQL. La aplicación solo reordena mediante RPC; un Admin/Manager autorizado podría actualizar `"order"` directamente por API porque no existe un trigger de protección en UPDATE (ver DB-10).
- El reordenamiento se realiza con la RPC `reorder_tipo_prenda` y las acciones `up`, `down`, `first` y `last`.
- Permisos: lectura para `admin`, `manager` y `user`; escritura y reordenamiento solo para `admin` y `manager`.
- El formulario usa `useFieldArray` con `key={field.id}` y no reemplaza el array mientras se escribe; el objetivo es evitar el remontaje de filas y la pérdida de foco.

### Productos en detalle

- Ruta `/productos`, protegida con `RequireRole` para Admin y Manager (la misma política que aplica RLS).
- Un **producto general** agrupa una o más **variantes por talla**; no se crea un producto por cada talla.
- `nombre`: obligatorio, único globalmente, normalizado a MAYÚSCULAS sin espacios externos (1–120 caracteres) en UI, Zod, API, trigger y restricciones canónicas. Desactivar un producto **no libera** su nombre.
- `tipo_prenda_id` y `empresa_id` son opcionales (`ON DELETE RESTRICT`); cada producto pertenece como máximo a una empresa.
- Variantes: `precio numeric(12,0)` obligatorio y no negativo (pesos chilenos enteros) y `stock integer` opcional (`NULL` = sin stock ingresado, `0` = sin existencias).
- `UNIQUE (producto_id, talla_id)`: la base de datos impide repetir la misma talla en un producto.
- La creación y la actualización usan las RPC `create_producto_with_variantes` y `update_producto_with_variantes` (una sola transacción). Si una variante falla, no queda ningún producto parcial.
- Constraint triggers diferidos garantizan que un producto existente no pueda quedar sin variantes; el borrado del producto elimina sus variantes con `ON DELETE CASCADE` sin que el invariante lo bloquee.
- `updated_at` se mantiene con triggers, incluidos los cambios de precio/stock y el alta o baja de variantes; la fecha del producto se refresca sin depender del cliente.
- El listado se ordena por `updated_at DESC` (con `created_at DESC` e `id DESC` como criterios secundarios) y se agrupa por empresa usando el `"order"` actual de `public.empresas`. Los productos sin empresa aparecen en «SIN EMPRESA ASIGNADA».
- La tabla principal muestra el nombre y el tipo de prenda con sus medidas (en texto pequeño); la empresa se muestra solo en el encabezado de su agrupación y no se repite en cada fila. El detalle de tallas, precios y stock se abre con «Ver producto» y solo hay un producto expandido a la vez.
- Desactivar/reactivar cambia `activo` sin borrar datos. La eliminación definitiva exige confirmación y está reservada a Admin, también en PostgreSQL.

### Pedidos en detalle

- Ruta `/pedidos`, protegida con `RequireRole` para Admin y Manager. Admin y Manager crean, editan, desactivan y reactivan; solo Admin elimina.
- `public.pedidos`: `numero_pedido bigint GENERATED ALWAYS AS IDENTITY (START WITH 100001 INCREMENT BY 1 NO CYCLE)`, `UNIQUE` y `NOT NULL`. PostgreSQL asigna el número; el frontend nunca lo envía ni lo calcula y no puede modificarse. Los saltos por rollback o eliminación son esperados y la secuencia no retrocede.
- `public.pedido_items` guarda **copias históricas** e independientes: `nombre`, `tipo_prenda`, `empresa`, `talla`, `precio` y `cantidad`. No tiene claves foráneas hacia `productos`, `producto_variantes`, `tallas`, `tipo_prenda` ni `empresas`; los cambios o la baja del catálogo no alteran un pedido existente.
- Crear o editar un pedido se realiza con las RPC `create_pedido_with_items` y `update_pedido_with_items`, en una sola transacción. Al agregar una línea nueva, PostgreSQL valida producto activo, variante del producto y talla, y construye las copias desde el catálogo. En líneas existentes solo se pueden cambiar `medidas`, `precio`, `cantidad` y `completo`.
- El listado reutiliza el patrón visual de Productos: skeleton de carga con grupos, títulos y filas de 34 px; selector de filtros nativo (`select.select.toolbar__filter`) con las cinco categorías (Activos, Atrasados, Entregados, Todos e Inactivos; la interfaz actual **no** muestra contadores en la etiqueta). Cambiar de categoría reinicia la página a 1; la búsqueda mantiene el debounce de 300 ms y TanStack Query evita solicitudes duplicadas.
- `medidas` es un objeto JSONB (`{"CADERA":"20CM"}`): claves en MAYÚSCULAS sin espacios externos, sin duplicados tras normalizar, valores de texto de hasta 60 caracteres y máximo 10 medidas. Se admiten `{}` y valores vacíos (`{"LARGO":"","CADERAS":""}`), de modo que las medidas pueden completarse después de registrar el pedido. El frontend conserva esas claves al enviar el formulario.
- El nombre del cliente se almacena y muestra en **MAYÚSCULAS**, sin espacios externos y con los espacios internos consecutivos normalizados. La normalización se aplica al escribir, en Zod, en la capa API y en PostgreSQL (función + trigger + `CHECK`). La migración `20261213000600` también normaliza los registros históricos.
- Estados independientes: `pedidos.activo`, `pedidos.entregado` y `pedido_items.completo`. La clasificación del listado es derivada y excluyente: Inactivos (`activo = false`), Entregados (`activo` y `entregado`), Atrasados (`activo`, pendiente y `fecha_entrega` anterior a la fecha de Santiago) y Activos (resto). Prioridad: Inactivos > Entregados > Atrasados > Activos. El filtro «Todos» (entre Entregados e Inactivos) muestra todos los pedidos activos, excluyendo los inactivos.
- En los modales Nuevo Pedido y Editar Pedido se eliminó el control individual «Prenda completa». «Pedido entregado» sigue disponible: si está desmarcado se conservan los estados actuales de las líneas; si está marcado, el formulario transforma todas las líneas a `completo: true` antes de enviar el payload. La transformación pertenece solo a los formularios; las RPC no completan líneas automáticamente. Las RPC `create_pedido_with_items` y `update_pedido_with_items` mantienen la regla de no entregar un pedido con líneas incompletas y la de no reabrir ni editar un pedido ya entregado; la entrega global desde «Ver pedido» usa `set_pedido_entregado`, que no modifica las líneas (ver «Vista de detalle del pedido»).
- La sección «Medidas personalizadas» de cada línea es desplegable: empieza contraída, usa un botón `type="button"` con `aria-expanded`/`aria-controls`, se opera con teclado y conserva los valores al cerrarla porque los inputs permanecen montados. Su contenido, dimensiones, estilos y distribución no cambiaron.
- Cada línea tiene un campo `CANTIDAD` editable a la derecha de `Precio de la línea`, con `type="number"`, `min="1"` y `step="1"`. En móvil ambos campos permanecen en la misma fila (`minmax(0, 1fr) minmax(90px, 120px)`). Las líneas nuevas empiezan en `1`; al editar se recupera la cantidad guardada. La cantidad es independiente por línea y no se fusiona con líneas del mismo producto.
- Agregar dos veces el mismo producto crea dos registros separados en `pedido_items`, cada uno con su cantidad, sus medidas y su precio. El formulario muestra un aviso pequeño en rojo cuando detecta el mismo producto en más de una línea, sin bloquear el guardado; el aviso desaparece al eliminar las repeticiones.
- El modal «Agregar producto al pedido» ordena los productos con el mismo criterio de `/productos`: primero por el `"order"` de la empresa asignada (catálogo de Empresas ya ordenado), luego por la posición del producto en el listado (`updated_at DESC, created_at DESC, id DESC`) y, dentro del grupo, por el orden de las tallas. Los productos sin empresa asignada quedan al final. No se añadieron consultas por producto ni se modificó la presentación del modal.

- Un pedido no puede quedar sin productos: `assert_pedido_integridad` lo comprueba con constraint triggers diferidos. Desde la migración `20261215000000`, `entregado` es independiente del estado de las líneas: `set_pedido_entregado` marca la entrega global sin tocar `pedido_items.completo` (la entrega puede hacerse con productos pendientes). Las RPC `create_pedido_with_items` y `update_pedido_with_items` conservan la regla anterior (`p_entregado = true` exige todas las líneas completas) y el formulario sigue transformando las líneas a `completo: true` cuando se marca «Pedido entregado». Un pedido entregado no se reabre ni se edita; sus productos quedan bloqueados. Sus **pagos sí pueden administrarse** (crear, editar y eliminar) mediante `update_pedido_pagos`, que solo opera sobre `public.pagos` y no modifica datos del pedido ni líneas.
- La fecha se guarda como `DATE` sin hora. El frontend calcula la fecha calendario de `America/Santiago` con `Intl.DateTimeFormat` y compara por días con `date-fns`; la RPC recibe esa fecha de referencia para clasificar y buscar.
- El teléfono se captura con `libphonenumber-js` (Chile por defecto, internacionales con `+`), se valida realmente y se guarda en E.164 (`+56912345678`). PostgreSQL comprueba la estructura E.164.
- El listado usa `list_pedidos` con búsqueda, categoría, orden (`fecha_entrega ASC`, `numero_pedido DESC`), paginación de 25 (máximo 50) y `SUM(precio × cantidad)` agregado en la misma consulta, sin N+1. La búsqueda acepta nombre de cliente y empresa parciales, y número con o sin prefijo `PED-`.
- La RPC `pedidos_resumen` existe y está cubierta por pruebas, pero la interfaz actual no muestra contadores ni la invoca (PED-10 en `mejoras.md`).
- Desactivar/reactivar y eliminar usan las RPC `set_pedido_activo` y `delete_pedido`. La eliminación usa `ON DELETE CASCADE` para las líneas y no reutiliza el número. Un pedido con pagos registrados **no puede eliminarse**: `pagos.pedido_id` tiene `ON DELETE RESTRICT` y la RPC devuelve `23503`. En `/pedido/:id` la acción «Eliminar pedido» está deshabilitada mientras existan pagos; en el listado `/pedidos` no se deshabilita y el error se muestra como notificación (PED-14 en `mejoras.md`).
- Las tablas revocan INSERT/UPDATE/DELETE directos a `authenticated`: las escrituras pasan por las RPC. Las RPC transaccionales son `SECURITY DEFINER` con `search_path = ''`, rol explícito con `current_app_role()` y EXECUTE solo para `authenticated`; `anon` no tiene acceso.
- Migraciones incrementales de Pedidos: `20261213000600` (nombre del cliente en MAYÚSCULAS y medidas vacías), `20261213000700` (`pedido_items.cantidad`), `20261215000000` (entrega global independiente `set_pedido_entregado`), `20261215000100` (`update_pedido_pagos`) y `20261216000000` (categoría «Todos» en `list_pedidos`). Todas están integradas en el esquema consolidado: `supabase/schema/07_pedidos.sql`, `08_pedido_items.sql`, `10_pagos.sql` y `12_rpc_pedidos_pagos.sql`.
- Notas del taller: migración `20261215000200_create_notas_pedido.sql` (tabla `public.notas` y RPC `create_nota_pedido`, `update_nota_pedido`, `delete_nota_pedido`), consolidada en `supabase/schema/11_notas.sql`.
- Aplicación manual en una base existente: ejecutar la migración pendiente o el archivo consolidado correspondiente con autorización; no reiniciar secuencias, no borrar políticas RLS ni volver a ejecutar migraciones ya aplicadas. La organización completa está en §18.
- Pruebas: 185 aserciones en `supabase/tests/database/10_pedidos.test.sql` y 72 comprobaciones HTTP locales, incluida la creación concurrente de ocho pedidos, el rollback sin reutilización, medidas vacías, normalización del nombre, líneas repetidas con cantidades independientes y el escenario `PED-100010` eliminado → `PED-100011` en una base recién inicializada. El 2026-12-15 la suite pgTAP ejecutó **723/723 aserciones correctas en 12 archivos** (los 11 anteriores más `12_pedido_entregado_independiente.test.sql`, 17 aserciones); `13_pedido_entregado_pagos.test.sql` (35 planificadas) **falla en el montaje** (ver §16).

### Vista de detalle del pedido (`/pedido/:id`)

- **Acceso:** ruta protegida con `RequireRole` para Admin y Manager (`BUSINESS_ROLES`). Se accede desde la acción «Ver pedido» de cada fila de `/pedidos`; los QR impresos apuntan a esta misma ruta (`/pedido/{uuid}`), por lo que requieren sesión iniciada con rol Admin o Manager.
- **Validación de identificador:** antes de consultar la base de datos, `PedidoDetallePage` comprueba que el parámetro sea un UUID. Si no lo es, muestra «Pedido no encontrado» sin hacer solicitudes; si el pedido no existe (`P0002`), muestra el mismo estado con enlace a `/pedidos`. La carga y los errores tienen skeleton y reintento propios.
- **Carga de datos:** `fetchPedidoDetalle` ejecuta en paralelo dos consultas (cabecera de `pedidos` y líneas de `pedido_items` ordenadas por `created_at` e `id`) y las muestra cuando ambas resuelven; `fetchPagosPedido` carga los pagos en una tercera consulta. La página reutiliza además las consultas cacheadas de empresas (nombre), tipos de prenda (medidas) y cuentas bancarias (nombre de cuenta). Todas usan claves por usuario en TanStack Query.
- **Cabecera:** enlace «Volver a pedidos», número `PED-…`, pill Entregado/Pendiente, pill Inactivo si corresponde, nombre del cliente y menú de tres puntos con **Imprimir pedido**, **Editar pedido**, **Desactivar/Reactivar pedido** y **Eliminar pedido** (solo Admin). «Marcar entregado» abre `PedidoEntregadoModal`; advierte que los productos pendientes seguirán pendientes y llama a `set_pedido_entregado` (idempotente). Queda deshabilitado si el pedido no tiene líneas. El módulo de pagos debe haber terminado de cargar antes de habilitar entrega o eliminación.
- **Edición:** «Editar pedido» abre `PedidoFormModal` con los datos reales. Si el pedido está entregado, el formulario se abre en modo solo lectura (banner y único botón Cerrar): no muestra el panel Pagos ni permite guardar. El texto del banner indica que solo puede desactivarse o reactivarse «desde el listado», aunque la vista de detalle también ofrece esas acciones (UX-09 en `mejoras.md`).
- **Productos:** aviso de entrega comprometida con tiempo restante, buscador local (producto, talla, empresa, tipo de prenda y medidas) y filtro Todos/Pendientes/Completos. Cada fila muestra producto, talla, empresa, estado Completo/Pendiente, cantidad y subtotal. Las medidas se despliegan si tienen algún valor. El menú de cada fila permite marcar como completado o pendiente (solo si el pedido no está entregado) y persiste mediante `update_pedido_with_items` con todas las líneas y los pagos actuales como `update` (PED-13 en `mejoras.md`).
- **Pagos:** tarjeta con Total del pedido, Total abonado, Saldo pendiente y pill derivada Pendiente/Abonado/Pagado, más historial con cuenta, fecha, monto y menú Editar/Eliminar. El botón «Nuevo pago» se deshabilita si el saldo es 0 o hay una operación en curso. Cada alta, edición o eliminación se aplica **al momento** con `update_pedido_pagos` (no espera a guardar el pedido) y funciona aunque el pedido esté entregado; la eliminación es física y pide confirmación con `PagoDeleteModal`.
- **Notas del taller:** tarjeta con las notas persistidas del pedido. Cada nota se guarda en `public.notas` (título 1–100 y texto 1–1000, máximo 10 por pedido) mediante `create_nota_pedido`, `update_nota_pedido` y `delete_nota_pedido`, y se gestiona con `NotaFormModal` y `NotaDeleteModal`. La lectura directa está permitida a Admin/Manager por RLS; `ON DELETE CASCADE` elimina las notas al eliminar el pedido.
- **Cliente y entrega:** nombre, teléfono formateado, enlace de WhatsApp (`wa.me` con el número E.164 y un mensaje predefinido, `target="_blank"` y `rel="noopener noreferrer"`), fecha de entrega, estado, plazo de entrega, empresa (resuelta por consulta cacheada), fecha de creación y última actualización en hora de Santiago.
- **Eliminación del pedido:** solo Admin, confirmación con `PedidoDeleteModal`. En esta vista está deshabilitada si existen pagos; al completarse navega a `/pedidos`. El número no se reutiliza.
- **Impresión:** reutiliza `PedidoImpresionModal`; el ticket se construye con el total calculado desde las líneas del detalle y con esas mismas líneas, e incluye el QR hacia `/pedido/{uuid}`.

### Cuentas Bancarias en detalle

- Ruta `/cuentas-bancarias`, protegida para Admin y Manager. Entrada propia en el App Shell debajo de Dashboard, con icono `CreditCard`.
- Tabla principal con **Nombre**, **Banco** y **Tipo de cuenta** (más la columna de acciones para Admin/Manager). EFECTIVO se muestra con Banco y Tipo de cuenta vacíos. No se muestran número de cuenta, RUT, titular, correo, UUID ni fechas.
- `public.cuentas_bancarias`: `id` UUID, `nombre` único y canónico (MAYÚSCULAS, sin espacios externos, 1–120), `banco` y `tipo_cuenta` validados contra listas estáticas de Chile, `numero_cuenta` y `rut_titular` como texto, `nombre_titular`, `correo` opcional en minúsculas, `activo`, `es_efectivo`, `"order"` y marcas de tiempo.
- Listas centralizadas en `src/features/cuentas-bancarias/cuentas-bancarias-options.ts` y replicadas en las funciones `cuenta_bancaria_banco_valido` y `cuenta_bancaria_tipo_valido`: 19 bancos (incluido «Otro») y 5 tipos (Cuenta Corriente, Cuenta Vista, Cuenta de Ahorro, Cuenta RUT y Otro).
- **EFECTIVO** es una fila predeterminada con `es_efectivo = true`, `nombre = 'EFECTIVO'`, `activo = true` y todos los datos bancarios en `NULL`. Un índice único parcial garantiza una sola fila EFECTIVO; triggers y restricciones impiden editarla, desactivarla, convertirla o eliminarla. Solo puede reordenarse.
- El orden reutiliza el patrón de Tallas/Empresas: `"order"` con asignación `MAX("order") + 1` bajo bloqueo, `UNIQUE` diferido y RPC `reorder_cuenta_bancaria(uuid, text)` con `up`, `down`, `first` y `last`.
- El formulario permite crear y editar nombre, banco, tipo de cuenta, número de cuenta, RUT del titular, nombre del titular, correo y estado activo. Las cuentas nuevas siempre comienzan activas y no puede marcarse `es_efectivo` desde el formulario.
- Una cuenta asociada a pagos registrados no puede eliminarse: la interfaz deshabilita la acción usando `cuentas_bancarias_con_pagos()` y PostgreSQL aplica `ON DELETE RESTRICT`. Si no existe ninguna fila real en `public.pagos`, la cuenta puede eliminarse.

### Pagos de pedidos en detalle

- `public.pagos`: `id` UUID, `pedido_id` y `cuenta_bancaria_id` con `ON DELETE RESTRICT`, `monto numeric(12,0) > 0`, `fecha_pago date` (predeterminada al día actual de `America/Santiago`), `created_by`, `updated_by` y marcas de tiempo. No existen columnas ni estado de anulación.
- Un pedido puede tener múltiples pagos con cuentas, montos y fechas independientes; no existe restricción única sobre `pedido_id` ni fusión de pagos.
- En los modales Nuevo Pedido y Editar Pedido se añadió el botón **Pagos** a la izquierda del pie. Abre un panel flotante contextual hacia arriba, anclado al botón, con la misma superficie y tipografía del menú contextual existente (`.menu` + `.pagos-panel`).
- Cada fila del panel muestra nombre de cuenta truncado con elipsis, fecha secundaria, monto en CLP y un botón de tres puntos que reutiliza `RowActionsMenu` con las acciones **Editar pago** y **Eliminar pago** (tratamiento destructivo rojo idéntico a «Eliminar producto»). Al pie está **+ Nuevo pago**; si no hay pagos se muestra un estado vacío pequeño.
- El modal Nuevo Pago / Editar Pago solicita cuenta bancaria (solo activas en orden persistido, incluida EFECTIVO; en edición se conserva la cuenta histórica aunque esté inactiva), monto entero en CLP y fecha del pago (por defecto hoy en Santiago). El máximo permitido es el saldo pendiente y, al editar, el saldo pendiente más el monto del propio pago.
- Los cambios de pagos viven primero en el estado local del formulario principal y se persisten de forma atómica al pulsar **Guardar pedido**; **Cancelar** descarta los cambios sin modificar la base de datos. Eliminar un pago persistido lo quita del estado local e impide editarlo; su UUID queda en la lista de eliminaciones pendientes (`pagosEliminarIds`). El pago continúa existiendo en PostgreSQL hasta que **Guardar pedido** ejecuta la RPC con `p_pagos_eliminar_ids`.
- Eliminar un pago que aún es un borrador local solo lo quita del estado; no genera UUID persistido ni operación DELETE.
- Debajo del total oficial del pedido se muestra el resumen **TOTAL ABONADO** y **TOTAL PENDIENTE DEL PEDIDO** cuando hay pagos registrados, en jerarquía secundaria, y se actualiza inmediatamente con los cambios locales, excluyendo los pagos marcados para eliminación. Si el total del pedido queda por debajo de lo abonado no se permite guardar y se muestra un mensaje claro; PostgreSQL aplica la misma regla.
- **Pago completo**, **abonos parciales** y **varios pagos** están permitidos. Se rechazan montos cero, negativos, decimales o superiores al saldo pendiente, cuentas inexistentes o inactivas para pagos nuevos, fechas inválidas, pagos de otro pedido y usuarios sin permisos.
- La RPC `create_pedido_with_items` recibe `p_pagos` (solo `insert`). `update_pedido_with_items` recibe `p_pagos` (`insert`, `update`) y el noveno parámetro `p_pagos_eliminar_ids uuid[]` con los UUID que deben eliminarse físicamente; los pagos omitidos permanecen intactos. Ambas ejecutan pedido, líneas y pagos en una sola transacción con la fila del pedido bloqueada (`FOR UPDATE`) al editar. Las firmas antiguas sin pagos y la firma de 8 argumentos sin eliminación física fueron retiradas.
- En la vista `/pedido/:id`, la tarjeta Pagos administra altas, ediciones y eliminaciones mediante `update_pedido_pagos(p_pedido_id uuid, p_pagos jsonb, p_pagos_eliminar_ids uuid[])`, que bloquea la fila del pedido, recalcula el total oficial y el abonado y aplica solo las operaciones de pago indicadas. Esta RPC no modifica `pedidos` ni `pedido_items`, por lo que sigue disponible aunque el pedido esté entregado; reutiliza `PagoFormModal`, `PagoDeleteModal` y el mismo `pagos_payload`. El modal de edición de `/pedidos` mantiene el modo solo lectura para pedidos entregados.
- Migración incremental `supabase/migrations/20261215000100_pedido_entregado_pagos.sql`: crea `update_pedido_pagos` (`SECURITY DEFINER`, `search_path = ''`, Admin/Manager, EXECUTE solo `authenticated`); no cambia RLS, privilegios de tabla ni `update_pedido_with_items`. La misma RPC está integrada en `supabase/schema/10_pagos.sql`. Prueba pgTAP: `supabase/tests/database/13_pedido_entregado_pagos.test.sql` (35 aserciones), que **falla en el montaje** por `cuentas_bancarias_normal_datos_check` al insertar `CUENTA TEST` con los datos bancarios en `NULL` (TEST-07 en `mejoras.md`).
- `authenticated` solo conserva `SELECT` sobre `public.pagos`; las escrituras y el `DELETE` físico pasan exclusivamente por las RPC de Pedidos. `guard_pagos_update` impide cambiar el pedido o el identificador de un pago. Un constraint trigger diferido garantiza que `SUM(pagos.monto)` no supere el total oficial del pedido.
- La fecha seleccionada se guarda como `DATE` sin transformación de zona horaria y se muestra en formato español (`d MMM yyyy`).
- Migración del esquema definitivo: `supabase/migrations/20261214000100_eliminar_anulacion_pagos.sql`. Retira las columnas, restricciones, índices, triggers y funciones de anulación y recrea las RPC sin estado de anulación. El estado final está consolidado en `supabase/schema/09_cuentas_bancarias.sql` y `supabase/schema/10_pagos.sql`.

### Dashboard financiero (`/dashboard`)

- **Acceso y alcance:** ruta protegida para Admin y Manager (`BUSINESS_ROLES`); la antigua `/cuentas` redirige a `/dashboard`. Reemplaza el antiguo `ModulePlaceholder`.
- **Selector mensual:** en el encabezado de página; usa el mes actual de Santiago (`getSantiagoToday`/`getSantiagoMesActual`), permite los últimos 12 meses o desde el mes con actividad más antiguo (pedidos, pagos de pedidos activos o gastos) y no ofrece meses futuros. Todo el contenido (tarjetas, gráfico, panel financiero, historial y gastos) se recalcula con el mes seleccionado.
- **Cuatro tarjetas:** **Pagos recibidos** (`SUM(pagos.monto)` por `fecha_pago` del mes), **Pedidos creados** (conteo de pedidos activos por `created_at`), **Valor de pedidos** (`SUM(precio × cantidad)` oficial de los pedidos activos creados en el mes) y **Variación del valor de pagos recibidos** (pagos del mes frente al mes calendario anterior, ambos por `fecha_pago`; «Sin base de comparación» si el mes anterior es `$0`). Conserva colores semánticos de éxito/error y `formatCLP`. Pagos recibidos, variación, pedidos creados y valor de pedidos excluyen los pedidos inactivos (`pedidos.activo = false`); los entregados con `activo = true` se siguen contabilizando.
- **Actividad mensual:** gráfico CSS de cinco meses consecutivos cuyo último mes es el seleccionado. Cada columna apila gastos en la base (rojo sutil, `--danger-line`) y pagos recibidos encima (tono oscuro); la altura representa la suma de ambos y sobre cada columna se muestra en pequeño el resultado `Pagos recibidos − Gastos` (verde positivo, rojo con signo negativo y neutro en cero). El tooltip reutiliza `.menu`/`--shadow-menu` y muestra mes/año, pedidos, pagos recibidos, total de gastos y la diferencia `Pagos recibidos − Gastos` con tratamiento semántico; se abre con mouse, foco o toque y se cierra con Escape, clic exterior, scroll o resize, sin recortes del viewport. Los pagos de pedidos inactivos quedan excluidos de los cinco meses; el conteo de pedidos del gráfico y los gastos se mantienen sin cambios.
- **Cuentas por cobrar:** el número principal suma solo los saldos pendientes positivos de los pedidos activos creados en el mes seleccionado. El saldo individual es `total oficial − todos sus pagos` (sin importar la fecha de los pagos). El texto secundario informa por separado `$X pendiente corresponde a pedidos de meses anteriores.`. Los pedidos inactivos quedan excluidos por completo (mes seleccionado y meses anteriores), con pagos completos, parciales o sin pagos; no existe anulación y no hay sobrepagos.
- **Pagos por cuenta:** pagos del mes de pedidos activos agrupados por `cuenta_bancaria_id` según `fecha_pago`, con el nombre de la cuenta real (incluida EFECTIVO), orden descendente por monto y `Cuenta no disponible` como respaldo si faltara la referencia.
- **Últimos pedidos:** solo pedidos activos creados en el mes seleccionado, del más reciente al más antiguo, con las columnas **Cliente | Pedido | Total | Saldo pendiente** y `RowActionsMenu` → `/pedido/:id`. El cliente sale de `public.pedidos.nombre_cliente` en la misma consulta de la RPC. Filtro **Con saldo pendiente** (predeterminado), **Sin saldo pendiente** y **Todos** aplicado en PostgreSQL antes de paginar. Paginación por cursor (`created_at`, `id`) de cinco registros con **Cargar más pedidos** / **Mostrar menos**; cambiar mes o filtro reinicia la paginación. Incluye skeletons, estados vacíos, errores y pie de paginación.
- **Gastos del mes:** tabla debajo de Últimos pedidos con columnas Motivo (una línea con elipsis y texto completo en `title`), Total, Fecha y `RowActionsMenu` (Editar gasto / Eliminar gasto). Filtra por `gastos.fecha_cargo` del mes seleccionado, pagina cinco registros por cursor y permite crear, editar y eliminar gastos mediante modales basados en el patrón de Nuevo pago. La cuenta bancaria es opcional; el monto es entero CLP positivo y el motivo obligatorio (1–200 caracteres).
- **Consultas y caché:** `dashboard_resumen` devuelve en una llamada los indicadores, los cinco meses de actividad (pedidos, pagos y gastos), las cuentas por cobrar separadas y los pagos por cuenta, excluyendo los pagos, las deudas, los pedidos creados y el valor de pedidos de pedidos inactivos; `dashboard_ultimos_pedidos` filtra `pedidos.activo = true` y devuelve `nombre_cliente`; `dashboard_gastos_mes` aplica filtros y paginación keyset en PostgreSQL. Las tres RPC son `SECURITY INVOKER` con RLS vigente para Admin/Manager. Las consultas usan `staleTime: 5 * 60 * 1000` y claves TanStack por usuario, mes y filtro; las mutaciones de pedidos/pagos invalidan el resumen y el historial, las de gastos invalidan el resumen y la tabla de gastos, y las de cuentas bancarias invalidan los nombres mostrados en el resumen. Sin `refetchInterval`.
- **Responsive:** cuatro tarjetas en escritorio, dos en tablet/móvil desde 360 px y una por debajo de 360 px; gráfico y panel en dos columnas en escritorio y apilados en ≤1023 px; las filas de Últimos pedidos se apilan en ≤700 px (la columna Cliente necesita ese margen para no truncar ni desplazar al resto) y las de Gastos del mes en ≤560 px; el pie de paginación se centra. Los motivos largos no rompen la fila ni desplazan columnas.
- **Archivos:** `src/features/dashboard/` (`DashboardPage`, `DashboardResumenCards`, `DashboardActividadChart`, `DashboardPanelFinanciero`, `DashboardUltimosPedidos`, `DashboardGastosMes`, `dashboard-api`, `dashboard-utils`, `use-dashboard`), `src/features/gastos/` (`gastos-api`, `gasto-schema`, `use-gastos`, `GastoFormModal`, `GastoDeleteModal`) y `src/styles/dashboard.css`.
- **Datos demo manuales:** `supabase/snippets/dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql` permiten cargar y eliminar 50 pedidos de prueba para validar el Dashboard (ver §18); no se ejecutaron contra Supabase.

### Impresión térmica de pedidos (MPT-II)

La opción **Imprimir pedido** del menú de tres puntos de `/pedidos` abre un modal que genera el ticket con los datos del pedido, muestra una vista previa del papel y lo envía a la impresora Bluetooth **MPT-II** directamente desde el navegador. La impresión no crea registros, no modifica el pedido y no necesita backend ni aplicación intermediaria.

- **Acceso y permisos:** la conexión solo se abre al pulsar «Conectar impresora»; el navegador muestra su selector nativo de puerto o dispositivo. El modal no guarda direcciones MAC ni identificadores propios, y reutiliza únicamente los permisos que administra el navegador.
- **Formato físico:** papel de 58 mm, 384 puntos de ancho y 32 columnas con FontType 12x24. Todo el texto se ajusta a 32 columnas antes de enviarse; no se delega el corte a la impresora.
- **Contenido:** encabezado gráfico, teléfono de contacto, QR individual del pedido, número `PED-…`, cliente, teléfono, fecha de entrega, empresa o colegio, detalle de productos, total oficial y pie del comprobante.
- **Encabezado gráfico:** canvas de 384 × 84 con el icono Dress, «PRISMAR» en negrita de 34 px y «CONFECCIONES» en negrita de 18 px. El mismo canvas produce la imagen de la vista previa y el raster monocromo ESC/POS, sin dos versiones del logotipo.
- **Vista previa:** representa el papel térmico (fondo blanco, texto negro, ancho de 58 mm y 32 columnas), sin tarjetas ni decoración interna. Recorre el mismo modelo que la serialización ESC/POS, por lo que muestra exactamente lo que se envía.
- **Productos:** cada fila de `pedido_items` se imprime como una línea independiente (`2x FALDA MEZCLILLA (TALLA M)`) con su importe en una línea aparte alineada a la derecha. Los nombres extensos se parten respetando palabras y sin perder caracteres. Los pedidos históricos sin `cantidad` se muestran como 1 unidad sin migrar datos.
- **Exclusiones deliberadas:** no se imprimen medidas internas, abonos, anticipos ni saldos. El total es el que ya devuelve el listado (calculado por la base de datos), sin una segunda lógica de totales.
- **Codificación:** CP850 mediante `ESC t 2` y un mapa explícito de vocales acentuadas, `ñ`, `ü`, `¿` y `¡`; los caracteres no representables se sustituyen por `?` de forma determinista. No se usa UTF-8 con `TextEncoder`.
- **QR:** modelo 2, nivel de corrección M, módulo 6 y la URL del pedido `https://prismar-suite.jorqware.workers.dev/pedido/{id}`, construida por `crearUrlQrPedido` en `ticket-model.ts` con el UUID real (`public.pedidos.id`, nunca el número `PED-…`) y el dominio una sola vez. El dominio está fijado en la constante `TICKET_QR_BASE_URL` (no es variable de entorno) y la ruta `/pedido/:id` está protegida por sesión y rol Admin/Manager: el QR sirve al personal, no es un enlace público anónimo (PED-15 en `mejoras.md`). Se imprime con los comandos nativos ESC/POS sin cambiar protocolo, tamaño ni distribución; la vista previa dibuja la misma matriz con `qrcode-generator`. Si el identificador no es un UUID válido no se emite QR y el ticket muestra el aviso «QR NO DISPONIBLE: PEDIDO SIN IDENTIFICADOR VÁLIDO». El QR no contiene nombre, teléfono, productos ni importes y no se consulta ningún servicio externo.
- **Ciclo de impresión:** la conexión se libera después de cada envío, también ante errores, cancelación o cierre del modal. El botón de impresión solo se habilita con una conexión válida y se bloquean las acciones simultáneas. La API confirma el envío de los bytes, no la salida física del papel; el modal lo indica así.
- **Un solo host:** la MPT-II admite un host activo a la vez. Hay que desconectar el computador antes de imprimir desde Android y viceversa.

#### Pruebas remotas de impresión (2026-12-14)

| Dispositivo | Sistema operativo | Navegador | Resultado |
|---|---|---|---|
| Laptop principal | Windows | Google Chrome | Funcionando |
| Laptop antigua | Windows 10 | Google Chrome actualizado | Funcionando |
| Tablet | Android | Google Chrome | Funcionando |
| Teléfono móvil | Android | Google Chrome | Funcionando |

- En la laptop antigua el selector de puertos serie no mostraba dispositivos disponibles al inicio; después de actualizar Google Chrome, la detección y conexión con la impresora funcionaron inmediatamente.
- Las pruebas satisfactorias de compatibilidad remota se realizaron exclusivamente con Google Chrome. Firefox, Edge y otros navegadores **no fueron probados**; no se afirma compatibilidad universal con todos los dispositivos Windows o Android.
- **Entorno Apple probado:** con Google Chrome, Safari y Brave el navegador indicó incompatibilidad con la funcionalidad utilizada. Es una limitación observada en el entorno Apple disponible (dispositivo y versión no especificados en el informe de pruebas); no se generaliza a todos los dispositivos o versiones Apple sin pruebas adicionales.
- La implementación depende de las APIs web necesarias para acceder a la comunicación serie Bluetooth: Web Serial API con Bluetooth Classic RFCOMM/SPP en Windows y Web Bluetooth API con BLE/GATT en Android, según la implementación existente. La compatibilidad depende del soporte que ofrece cada plataforma y navegador.

#### Decisión técnica: Windows usa Web Serial (Bluetooth Classic SPP)

En Windows se eligió **Web Serial API**; las pruebas físicas registradas se realizaron con **Google Chrome** y permitieron seleccionar el puerto Bluetooth SPP mediante `allowedBluetoothServiceClassIds = 00001101-0000-1000-8000-00805f9b34fb`, abrirlo a 9600 baudios y enviar los comandos ESC/POS en bloques de 256 bytes con pausas de 30 ms, liberando el writer y cerrando el puerto al terminar. No se usa Web Bluetooth en Windows porque las pruebas evidenciaron incompatibilidades con el comportamiento GATT del sistema para esta impresora. La decisión responde a la compatibilidad comprobada en el entorno real, no a una superioridad universal de SPP sobre BLE.

#### Decisión técnica: Android usa Web Bluetooth (BLE/GATT)

En Android con Chrome se eligió **Web Bluetooth API**. El dispositivo se busca con `filters: [{ namePrefix: 'MPT' }]` y el servicio `000018f0-0000-1000-8000-00805f9b34fb`; las características se descubren con `getCharacteristics()` y se usa `writeValueWithoutResponse()` cuando la característica admite `writeWithoutResponse`, o `writeValueWithResponse()` en su defecto. No se fija una UUID de característica porque el informe de pruebas no identificó una y el código validado descubre la capacidad de escritura. Los envíos usan bloques de 20 bytes con pausas de 25 ms y la conexión GATT se desconecta al finalizar. Web Serial no es el mecanismo adecuado para este entorno, y BLE no se considera universalmente superior a SPP: la elección depende de la plataforma y de las pruebas realizadas.

| Plataforma | API del navegador | Transporte Bluetooth | Identificación | Motivo de elección |
|---|---|---|---|---|
| Windows (Google Chrome) | Web Serial API | Bluetooth Classic SPP | UUID SPP `00001101-0000-1000-8000-00805f9b34fb` | Impresión física validada en Windows; Web Bluetooth presentó incompatibilidades GATT en las pruebas. |
| Android (Google Chrome) | Web Bluetooth API | Bluetooth LE / GATT | Nombre `MPT` + servicio BLE | Impresión física validada mediante BLE en Android; Web Serial no es adecuado para este entorno. |

**Requisitos y límites:** ambas APIs exigen contexto seguro HTTPS (el despliegue de Cloudflare Workers lo proporciona), un gesto explícito del usuario y un navegador compatible. La implementación se validó con Google Chrome en Windows y en Android (dos laptops, una tablet y un teléfono); en el entorno Apple probado (Chrome, Safari y Brave) el navegador indicó incompatibilidad. Microsoft Edge, Firefox, otros navegadores y otros dispositivos no fueron probados; no se afirma compatibilidad universal. La detección combina `navigator.userAgentData?.mobile` con una alternativa sobre `navigator.userAgent` y comprueba la API disponible; si falta, el modal muestra «No compatible» y no intenta conexiones alternativas. La función no requiere cambios en Supabase, Edge Functions, `_headers` ni Cloudflare Workers.

**Dependencia añadida:** `qrcode-generator` (MIT, sin dependencias transitivas) se usa solo para dibujar el QR del pedido en la vista previa; la impresora lo genera con comandos ESC/POS nativos. Se eligió por su tamaño reducido porque el proyecto no tenía ninguna utilidad de QR, y no se incorporó ninguna librería de impresión ESC/POS.

## 4. Roles y permisos reales

| Rol | Etiqueta | Alcance |
|---|---|---|
| `admin` | Administrador | Todo el sistema y administración de cuentas |
| `manager` | Manager | Catálogos (Tallas, Empresas, Tipos de prenda) y módulos de negocio (Productos, Pedidos, Dashboard, Cuentas Bancarias y Pagos); sin usuarios |
| `user` | Usuario | Lectura de los tres catálogos; sin módulos de negocio ni usuarios |

La fuente de verdad es `public.users.role`. No se usa `user_metadata`. La lista de roles admitidos está replicada en `src/features/auth/roles.ts`, en el `CHECK users_role_check` y en la validación de la Edge Function.

Matriz de capacidades:

| Capacidad | Admin | Manager | User |
|---|---|---|---|
| Leer su propio perfil | Sí | Sí | Sí |
| Leer todos los perfiles (`public.users`) | Sí (RLS) | No | No |
| Catálogos: SELECT | Sí | Sí | Sí |
| Catálogos: INSERT / UPDATE / DELETE | Sí | Sí | No |
| Reordenar catálogos (RPC) | Sí | Sí | No |
| Listar, crear, editar y eliminar usuarios | Sí | No | No |
| Cambiar roles y contraseñas de otros usuarios | Sí | No | No |
| Productos: SELECT / INSERT / UPDATE | Sí | Sí | No |
| Productos: DELETE (producto y variantes) | Sí | No | No |
| Desactivar y reactivar productos | Sí | Sí | No |
| Pedidos: SELECT / crear / editar / desactivar / reactivar | Sí | Sí | No |
| Pedidos: DELETE (pedido y productos en cascada, solo sin pagos) | Sí | No | No |
| Cuentas Bancarias: SELECT / crear / editar / reordenar / eliminar | Sí | Sí | No |
| Pagos: SELECT / registrar / editar / eliminar (vía RPC de Pedidos) | Sí | Sí | No |
| Dashboard: consultar indicadores mensuales | Sí | Sí | No |

**Importante:** ocultar botones o rutas es solo presentación. La autorización efectiva la aplican RLS en PostgreSQL y la Edge Function `admin-users`, que valida el JWT y vuelve a leer el rol desde `public.users`.

## 5. Tecnologías y dependencias verificadas

Versiones instaladas comprobadas con `npm ls --depth=0`:

### Ejecución

| Paquete | Versión instalada | Uso actual |
|---|---|---|
| `react` / `react-dom` | 19.3.1 | SPA, contexto de autenticación y componentes |
| `react-router` | 8.5.4 | Rutas explícitas y guardias de sesión/rol |
| `@supabase/supabase-js` | 2.120.0 | Auth, PostgREST e invocación de Edge Functions |
| `@tanstack/react-query` | 5.108.7 | Caché de perfil, catálogos y usuarios |
| `react-hook-form` | 7.93.0 | Formularios |
| `zod` | 4.6.7 | Validación en cliente y en la Edge Function |
| `sonner` | 2.0.8 | Notificaciones |
| `lucide-react` | 1.90.0 | Iconografía (`Eye`, `EyeOff`, etc.) |
| `date-fns` | 4.4.0 | Fechas del módulo Pedidos: días calendario, formato español y fecha de Santiago |
| `libphonenumber-js` | 1.13.18 | Captura, formato y validación de teléfonos; almacenamiento E.164 |
| `qrcode-generator` | 1.5.2 | Matriz del QR del pedido en la vista previa del ticket; la impresora usa los comandos QR nativos ESC/POS |

### Desarrollo

| Paquete | Versión instalada |
|---|---|
| `vite` | 8.4.2 |
| `@vitejs/plugin-react` | 6.3.1 |
| `typescript` | 6.0.3 |
| `eslint` | 10.17.0 |
| `typescript-eslint` | 8.75.0 |
| `eslint-plugin-react-hooks` | 7.1.1 |
| `eslint-plugin-react-refresh` | 0.5.8 |
| `supabase` (CLI) | 3.6.0 |
| `wrangler` | 4.173.1 (despliegue de assets en Cloudflare Workers) |
| `@types/node` | 26.6.12 |
| `@types/react` | 19.3.3 |
| `@types/react-dom` | 19.3.0 |
| `@vitejs/devtools*` | 0.8.3 |
| `@eslint/js` | 10.0.1 |
| `globals` | 17.15.0 |

No hay framework de pruebas de frontend (Vitest, Jest, Testing Library o Playwright) y no está instalado `@hookform/resolvers`. El CI/CD está implementado en `.github/workflows/deploy-cloudflare.yml` (ver sección 19); no ejecuta pruebas ni auditoría de dependencias, y el paso de TypeScript del workflow no tiene efecto porque `package.json` no define un script `typecheck`.

Los antiguos `src/assets/hero.png`, `src/assets/react.svg` y `src/assets/vite.svg` se eliminaron en el commit `0744059` (2026-12-15). `public/icons.svg` no se referencia en el código ni en `index.html`; se copia a `dist/` en cada build sin uso.

## 6. Arquitectura general

La SPA habla directamente con Supabase para las lecturas y escrituras sujetas a RLS. Las operaciones privilegiadas de administración de cuentas pasan por la Edge Function `admin-users`, que valida el JWT y el rol antes de usar la clave secreta de servidor.

```mermaid
flowchart LR
    U[Usuario] --> CF[Cloudflare Workers<br/>assets estáticos de dist/]
    CF --> SPA[Prismar Suite<br/>React 19 + Vite 8]
    SPA -->|Auth| AUTH[Supabase Auth]
    SPA -->|PostgREST + JWT| REST[PostgREST]
    SPA -->|functions.invoke| FN[Edge Function<br/>admin-users]
    FN -->|getUser JWT| AUTH
    FN -->|clave secreta solo en servidor| REST
    REST --> RLS[RLS + privilegios SQL]
    RLS --> PG[(PostgreSQL)]

    DEV[GitHub · push a main] --> GA[GitHub Actions<br/>lint · build · deploy]
    GA -->|wrangler deploy| CF
    GA -->|VITE_SUPABASE_* en tiempo de build| SPA
```

Puntos clave:

- El cliente Supabase se crea una vez en `src/lib/supabase.ts` con la clave publicable.
- La clave `service_role`/`sb_secret_*` no existe en el frontend, en variables `VITE_*` ni en archivos versionados. Solo está disponible en el entorno de la Edge Function.
- El rol se obtiene de `public.users`; nunca de `user_metadata`.
- Los catálogos se leen y escriben directamente con RLS. La administración de cuentas pasa siempre por la Edge Function.
- El hosting solo entrega archivos estáticos: no hay lógica de servidor propia en el Worker ni validaciones adicionales allí. **La seguridad de los datos depende de Supabase** (Auth, RLS, privilegios y la Edge Function), no de Cloudflare.
- `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` se incorporan al bundle durante `npm run build`; cualquier cambio en esas variables requiere volver a desplegar.
- El repositorio versiona migraciones, pero **el estado remoto no se puede reconstruir ni verificar solo con los archivos locales**.

## 7. Estructura de carpetas relevante

```text
src/
├── components/            AppShell, Modal, RowActionsMenu, PasswordInput,
│                          DressIcon, SiteFooter, ScrollToTop y navegación
│                          (ModulePlaceholder.tsx permanece sin uso)
├── features/
│   ├── auth/              AuthProvider, LoginPage, RouteGuards, profile-api,
│   │                      roles, use-profile y contexto
│   ├── cuentas-bancarias/ página, tabla, modales, API, hooks, esquema Zod y
│   │                      opciones estáticas de bancos y tipos de cuenta
│   ├── dashboard/         página, tarjetas, gráfico mensual, panel financiero,
│   │                      últimos pedidos, API, hooks y utilidades de mes
│   ├── empresas/          página, tabla, modales, API, hooks y esquema Zod
│   ├── pedidos/           página, tabla, fila, formulario, editor de productos,
│   │                      selector de catálogo, PagosPanel, PagoFormModal,
│   │                      PagoDeleteModal, vista PedidoDetalle* (/pedido/:id),
│   │                      notas-api, NotaFormModal, NotaDeleteModal,
│   │                      pedido-detalle-utils, modales, API, hooks, esquemas
│   │                      Zod, utilidades de fecha/teléfono e impresión MPT-II
│   ├── productos/         página agrupada, fila expandible, modales, selectores,
│   │                      API, hooks y esquema Zod
│   ├── tallas/            página, tabla, modales, API, hooks y esquema Zod
│   ├── tipos-prenda/      página, tabla, modales, API, hooks y esquema Zod
│   └── users/             página, tabla, modales, API, hooks y esquema Zod
├── lib/                   supabase, query-client, currency, adaptador Zod–RHF y texto
├── styles/                base, shell, auth, overlays, content-gutters, módulos,
│                          pedidos.css, pedido-detalle.css, pedidos-pagos.css,
│                          cuentas-bancarias.css, dashboard.css y pedido-impresion.css
├── types/database.ts      tipos manuales de las tablas y RPC
├── App.tsx                rutas explícitas y guardias
└── main.tsx               QueryClientProvider, BrowserRouter y AuthProvider

supabase/
├── config.toml            configuración local (no modifica el remoto)
├── migrations/            15 migraciones históricas aplicadas por Supabase CLI (historial inmutable)
├── schema/                esquema final consolidado: 12 archivos SQL numerados
├── snippets/              3 scripts manuales: recuperación de EFECTIVO y datos demo del Dashboard (seed/cleanup)
├── functions/admin-users/ Edge Function (index, http, operations, validation)
└── tests/
    ├── database/          17 archivos pgTAP (incluye 14_notas_pedido.test.sql y 17_dashboard_pedidos_activos.test.sql)
    └── edge/              integraciones locales (41 + 42 + 37 + 72 + 62 comprobaciones)

.github/workflows/
└── deploy-cloudflare.yml  lint + build + despliegue en Cloudflare Workers

wrangler.jsonc             Worker prismar-suite y assets de ./dist/
dist/                      salida del build (ignorada por Git)
public/                    favicon.svg e icons.svg (copiados tal cual a dist/)
```

No se versiona ningún `.env`, `.env.*` ni `supabase/.temp` (estado local del CLI). `memory-bank/` y `.clinerules/` están excluidos por `.gitignore`.

## 8. Autenticación, sesiones y recuperación

- Supabase Auth con correo y contraseña (`signInWithPassword`).
- La sesión la persiste `@supabase/supabase-js` en el almacenamiento del navegador y se renueva con el refresh token.
- `AuthProvider` se suscribe a `onAuthStateChange`, restaura la sesión con `getSession()` y consulta el perfil propio en `public.users`.
- El perfil determina el rol. Un perfil ausente o un rol inválido bloquea el acceso (`RequireAuth`).
- `signOut()` cierra la sesión y limpia la caché de TanStack Query. Al cambiar de usuario también se descarta la caché anterior.
- El registro público está deshabilitado en la configuración local (`enable_signup = false`). La configuración remota se documentó previamente como `disable_signup: true`, pero **no se volvió a verificar en esta revisión**.
- No hay recuperación de contraseña, cambio de contraseña por el propio usuario ni MFA en la aplicación. La contraseña inicial la define un Admin al crear la cuenta y puede restablecerse desde el formulario de usuarios.

Estados de sesión y perfil:

| Estado | Significado | Respuesta de la aplicación |
|---|---|---|
| `status = loading` | Restaurando sesión | Cargador de sesión |
| `status = anonymous` | Sin sesión | Redirección a `/login` |
| `profileStatus = loading` | Sesión presente, perfil sin validar | «Verificando permisos…» |
| `profileStatus = ready` | Perfil con rol admitido | Acceso a las rutas permitidas |
| `profileStatus = missing` | Cuenta Auth sin perfil | Pantalla de acceso no autorizado + cerrar sesión |
| `profileStatus = invalid` | Rol no reconocido | Pantalla de rol no válido + cerrar sesión |
| `profileStatus = error` | Fallo al consultar el perfil | Pantalla de error + reintentar + cerrar sesión |

## 9. Base de datos y modelo de datos

### Tablas implementadas

| Tabla | Propósito | Columnas y restricciones principales | RLS |
|---|---|---|---|
| `public.users` | Perfil y rol de cada cuenta Auth | `id` PK/FK a `auth.users(id)` `ON DELETE CASCADE`; `role` con CHECK `admin/manager/user`; `nombre` y `apellido` 1–80 sin espacios externos; `email` único, en minúsculas y con formato; `created_at` y `updated_at` (trigger) | Habilitado; SELECT propio o Admin; sin escrituras de cliente |
| `public.tallas` | Catálogo de tallas | `id` uuid; `nombre` único, 1–40 y canónico (`upper(btrim())`); `"order"` bigint único y `>= 1`; `created_at` | Habilitado; SELECT para los tres roles; escritura para Admin/Manager |
| `public.empresas` | Catálogo de empresas | `id` uuid; `nombre` único, 1–120 y canónico; `"order"` bigint único y `>= 1`; `created_at` | Igual que Tallas |
| `public.tipo_prenda` | Catálogo maestro de tipos de prenda | `id` uuid; `nombre` único, 1–80 y canónico; `medidas` jsonb `NOT NULL DEFAULT '[]'`; `"order"` bigint único y `>= 1`; `created_at` | Igual que Tallas |
| `public.productos` | Producto general | `id` uuid; `nombre` único, 1–120 y canónico (`upper(btrim())`); `tipo_prenda_id` y `empresa_id` uuid opcionales con `ON DELETE RESTRICT`; `activo` boolean `DEFAULT true`; `created_at` y `updated_at` (trigger) | Habilitado; SELECT/INSERT/UPDATE para Admin y Manager; DELETE solo Admin |
| `public.producto_variantes` | Una fila por talla de un producto | `producto_id` FK `ON DELETE CASCADE`; `talla_id` FK `ON DELETE RESTRICT`; `precio numeric(12,0) >= 0`; `stock integer NULL` con `>= 0`; `UNIQUE (producto_id, talla_id)`; `created_at` y `updated_at` (trigger) | Habilitado; SELECT/INSERT/UPDATE para Admin y Manager; DELETE solo Admin |
| `public.pedidos` | Pedido con número comercial permanente | `numero_pedido` IDENTITY ALWAYS desde 100001, único e inmutable; cliente 1–120; teléfono E.164; `fecha_entrega date`; `entregado` y `activo`; `empresa_id` FK `ON DELETE RESTRICT`; `created_at` y `updated_at` (trigger) | Habilitado; SELECT para Admin/Manager; escrituras solo por RPC |
| `public.pedido_items` | Copia histórica de cada producto del pedido | `pedido_id` FK `ON DELETE CASCADE`; textos históricos; `medidas jsonb` con máximo 10; `precio numeric(12,0) >= 0`; `cantidad integer NOT NULL DEFAULT 1` con `CHECK >= 1`; `completo`; sin FK al catálogo | Habilitado; SELECT para Admin/Manager; escrituras solo por RPC |
| `public.cuentas_bancarias` | Catálogo de cuentas para pagos | `id` uuid; `nombre` único y canónico (MAYÚSCULAS, 1–120); `banco` y `tipo_cuenta` validados contra listas de Chile; `numero_cuenta` y `rut_titular` texto; `nombre_titular`; `correo` opcional; `activo`; `es_efectivo` con índice único parcial; `"order"` bigint único diferido; `created_at` y `updated_at` | Habilitado; SELECT/INSERT/UPDATE/DELETE para Admin/Manager; `anon` sin privilegios |
| `public.pagos` | Pagos de un pedido (sin estado de anulación) | `pedido_id` y `cuenta_bancaria_id` FK `ON DELETE RESTRICT`; `monto numeric(12,0) > 0`; `fecha_pago date`; `created_by`, `updated_by`; `created_at` y `updated_at` | Habilitado; SELECT para Admin/Manager; escrituras solo por RPC |
| `public.notas` | Notas del taller por pedido | `pedido_id` FK `ON DELETE CASCADE`; `titulo` 1–100 y `texto` 1–1000 no solo espacios; `created_at` y `updated_at` (trigger); máximo 10 notas por pedido validado en RPC | Habilitado; SELECT para Admin/Manager; escrituras solo por RPC |

No existe una tabla de clientes ni de comprobantes. Los catálogos Tallas, Empresas y Tipos de prenda son independientes entre sí; **Productos los relaciona** (`productos.tipo_prenda_id → tipo_prenda.id`, `productos.empresa_id → empresas.id` y `producto_variantes.talla_id → tallas.id`). **Pedidos no crea FK hacia el catálogo de productos**: guarda copias históricas y solo referencia opcionalmente a `empresas` para la empresa del pedido. **Pagos** referencia `pedidos` y `cuentas_bancarias`; ambas FK usan `ON DELETE RESTRICT`, por lo que ni un pedido ni una cuenta con pagos registrados pueden eliminarse. **Notas** referencia `pedidos` con `ON DELETE CASCADE`: al eliminar un pedido se eliminan sus notas.

### `public.users`

Resumen del DDL versionado en `supabase/migrations/20261212000000_create_users_rbac.sql`:

```sql
create table public.users (
  id uuid not null,
  role text not null,
  nombre text not null,
  apellido text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_pkey primary key (id),
  constraint users_id_fkey foreign key (id) references auth.users (id) on delete cascade,
  constraint users_role_check check (role in ('admin', 'manager', 'user')),
  constraint users_nombre_check check (nombre = btrim(nombre) and char_length(nombre) between 1 and 80),
  constraint users_apellido_check check (apellido = btrim(apellido) and char_length(apellido) between 1 and 80),
  constraint users_email_unique unique (email),
  constraint users_email_canonical_check check (email = lower(btrim(email))),
  constraint users_email_format_check check (
    char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  )
);
```

No se almacenan contraseñas, hashes ni tokens. Supabase Auth es la única fuente de credenciales.

### Catálogos normalizados

Las migraciones `20261213000000_create_tallas_secure.sql`, `20261213000100_create_empresas_secure.sql` y `20261213000200_create_tipos_prenda_secure.sql` crean cada catálogo desde cero con:

- Normalización `upper(btrim(nombre))` mediante triggers `BEFORE INSERT OR UPDATE OF nombre`.
- Restricciones canónicas (`nombre = upper(btrim(nombre))`) que protegen el invariante aunque el trigger se desactive.
- Unicidad sobre el valor ya normalizado.
- `"order" bigint` con `unique ("order") deferrable initially deferred` y `check ("order" >= 1)`.
- Trigger `assign_*_order` que asigna `MAX("order") + 1` bajo `pg_advisory_xact_lock` e ignora cualquier `"order"` enviado por el cliente.
- RPC `reorder_talla`, `reorder_empresa` y `reorder_tipo_prenda` (acciones `up`, `down`, `first`, `last`), `SECURITY INVOKER`, `search_path = ''`, con validación explícita de `current_app_role()`.
- RLS habilitado y cuatro políticas por tabla.

`medidas` en `public.tipo_prenda` se valida con la función inmutable `public.tipo_prenda_medidas_canonical(jsonb)` y se normaliza con el trigger `tipo_prenda_normalize_medidas`. Solo admite un array JSON de textos en MAYÚSCULAS, sin espacios externos, sin vacíos, sin duplicados y de 1–60 caracteres por elemento. El orden de ingreso se conserva. La migración `20261213000400_limit_tipo_prenda_medidas.sql` añade la restricción `tipo_prenda_medidas_max_check` (`jsonb_array_length(medidas) <= 10`) y refuerza la normalización para rechazar la undécima medida con `23514`, incluso en solicitudes directas a PostgREST o SQL. La migración verifica previamente que ningún registro existente supere el límite, sin truncar datos.

### Funciones y triggers

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `public.current_app_role()` | SQL `STABLE SECURITY DEFINER`, `search_path = ''` | Devuelve el rol de `auth.uid()` leyendo `public.users`; sin parámetros; EXECUTE solo para `authenticated` |
| `public.set_users_updated_at()` | Trigger | Mantiene `updated_at` |
| `public.enforce_last_admin()` | Trigger `SECURITY DEFINER` | Impide eliminar o degradar al último Admin; usa `pg_advisory_xact_lock` |
| `public.normalize_tallas_nombre()` | Trigger | Normaliza y rechaza nombres vacíos |
| `public.normalize_empresas_nombre()` | Trigger | Igual para Empresas |
| `public.normalize_tipo_prenda_nombre()` | Trigger | Igual para Tipos de prenda |
| `public.normalize_tipo_prenda_medidas()` | Trigger | Normaliza y valida la plantilla de medidas (máximo 10) |
| `public.assign_tallas_order()` / `assign_empresas_order()` / `assign_tipo_prenda_order()` | Trigger `BEFORE INSERT` | Asignan `MAX("order") + 1` bajo bloqueo |
| `public.reorder_talla(uuid, text)` / `reorder_empresa(uuid, text)` / `reorder_tipo_prenda(uuid, text)` | RPC `SECURITY INVOKER` | Reordenan de forma atómica |

Productos (migración `20261213000300_create_productos_secure.sql`):

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `public.validate_producto_nombre(text)` | Función `IMMUTABLE` | UPPERCASE + `btrim()`, rechaza vacíos y >120 caracteres |
| `public.normalize_productos_nombre()` | Trigger `BEFORE INSERT OR UPDATE OF nombre` | Aplica la normalización antes de las restricciones |
| `public.set_productos_timestamps()` / `set_producto_variantes_timestamps()` | Trigger `BEFORE` | Mantienen `created_at` y `updated_at` con `clock_timestamp()`; ignoran valores del cliente |
| `public.touch_producto_from_variante()` | Trigger `AFTER INSERT OR UPDATE OR DELETE` | Refresca `productos.updated_at` al cambiar una variante |
| `public.assert_producto_tiene_variantes(uuid)` | Función | Verificación reutilizable del mínimo de una variante |
| `public.check_producto_tiene_variantes()` / `check_producto_variantes_min()` | Constraint triggers `DEFERRABLE INITIALLY DEFERRED` | Rechazan confirmar un producto existente sin variantes y la eliminación de la última variante; ignoran los productos ya eliminados en cascada |
| `public.producto_variantes_payload(jsonb, boolean)` | Función `plpgsql` | Valida y tipa el array de variantes: campos permitidos, tallas sin duplicar, precio entero no negativo y stock opcional |
| `public.create_producto_with_variantes(text, uuid, uuid, jsonb)` | RPC `SECURITY INVOKER`, `search_path = ''` | Crea producto + variantes en una transacción y devuelve el id |
| `public.update_producto_with_variantes(uuid, text, uuid, uuid, jsonb)` | RPC `SECURITY INVOKER`, `search_path = ''` | Actualiza el producto y sincroniza variantes conservando sus identificadores |

Ambas RPC validan `public.current_app_role()` y solo admiten Admin/Manager. La actualización impide que Manager elimine variantes (la RLS de DELETE también lo bloquea). El borrado del producto usa `ON DELETE CASCADE`; no se ejecuta un borrado manual de variantes desde el frontend.

> No debe ejecutarse `ALTER TABLE public.users FORCE ROW LEVEL SECURITY`: `current_app_role()` es `SECURITY DEFINER` y depende de que el propietario de la tabla no quede sujeto a RLS al leerla.

### Pedidos: columnas, RPC, triggers e índices

Resumen del DDL versionado en `supabase/migrations/20261213000500_create_pedidos_secure.sql`, el incremento `supabase/migrations/20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql` y el incremento `supabase/migrations/20261213000700_pedido_items_cantidad.sql`:

```sql
create table public.pedidos (
  id uuid not null default gen_random_uuid(),
  numero_pedido bigint generated always as identity
    (start with 100001 increment by 1 minvalue 100001 no cycle),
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
    nombre_cliente = upper(regexp_replace(btrim(nombre_cliente), '\s+', ' ', 'g'))
    and char_length(nombre_cliente) between 1 and 120
  ),
  constraint pedidos_telefono_cliente_check check (
    telefono_cliente = btrim(telefono_cliente)
    and telefono_cliente ~ '^\+[1-9][0-9]{6,14}$'
  )
);
```

`pedido_items` referencia `pedido_id` con `ON DELETE CASCADE`, no tiene FK al catálogo, exige `medidas` JSONB con forma canónica, `precio >= 0` y `cantidad INTEGER NOT NULL DEFAULT 1` con `CHECK (cantidad >= 1)`. Las medidas admiten valores vacíos (`""`) sin perder sus claves normalizadas.

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `validate_pedido_nombre_cliente(text)` / `validate_pedido_telefono(text)` | Funciones `IMMUTABLE` | Normalizan el nombre a MAYÚSCULAS sin espacios sobrantes y validan la estructura E.164 |
| `pedido_item_medidas_normalize(jsonb)` / `pedido_item_medidas_valid(jsonb)` | Funciones `IMMUTABLE` | Normalizan y validan las medidas personalizadas; permiten valores vacíos |
| `pedidos_set_timestamps()` | Trigger `BEFORE` | `created_at`/`updated_at` con `clock_timestamp()` |
| `normalize_pedidos_datos()` / `normalize_pedido_items_medidas()` | Triggers `BEFORE` | Normalizan nombre, teléfono y medidas |
| `prevent_pedido_numero_update()` | Trigger `BEFORE UPDATE OF numero_pedido` | Protege la inmutabilidad del número |
| `guard_pedido_entregado_update()` / `guard_pedido_items_entregado()` | Triggers `BEFORE` | Bloquean la reapertura o edición de un pedido entregado |
| `touch_pedido_from_item()` | Trigger `AFTER` | Refresca `pedidos.updated_at` al cambiar una línea |
| `assert_pedido_integridad(uuid)` + constraint triggers diferidos | Invariantes | Exige al menos una línea. Desde `20261215000000`, la entrega global es independiente del estado de las líneas; las RPC de creación/edición siguen rechazando `p_entregado = true` con líneas incompletas |
| `pedido_items_payload(jsonb, boolean)` / `pedido_item_catalogo(uuid, uuid)` | Funciones internas | Tipan el payload (incluida la cantidad entera positiva) y resuelven las copias desde el catálogo vigente |
| `create_pedido_with_items(...)` / `update_pedido_with_items(...)` | RPC `SECURITY DEFINER` | Crean/editan el pedido y sus líneas en una transacción |
| `set_pedido_entregado(uuid)` | RPC `SECURITY DEFINER` | Marca la entrega global (`entregado = true`) sin modificar `pedido_items` ni pagos; Admin/Manager, idempotente y con bloqueo `FOR UPDATE` (migración `20261215000000`) |
| `update_pedido_pagos(uuid, jsonb, uuid[])` | RPC `SECURITY DEFINER` | Administra solo los pagos del pedido (altas, ediciones y eliminaciones físicas); no modifica `pedidos` ni `pedido_items`, por lo que sigue disponible en pedidos entregados (migración `20261215000100`) |
| `set_pedido_activo(uuid, boolean)` / `delete_pedido(uuid)` | RPC `SECURITY DEFINER` | Desactivan/reactivan y eliminan (solo Admin) |
| `list_pedidos(...)` / `pedidos_resumen(date)` | RPC `SECURITY INVOKER` | Listado paginado con búsqueda, total `SUM(precio × cantidad)` y contadores |

Índices: `pedidos_categoria_idx (activo, entregado, fecha_entrega)`, `pedidos_orden_idx (fecha_entrega ASC, numero_pedido DESC)`, `pedidos_empresa_id_idx`, `pedido_items_pedido_id_idx` y el índice único del número. La búsqueda textual usa `ILIKE` con comodines escapados; el número aprovecha su índice único.

### Notas del taller (`public.notas`)

`public.notas` se crea en la migración `20261215000200_create_notas_pedido.sql` y también está integrada en `supabase/schema/11_notas.sql`:

- `id uuid` PK, `pedido_id uuid NOT NULL` con FK a `public.pedidos(id)` `ON DELETE CASCADE`, `titulo text` (1–100, no solo espacios), `texto text` (1–1000, no solo espacios), `created_at` y `updated_at`.
- Índice `notas_pedido_id_created_idx (pedido_id, created_at ASC, id ASC)`.
- Trigger `notas_set_timestamps` con `set_notas_timestamps()`.
- RPC `SECURITY DEFINER` con `search_path = ''` y validación explícita de Admin/Manager: `create_nota_pedido(p_pedido_id, p_titulo, p_texto)` devuelve el UUID; bloquea la fila del pedido con `FOR UPDATE` y rechaza la nota número 11; `update_nota_pedido(p_nota_id, p_pedido_id, p_titulo, p_texto)` y `delete_nota_pedido(p_nota_id, p_pedido_id)` exigen que la nota pertenezca al pedido indicado.
- Las escrituras directas están revocadas para `authenticated`; solo existe lectura directa para Admin/Manager mediante RLS `notas_select_admins_managers`.

### Cuentas bancarias y pagos: columnas, RPC, triggers e índices

Resumen del DDL versionado en `supabase/migrations/20261214000000_create_cuentas_bancarias_pagos.sql`:

```sql
create table public.cuentas_bancarias (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  banco text,
  tipo_cuenta text,
  numero_cuenta text,
  rut_titular text,
  nombre_titular text,
  correo text,
  activo boolean not null default true,
  es_efectivo boolean not null default false,
  "order" bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cuentas_bancarias_pkey primary key (id),
  constraint cuentas_bancarias_nombre_unique unique (nombre),
  constraint cuentas_bancarias_order_unique unique ("order") deferrable initially deferred,
  constraint cuentas_bancarias_order_positive_check check ("order" >= 1),
  -- Restricciones de nombre canónico, bancos, tipos, correo y datos de EFECTIVO
  ...
);
create unique index cuentas_bancarias_efectivo_unique
  on public.cuentas_bancarias (es_efectivo) where es_efectivo;

create table public.pagos (
  id uuid not null default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  cuenta_bancaria_id uuid not null references public.cuentas_bancarias (id) on delete restrict,
  monto numeric(12, 0) not null check (monto > 0 and monto = trunc(monto)),
  fecha_pago date not null default ((now() at time zone 'America/Santiago')::date),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pagos_pedido_id_idx on public.pagos (pedido_id);
create index pagos_cuenta_bancaria_id_idx on public.pagos (cuenta_bancaria_id);
```

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `cuenta_bancaria_banco_valido(text)` / `cuenta_bancaria_tipo_valido(text)` | Funciones `IMMUTABLE` | Validan bancos y tipos de cuenta contra las listas estáticas de Chile |
| `normalize_cuenta_bancaria_datos()` | Trigger `BEFORE INSERT OR UPDATE` | Nombre UPPERCASE sin espacios externos, textos recortados, correo en minúsculas y EFECTIVO siempre activo |
| `assign_cuentas_bancarias_order()` | Trigger `BEFORE INSERT` | Asigna `MAX("order") + 1` bajo bloqueo transaccional |
| `set_cuentas_bancarias_timestamps()` / `set_pagos_timestamps()` | Trigger `BEFORE` | Mantienen `created_at` y `updated_at` con `clock_timestamp()` |
| `guard_cuenta_bancaria_efectivo()` | Trigger `BEFORE INSERT OR UPDATE OR DELETE` | Protege EFECTIVO: única fila, no editable, no eliminable ni convertible; permite cambiar `"order"` |
| `reorder_cuenta_bancaria(uuid, text)` | RPC `SECURITY INVOKER` | Reordena con `up`, `down`, `first`, `last`; valida rol Admin/Manager |
| `guard_pagos_update()` | Trigger `BEFORE UPDATE` | Impide cambiar el pedido o el identificador de un pago |
| `assert_pedido_pagos_integridad(uuid)` + constraint triggers diferidos | Invariantes | Garantizan que `SUM(pagos.monto)` no supere el total oficial del pedido |
| `pagos_payload(jsonb, boolean)` | Función interna | Valida y tipa operaciones `insert` y `update` (campos permitidos, montos enteros positivos, fechas `YYYY-MM-DD`) |
| `create_pedido_with_items(..., p_items, p_pagos)` / `update_pedido_with_items(..., p_items, p_pagos, p_pagos_eliminar_ids)` | RPC `SECURITY DEFINER` | Crean/editan pedido, líneas y pagos en una transacción; al editar bloquean la fila del pedido, recalculan el saldo y ejecutan el `DELETE` físico de los pagos indicados |
| `update_pedido_pagos(p_pedido_id, p_pagos, p_pagos_eliminar_ids)` | RPC `SECURITY DEFINER` | Administra solo los pagos (altas, ediciones y eliminaciones físicas) con la fila del pedido bloqueada; permitido en pedidos entregados y sin tocar `pedidos` ni `pedido_items` |
| `cuentas_bancarias_con_pagos()` | RPC `SECURITY INVOKER` | Devuelve las cuentas con pagos registrados para deshabilitar su eliminación sin N+1 |

Las listas de bancos y tipos se centralizan en `src/features/cuentas-bancarias/cuentas-bancarias-options.ts` y en PostgreSQL. Las firmas antiguas sin `p_pagos` y la firma de `update_pedido_with_items` de 8 argumentos sin eliminación física se retiraron en la migración incremental `20261214000100_eliminar_anulacion_pagos.sql`.

### Políticas RLS implementadas

`public.users`:

| Política | Operación | Rol | Regla |
|---|---|---|---|
| `users_select_own_or_admin` | SELECT | `authenticated` | `id = auth.uid()` o `current_app_role() = 'admin'` |

No existen políticas de INSERT, UPDATE ni DELETE en `public.users`. `authenticated` solo tiene `SELECT`; `anon` no tiene privilegios. Las escrituras se realizan con la clave de servidor desde la Edge Function.

`public.tallas`, `public.empresas` y `public.tipo_prenda` (mismo patrón):

| Política | Operación | Regla |
|---|---|---|
| `*_select_roles` | SELECT | `current_app_role() in ('admin','manager','user')` |
| `*_insert_roles` | INSERT | `current_app_role() in ('admin','manager')` |
| `*_update_roles` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `*_delete_roles` | DELETE | `current_app_role() in ('admin','manager')` |

`public.productos` y `public.producto_variantes`:

| Política | Operación | Regla |
|---|---|---|
| `productos_select_admins_managers` / `producto_variantes_select_admins_managers` | SELECT | `current_app_role() in ('admin','manager')` |
| `productos_insert_admins_managers` / `producto_variantes_insert_admins_managers` | INSERT | `current_app_role() in ('admin','manager')` |
| `productos_update_admins_managers` / `producto_variantes_update_admins_managers` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `productos_delete_admin` / `producto_variantes_delete_admin` | DELETE | `current_app_role() = 'admin'` |

El rol `user` no tiene acceso al módulo (la ruta `/productos` exige Admin o Manager y RLS devuelve 0 filas). `anon` no tiene privilegios de tabla. Las RPC de creación y actualización revocan EXECUTE a `PUBLIC` y `anon` y lo conceden solo a `authenticated`, con verificación explícita del rol en el cuerpo.

`public.pedidos` y `public.pedido_items`:

| Política | Operación | Regla |
|---|---|---|
| `pedidos_select_admins_managers` / `pedido_items_select_admins_managers` | SELECT | `current_app_role() in ('admin','manager')` |
| `pedidos_insert_admins_managers` / `pedido_items_insert_admins_managers` | INSERT | `current_app_role() in ('admin','manager')` (solo alcanzable por las RPC) |
| `pedidos_update_admins_managers` / `pedido_items_update_admins_managers` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `pedidos_delete_admin` / `pedido_items_delete_admins_managers` | DELETE | pedido solo Admin; líneas gestionadas por las RPC |

`authenticated` solo tiene `SELECT` sobre ambas tablas: INSERT/UPDATE/DELETE están revocados y las escrituras se realizan exclusivamente con `create_pedido_with_items`, `update_pedido_with_items`, `set_pedido_activo`, `set_pedido_entregado`, `update_pedido_pagos` y `delete_pedido` (`SECURITY DEFINER`, `search_path = ''`, rol explícito). Las líneas de un pedido entregado no pueden modificarse ni siquiera por SQL directo.

`public.cuentas_bancarias` y `public.pagos`:

| Política | Operación | Regla |
|---|---|---|
| `cuentas_bancarias_select_admins_managers` | SELECT | `current_app_role() in ('admin','manager')` |
| `cuentas_bancarias_insert_admins_managers` | INSERT | `current_app_role() in ('admin','manager')` |
| `cuentas_bancarias_update_admins_managers` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `cuentas_bancarias_delete_admins_managers` | DELETE | `current_app_role() in ('admin','manager')`; la FK `ON DELETE RESTRICT` de `pagos` bloquea cuentas con pagos registrados |
| `pagos_select_admins_managers` | SELECT | `current_app_role() in ('admin','manager')` |

`authenticated` conserva `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre `cuentas_bancarias` (RLS restringe la escritura a Admin/Manager) y **solo `SELECT`** sobre `pagos`: INSERT/UPDATE/DELETE están revocados y las escrituras, incluidas las eliminaciones físicas, pasan únicamente por `create_pedido_with_items`, `update_pedido_with_items` y `update_pedido_pagos`.

`public.notas`:

| Política | Operación | Regla |
|---|---|---|
| `notas_select_admins_managers` | SELECT | `current_app_role() in ('admin','manager')` |

`authenticated` solo tiene `SELECT` sobre `public.notas`; INSERT/UPDATE/DELETE están revocados y las escrituras pasan únicamente por `create_nota_pedido`, `update_nota_pedido` y `delete_nota_pedido`.

Todas las políticas se aplican al rol `authenticated`. `anon` no tiene privilegios de tabla, por lo que PostgREST responde `42501` antes de evaluar RLS.

Verificación local del esquema consolidado (2026-12-16, base temporal PostgreSQL 17): RLS habilitado en las **11 tablas** de `public` y **35 políticas** en `pg_policies`, todas para `authenticated`, sin políticas `USING (true)`. La verificación se realizó sobre `supabase/schema/`; no se accedió a la base remota.

### Privilegios SQL (verificados en el stack local el 2026-12-13)

Consulta a `information_schema.role_table_grants` sobre `public` en `127.0.0.1:54322`:

| Tabla | `anon` | `authenticated` | `service_role` |
|---|---|---|---|
| `public.users` | Sin privilegios | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` (+ `REFERENCES, TRIGGER, TRUNCATE`) |
| `public.tallas` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.empresas` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.tipo_prenda` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.productos` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.producto_variantes` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.pedidos` | Sin privilegios | `SELECT` | Todos los privilegios de tabla |
| `public.pedido_items` | Sin privilegios | `SELECT` | Todos los privilegios de tabla |
| `public.cuentas_bancarias` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.pagos` | Sin privilegios | `SELECT` | Todos los privilegios de tabla |
| `public.notas` | Sin privilegios | `SELECT` | Todos los privilegios de tabla |

RLS está habilitado en las once tablas y `relforcerowsecurity = false` en todas (por diseño, ver la advertencia sobre `FORCE`). El esquema consolidado crea 35 políticas, todas para `authenticated`, sin ninguna política `USING (true)` ni `WITH CHECK (true)`.

En PostgreSQL, los privilegios de tabla y RLS son controles distintos. `authenticated` necesita privilegios para que PostgREST llegue a la tabla; RLS decide qué filas puede leer o modificar. `service_role` tiene `BYPASSRLS` en Supabase, por lo que sus privilegios SQL son el control efectivo.

En Productos, `authenticated` conserva el privilegio SQL `DELETE` porque PostgREST necesita poder solicitar el borrado; **el control efectivo de la eliminación es la política RLS `*_delete_admin`**. La prueba HTTP confirma que Manager obtiene 0 filas al intentar borrar productos o variantes.

### Privilegios de funciones (verificados en local)

`pg_proc.proacl` en el stack local muestra tres excepciones al criterio de mínimo privilegio:

| Función | EXECUTE | Riesgo real |
|---|---|---|
| `public.enforce_last_admin()` | `PUBLIC`, `anon`, `authenticated` | Es una función de trigger: una llamada directa falla. No permite elevar privilegios |
| `public.set_users_updated_at()` | `PUBLIC`, `anon`, `authenticated` | Igual: solo se ejecuta como trigger |
| `public.tipo_prenda_medidas_canonical(jsonb)` | `PUBLIC`, `anon`, `authenticated` | Función pura que valida un JSON; no lee tablas |

El resto de funciones (triggers de catálogos y Productos, RPC de reordenamiento y RPC transaccionales) tiene EXECUTE restringido a `authenticated` y `service_role`, sin `PUBLIC` ni `anon`. Las excepciones están registradas como SEC-07 y SEC-08 en [`mejoras.md`](./mejoras.md).

Auditoría técnica del 2026-12-14: además de las tres funciones anteriores, **28 funciones de trigger adicionales** conservan EXECUTE para `authenticated` por los privilegios por defecto de Supabase (no son invocables directamente porque son funciones de trigger). Se confirma además por HTTP local que `anon` puede invocar `tipo_prenda_medidas_canonical` (función pura). El detalle y la recomendación están en [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) y en SEC-07/SEC-08 de `mejoras.md`.

### Privilegios manuales de `service_role` en remoto (no reproducidos en migraciones)

Según el registro documental del proyecto, el 2026-12-12 se ejecutaron manualmente en el SQL Editor:

```sql
GRANT SELECT ON TABLE public.users TO service_role;
GRANT INSERT, UPDATE ON TABLE public.users TO service_role;
```

No se concedió `DELETE`. La Edge Function no lo necesita: la eliminación se hace con `auth.admin.deleteUser()` y la FK `ON DELETE CASCADE` elimina el perfil.

Estos permisos **no están versionados en una migración** y **no se verificaron desde este entorno**. Además, el entorno local conserva los privilegios por defecto de Supabase (incluido `DELETE`, confirmado en la consulta anterior), por lo que local y remoto no son idénticos. El detalle y las recomendaciones están en [`mejoras.md`](./mejoras.md) (CFG-01 y DB-01).

### Detalle relevante de `tipo_prenda_medidas_canonical`

La migración concede EXECUTE a `authenticated`, pero **no revoca el privilegio por defecto de `PUBLIC`**; la consulta a `pg_proc` confirma que `anon` y `PUBLIC` conservan EXECUTE. Es una función pura que solo evalúa el JSON recibido: no concede acceso a datos, pero rompe la coherencia con el resto de funciones. Se registra como SEC-07 en `mejoras.md`.

## 10. Edge Function `admin-users`

Es la única vía de administración de cuentas desde la aplicación.

```text
supabase/functions/admin-users/
├── index.ts        entrada, CORS, identidad, rol y despacho de acciones
├── http.ts         errores y respuestas controladas
├── operations.ts   list / create / update / delete
└── validation.ts   esquemas Zod y normalización
```

### Acciones

| Acción | Datos admitidos | Resultado |
|---|---|---|
| `list` | Ninguno | Perfiles ordenados por apellido y nombre |
| `create` | `nombre`, `apellido`, `email`, `password`, `role` | Perfil creado; la respuesta no incluye la contraseña |
| `update` | `id` y, opcionalmente, `nombre`, `apellido`, `email`, `password`, `role` | Perfil actualizado |
| `delete` | `id` | Identificador eliminado |

El listado se construye desde `public.users`, no desde `auth.users`. Una cuenta Auth creada fuera de la función y sin perfil no aparece en el listado y no tiene acceso efectivo.

### Validación y autorización

1. Solo acepta `POST`; responde 405 a otros métodos y atiende `OPTIONS` para CORS.
2. Exige `Authorization: Bearer <jwt>` y valida el token con `supabase.auth.getUser()`.
3. Lee el rol del solicitante desde `public.users` con el cliente de servidor, filtrando exclusivamente por el UUID validado. La autorización no depende de RLS ni de datos enviados por el frontend.
4. Exige exactamente `role === 'admin'`.
5. Valida el cuerpo con Zod `.strict()`: rechaza acciones, campos y tipos no permitidos.
6. Normaliza nombre, apellido y correo; el correo se guarda en minúsculas.
7. Usa la clave secreta solo en el servidor. Después de autorizar, ese mismo cliente ejecuta las operaciones administrativas.
8. No devuelve claves, tokens, contraseñas ni detalles internos.
9. Traduce errores de Auth y PostgreSQL a mensajes controlados en español.

### Resolución de claves

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_PUBLISHABLE_KEYS` (JSON, `default`) → `SUPABASE_ANON_KEY` → `SUPABASE_PUBLISHABLE_KEY` | Validar el JWT del solicitante |
| `SUPABASE_SECRET_KEYS` (JSON, `default`) → `SUPABASE_SERVICE_ROLE_KEY` | Cliente administrativo y lectura del rol |

Notas de implementación:

- Las claves nuevas `sb_secret_*` no son JWT. El cliente administrativo las envía solo en `apikey`; un `Authorization: Bearer` con esa clave haría que PostgREST ejecutara la consulta como `anon` (error `42501`).
- Si la clave secreta coincide con la publicable, la función rechaza la operación.
- Si falta una variable, responde 500 `misconfigured` y registra solo el estado (`ok`/`missing`), nunca el valor.
- Las dependencias de la función están fijadas en el código: `npm:@supabase/supabase-js@2.120.0` y `npm:zod@4.6.7`.

### Aprovisionamiento y compensaciones

- `createUser` usa `email_confirm: true` porque el administrador verifica previamente la dirección. Es una decisión explícita de aprovisionamiento y no cambia la configuración global de confirmaciones.
- La contraseña inicial no se almacena en `public.users` ni se registra en logs.
- Si falla el perfil después de crear la cuenta Auth, se intenta eliminar la cuenta. Si la compensación falla, se informa de un estado parcial.
- Si falla el perfil después de cambiar el correo, se intenta revertir el correo. Si la reversión falla, se informa de que requiere reconciliación manual.
- Si se cambió la contraseña y falla el perfil, se informa de que la contraseña sí se actualizó, porque no es reversible.

### Eliminación y último Admin

- No se permite eliminar la propia cuenta ni cambiar el propio rol.
- Se comprueba el último Admin antes de llamar a Auth y el trigger de PostgreSQL lo protege transaccionalmente.
- `auth.admin.deleteUser()` elimina la cuenta; la FK `ON DELETE CASCADE` elimina el perfil. No se borran registros empresariales porque no hay FK en cascada desde esas tablas.
- No se concede `DELETE` directo sobre `public.users`; el código no lo necesita.

### CORS y estado del despliegue

- La función responde con `Access-Control-Allow-Origin: *`. No hay lista de orígenes permitidos ni `Vary: Origin`. Es una medida de endurecimiento pendiente.
- `supabase/config.toml` declara `verify_jwt = true` para `admin-users` en local.
- La integración local superó **41/41** comprobaciones.
- El inventario del Dashboard de Supabase compartido el 2026-12-14 muestra la Edge Function `admin-users` en producción (endpoint `/functions/v1/admin-users`, 4 despliegues y última actualización observada «hace 3 días»). Esto confirma su presencia en remoto, pero no la versión activa ni su configuración efectiva.
- La versión activa y la configuración efectiva **no se verificaron en esta revisión**. La memoria del proyecto indica que una corrección de autorización quedó pendiente de redespliegue; **no se asume que el remoto ejecute exactamente este código**.

## 11. Validaciones importantes

La validación se aplica en varias capas de forma intencional (defensa en profundidad):

| Capa | Implementación | Ejemplos |
|---|---|---|
| Formulario (Zod + RHF) | Esquemas por módulo en `src/features/*/*-schema.ts` | Correo válido, longitudes, rol admitido, medidas sin claves vacías ni duplicadas (los valores de pedido sí pueden estar vacíos) |
| API del frontend | Normalización con `normalizeUppercaseText` y comprobación de filas afectadas | `tallas`, `empresas` y `tipos-prenda` verifican `select('id')` en update/delete para detectar RLS |
| PostgreSQL | CHECK, UNIQUE, FK, NOT NULL, triggers de normalización y RPC | Nombre canónico, `"order" >= 1`, medidas JSON canónicas, último Admin |
| Edge Function | Zod `.strict()` y validación explícita de identidad/rol | Acciones permitidas, UUID, correo, contraseña 8–72, rol |

Límites alineados entre interfaz y base de datos:

| Dato | Límite en UI | Límite en PostgreSQL |
|---|---|---|
| Nombre de talla | 40 | 40 |
| Nombre de empresa | 120 | 120 |
| Nombre de tipo de prenda | 80 | 80 |
| Nombre de medida | 60 | 60 |
| Medidas por tipo de prenda | 10 | `CHECK tipo_prenda_medidas_max_check` |
| Nombre de producto | 120 | 120 |
| Precio de variante | entero 0–999.999.999.999 | `numeric(12,0)` con CHECK `>= 0` |
| Stock de variante | entero ≥ 0 o vacío (NULL) | `integer` con CHECK `stock IS NULL OR stock >= 0` |
| Nombre de cliente | 1–120, espacios internos simples, MAYÚSCULAS | `CHECK` canónico y trigger |
| Teléfono de pedido | válido con `libphonenumber-js` (CL por defecto) | estructura E.164 `^\+[1-9][0-9]{6,14}$` |
| Fecha de entrega | `YYYY-MM-DD` válida (Santiago) | `date NOT NULL` |
| Medidas de una línea | objeto, claves 1–60, valores 0–60, máximo 10, sin duplicados | trigger + `CHECK` con `pedido_item_medidas_valid` |
| Precio de línea | entero 0–999.999.999.999 | `numeric(12,0)` con CHECK `>= 0` |
| Nombre de cuenta bancaria | 1–120, MAYÚSCULAS, único | `CHECK` canónico, unicidad y trigger |
| Número de cuenta / RUT del titular | texto hasta 40 / 20 caracteres | `CHECK` de longitud; nunca numérico |
| Nombre del titular | 1–120 | `CHECK` de longitud |
| Correo de cuenta | opcional, formato de correo | `CHECK` con formato cuando no es `NULL` |
| Banco / tipo de cuenta | listas de Chile (19 / 5 opciones) | `cuenta_bancaria_banco_valido` / `cuenta_bancaria_tipo_valido` |
| Monto de pago | entero 1–999.999.999.999 | `numeric(12,0)` con `CHECK (monto > 0 and monto = trunc(monto))` |
| Fecha de pago | `YYYY-MM-DD` válida (por defecto Santiago) | `date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Santiago')::date` |
| Título de nota del taller | 1–100 caracteres, no solo espacios | `CHECK` `notas_titulo_check` y validación en RPC |
| Texto de nota del taller | 1–1000 caracteres, no solo espacios | `CHECK` `notas_texto_check` y validación en RPC |
| Notas por pedido | máximo 10 | RPC `create_nota_pedido` con `FOR UPDATE` sobre el pedido |
| Nombre/apellido de usuario | 80 | 80 |
| Correo de usuario | 254 | 254 |
| Contraseña de usuario | 8–72 | Validada por Supabase Auth; Zod aplica 8–72 |

El formulario de Tipos de prenda permite guardar sin medidas (`[]`). Si se agrega una medida, no puede estar vacía, no puede repetirse, se normaliza a MAYÚSCULAS y se admiten hasta 10 medidas: al llegar al máximo se deshabilita «Agregar medida» y se muestra un aviso, sin recortar nunca el array. En Tipos de prenda las medidas son solo nombres. Los **valores** de medidas de clientes se almacenan en `pedido_items.medidas` desde el módulo Pedidos y pueden estar vacíos.

## 12. Visibilidad de contraseñas

Se añadió un control reutilizable para mostrar y ocultar contraseñas:

| Archivo | Cambio |
|---|---|
| `src/components/PasswordInput.tsx` | Nuevo componente con estado local de visibilidad, iconos `Eye`/`EyeOff`, `ref` reenviada a React Hook Form y restauración del cursor |
| `src/features/auth/LoginPage.tsx` | El campo de contraseña usa `PasswordInput` |
| `src/features/users/UserFormModal.tsx` | El campo de contraseña inicial/nueva usa `PasswordInput` |
| `src/styles/base.css` | Estilos `.password-field` y `.password-field__toggle`; padding derecho del input |

Comportamiento implementado:

- Por defecto el valor está censurado (`type="password"`); el botón alterna a `type="text"` y viceversa.
- El botón es `type="button"`, por lo que **nunca envía el formulario**.
- `onMouseDown` cancela el cambio de foco para que el cursor permanezca en el input; la selección se guarda y se restaura al cambiar el tipo.
- El input es el mismo elemento antes y después del cambio: no se desmonta, no se reinicia el formulario y no se pierde el valor.
- La visibilidad es estado local de React: **no se guarda en `localStorage`, `sessionStorage` ni ninguna persistencia**. Al reabrir el formulario, comienza oculta.
- Accesibilidad: `type="button"`, `aria-label` dinámico («Mostrar contraseña» / «Ocultar contraseña»), `aria-pressed`, `aria-controls`, `title`, foco visible y uso con teclado.
- No se modificó la autenticación, las políticas, las validaciones ni el envío de contraseñas a Supabase.

En el formulario de administración existe **un único campo de contraseña**; no hay campo de confirmación. Si se añade en el futuro, debe usar su propio `PasswordInput` para que cada campo tenga un control independiente.

**Verificación pendiente:** el comportamiento se validó por tipos, lint y build, pero **no se probó visualmente en un navegador** en esta revisión. Las pruebas específicas de visibilidad descritas en la solicitud quedan pendientes de ejecución manual.

## 13. Postura de seguridad (resumen)

Fortalezas comprobadas en el repositorio y en local:

- El rol se lee de `public.users`, no de `user_metadata`.
- `public.users` no permite escrituras a `authenticated`; solo la Edge Function escribe con la clave de servidor. Verificado: `authenticated` solo tiene `SELECT` y existe una única política (`users_select_own_or_admin`).
- Los catálogos aplican una matriz RLS por rol, cubierta por pruebas pgTAP e integraciones HTTP locales. El esquema consolidado define 35 políticas, 0 políticas permisivas generales.
- `current_app_role()` es `SECURITY DEFINER`, sin parámetros, con `search_path = ''` y EXECUTE restringido a `authenticated` (sin `PUBLIC` ni `anon`).
- La Edge Function valida el JWT, exige rol Admin y usa la clave secreta solo en el servidor.
- Las claves nuevas `sb_secret_*` se envían solo en `apikey`, no en `Authorization: Bearer`.
- No hay archivos de entorno versionados. `.env` está ignorado y no se versionó nunca (`git log --all -- .env` vacío). El escaneo del historial completo realizado el 2026-12-14 (35 commits; no se repitió el 2026-12-15) no encontró JWT, `sb_secret_*` ni `sbp_*`.
- El bundle de producción no contiene `service_role`, `SUPABASE_SECRET` ni JWT. La única aparición de `sb_secret_` es el literal de 10 caracteres que usa `supabase-js` para detectar ese tipo de clave.
- `npm audit` no reporta vulnerabilidades conocidas (399 dependencias).
- El último Admin está protegido por la Edge Function y por un trigger transaccional.
- React escapa el contenido por defecto; no se encontró `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` ni `window.open` en `src/`. El único enlace externo nuevo es el de WhatsApp en `/pedido/:id`: `target="_blank"` con `rel="noopener noreferrer"` y URL `wa.me` construida solo con los dígitos del teléfono E.164 validado.
- Los formularios y las RPC no concatenan SQL: PostgREST parametriza filtros y argumentos.
- El despliegue usa `permissions: contents: read` y un grupo de `concurrency` que impide despliegues simultáneos.

Debilidades y riesgos principales (detalle en [`mejoras.md`](./mejoras.md)):

- El estado remoto de migraciones, RLS, privilegios y Edge Function **no se verificó**.
- Los privilegios de `service_role` sobre `public.users` son manuales y no reproducibles con las migraciones.
- CORS comodín en `admin-users` y ausencia de `Cache-Control: no-store`.
- Sin CSP ni cabeceras de seguridad, ni en el repositorio ni en la configuración de Cloudflare (`public/_headers` no existe).
- Sin manejo global de sesión expirada ni recuperación de contraseña.
- Sin auditoría de acciones administrativas.
- Posible acceso residual con un JWT vigente tras deshabilitar o banear una cuenta, hasta su expiración.
- Sin pruebas de frontend ni E2E; el pipeline no ejecuta pruebas ni `npm audit`, y el paso de TypeScript del workflow es un no-op (`typecheck` no existe en `package.json`).
- Las acciones del workflow usan etiquetas mayores mutables (`@v6`, `@v7`, `@v4`) en lugar de SHA fijos, incluida la acción que recibe `CLOUDFLARE_API_TOKEN`.
- El workflow de despliegue todavía no está en `main`, por lo que el despliegue automático no está activo en la práctica.
- Bundle único de 1.131,03 kB (gzip 308,97 kB) y CSS 71,29 kB (gzip 11,87 kB), sin code splitting ni `React.lazy` (medición 2026-12-16).
- La sesión se persiste en el almacenamiento del navegador (comportamiento por defecto de `supabase-js`); sin una CSP estricta, un XSS podría leerla. No se encontró un XSS explotable.
- Hallazgos nuevos de la auditoría 2026-12-14, todos de prioridad baja o informativos: PERF-07 a PERF-09, DB-12 a DB-14, VAL-07, PED-10 a PED-12, UX-08, ARCH-16 y SEC-12. Detalle en [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) §10 y en `mejoras.md` §27.
- Hallazgos nuevos de la revisión 2026-12-15: `13_pedido_entregado_pagos.test.sql` falla en el montaje (TEST-07), el cambio de estado de una línea reenvía todos los pagos como `update` (PED-13), «Ver pedido» abre la ruta protegida desde el QR (PED-15), además de PED-14, PERF-10 y UX-09. **Actualización 2026-12-16:** las notas del taller ya persisten en `public.notas` (migración `20261215000200`, PED-16 resuelto), el listado incorpora el filtro «Todos» (migración `20261216000000`) y el esquema final está consolidado en `supabase/schema/` (sin `README.md`). El mismo 2026-12-16 se implementó el Dashboard financiero mensual, sus correcciones de pagos/cuentas por cobrar/historial y los scripts demo manuales `dashboard_demo_seed.sql`/`dashboard_demo_cleanup.sql` (no ejecutados). Detalle en `mejoras.md` §29, §30 y §31 y `AUDITORIA_TECNICA.md` §16 y §17.

### Evidencia local de RLS y planificación

`EXPLAIN` sobre `public.tallas` con `role = authenticated` muestra la política como `Filter: current_app_role() = ANY ('{admin,manager,user}')`, es decir, dentro del filtro de filas. En una consulta directa sin RLS la función se evalúa como `One-Time Filter`. Con catálogos pequeños el coste es irrelevante; si el volumen crece, conviene medirlo antes de cambiar el diseño (DB-09 y PERF-06).

## 14. Variables de entorno

Solo se documentan nombres y finalidad. **No se incluyen valores reales.**

### Frontend (archivo local `.env`, ignorado por Git)

Vite carga `.env`, `.env.local` y variantes según el modo. En este repositorio solo se usa un archivo local (`*.local` y `.env` están ignorados); **no existe `.env.example`**.

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

| Variable | Uso | Pública | Momento |
|---|---|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto de Supabase; el cliente la usa para Auth, PostgREST y Edge Functions | Sí | Build (se incrusta en el bundle) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publicable; es la única clave que puede llegar al navegador | Sí | Build (se incrusta en el bundle) |

Nunca debe usarse `service_role`, `sb_secret_*` ni ninguna clave privilegiada en variables `VITE_*`. Cualquier variable `VITE_*` acaba en el bundle: tratarla siempre como pública.

### Edge Function `admin-users`

| Variable | Uso | Pública | Momento |
|---|---|---|---|
| `SUPABASE_URL` | URL del proyecto | No | Ejecución (servidor) |
| `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY` | Clave publicable para validar el JWT | Sí (pero solo en servidor) | Ejecución (servidor) |
| `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta del servidor | **No** | Ejecución (servidor) |

Las claves secretas solo existen en el entorno de la Edge Function. Si faltan, la función responde `misconfigured` sin exponer valores.

### GitHub Actions (nombres de secretos)

| Secreto | Uso |
|---|---|
| `VITE_SUPABASE_URL` | Se inyecta en el build |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Se inyecta en el build |
| `CLOUDFLARE_API_TOKEN` | Autenticación de Wrangler para desplegar |
| `CLOUDFLARE_ACCOUNT_ID` | Cuenta de Cloudflare de destino |

Los dos primeros son valores publicables (acaban en el bundle); los dos últimos son credenciales privadas y deben permanecer como secretos. En el workflow actual los cuatro se leen de `secrets`, aunque el mensaje de error los denomine «repository variable».

### Scripts de integración local

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | Debe apuntar a `127.0.0.1:54321`, `localhost` o `::1` |
| `SUPABASE_ANON_KEY` | Clave publicable local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio local |
| `PRISMAR_LOCAL_ADMIN_PASSWORD` | Opcional; contraseña del Admin local de pruebas |

Los scripts rechazan cualquier host remoto y no imprimen tokens ni contraseñas.

### Buenas prácticas

- No versionar `.env`, `.env.local` ni archivos equivalentes.
- No copiar credenciales de producción al entorno local.
- No imprimir claves en logs, capturas o documentación.
- Ampliar `.gitignore` para cubrir `.env.*` genéricos (hoy solo cubre `.env` y `*.local`).
- Rotar cualquier credencial que se haya compartido fuera de su almacén previsto, aunque se elimine del archivo.

## 15. Instalación y ejecución local

### Requisitos

- Node.js 22.x (verificado en esta auditoría con v22.22.3); `package.json` no declara `engines`.
- npm 10.x (verificado con 10.9.8).
- Docker para el stack local de Supabase (stack activo verificado el 2026-12-12).
- Supabase CLI 3.6.0 (declarada como devDependency).
- Un proyecto de Supabase con Email habilitado y registro público deshabilitado para el entorno remoto.

### Pasos

1. Clonar el repositorio y entrar en la carpeta del proyecto.
2. Instalar dependencias con `npm ci` (el repositorio incluye `package-lock.json`).
3. Crear un `.env` con los nombres de la sección 14 y los valores del stack local. No versionar ese archivo.
4. Arrancar Supabase local: `npx supabase start`.
5. Aplicar las migraciones en local: `npx supabase db reset --local`. **Este comando borra y recrea la base de datos local**, no la remota.
6. Arrancar la SPA: `npm run dev`.
7. Ejecutar las validaciones: `npm run lint`, `npx tsc -b`, `npm run build` y los scripts de la sección 16.

No existe un script `typecheck` ni `test`. Las pruebas HTTP se niegan a ejecutarse contra un host remoto.

### Entorno local actual

`supabase/config.toml` define:

- API en `127.0.0.1:54321` y PostgreSQL en `127.0.0.1:54322`.
- Studio en `127.0.0.1:54323` y Mailpit en `127.0.0.1:54324`.
- `enable_signup = false`, confirmaciones de correo activas y `jwt_expiry = 3600`.
- `verify_jwt = true` para `admin-users`.
- Storage, Realtime, Analytics y seed deshabilitados.
- `max_rows = 1000` en PostgREST.

Este archivo **no modifica** el proyecto remoto.

## 16. Comandos y pruebas

### Scripts disponibles

| Script | Comando | Uso |
|---|---|---|
| `npm run dev` | `vite` | Desarrollo |
| `npm run build` | `tsc -b && vite build` | Typecheck y build |
| `npm run lint` | `eslint .` | Lint |
| `npm run preview` | `vite preview` | Servir el build |
| `npm run test:db` | `supabase test db` | Pruebas pgTAP; requiere Supabase local |
| `npm run test:functions:local` | `node supabase/tests/edge/admin-users.local.mjs` | Integración local de `admin-users` |
| `npm run test:catalogs:local` | `node supabase/tests/edge/catalogs-rls.local.mjs` | RLS, orden y normalización de Tallas/Empresas y límite de medidas de Tipos de prenda |
| `npm run test:productos:local` | `node supabase/tests/edge/productos-rls.local.mjs` | RPC, RLS, invariantes y triggers de Productos |
| `npm run test:pedidos:local` | `node supabase/tests/edge/pedidos-rls.local.mjs` | RPC, RLS, numeración, concurrencia, búsqueda, independencia histórica, medidas vacías y nombre en MAYÚSCULAS de Pedidos |
| `npm run test:cuentas-pagos:local` | `node supabase/tests/edge/cuentas-pagos-rls.local.mjs` | Normalización, validaciones, EFECTIVO, orden, RLS, reglas financieras, eliminación física de pagos y permisos de Cuentas Bancarias y Pagos |

### Resultados verificados (actualizado 2026-12-16)

| Comprobación | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | **Correcto**, sin errores (2026-12-16, tras la corrección del Dashboard) |
| Typecheck | `npx tsc -b` | **Correcto** (2026-12-16, tras la corrección del Dashboard) |
| Build | `npm run build` | **Correcto** (2026-12-16); 3542 módulos; JS 1.131,03 kB (gzip 308,97 kB); CSS 71,29 kB (gzip 11,87 kB); aviso de chunk >500 kB; **sin sourcemaps** |
| Comprobaciones de cálculo del Dashboard | script temporal Node/esbuild | **11/11 OK** (2026-12-16): pagos por `fecha_pago`, variación de pagos, cuentas por cobrar con saldos de meses anteriores, exclusión de pedidos posteriores y pagos por cuenta |
| Detector de Impeccable | `impeccable detect <archivos>` | Sin hallazgos en los archivos tocados del Dashboard (2026-12-16; reglas regex, sin reglas que requieren página renderizada) |
| pgTAP | `npm run test:db` | **No re-ejecutado el 2026-12-16**. Última ejecución registrada (2026-12-15): **723/723 PASS en 12 archivos**; `13_pedido_entregado_pagos.test.sql` **FAIL** en el montaje (`23514` en `cuentas_bancarias_normal_datos_check`, 0/35 aserciones). Existe además `14_notas_pedido.test.sql` (50 aserciones) |
| Esquema consolidado | ejecución de `supabase/schema/*.sql` en orden sobre PostgreSQL 17 temporal | **12/12 archivos sin errores** (2026-12-16): 11 tablas, 35 políticas, 65 funciones, 33 triggers, 35 índices y EFECTIVO presente |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** (última ejecución: 2026-12-14) |
| Integración Tallas/Empresas/Tipos de prenda | `npm run test:catalogs:local` | **42/42 PASS** (última ejecución: 2026-12-14) |
| Integración Productos | `npm run test:productos:local` | **37/37 PASS** (última ejecución: 2026-12-14) |
| Integración Pedidos | `npm run test:pedidos:local` | **72/72 PASS** (última ejecución: 2026-12-14) |
| Integración Cuentas Bancarias y Pagos | `npm run test:cuentas-pagos:local` | **62/62 PASS** (última ejecución: 2026-12-14) |
| Dependencias | `npm audit` | **0 vulnerabilidades** (2026-12-15) |
| RLS y privilegios del esquema consolidado | `pg_policies`, `information_schema.role_table_grants`, `pg_proc`, `pg_class` sobre la base temporal | 35 políticas; RLS en 11 tablas sin `FORCE`; `anon` sin privilegios; Pedidos, Pagos y Notas solo `SELECT` para `authenticated` (2026-12-16) |
| Snippets manuales | `supabase/snippets/20261214_recrear_cuenta_efectivo.sql`, `dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql` | 3 scripts manuales independientes (fuera del pipeline). EFECTIVO conserva su finalidad; seed/cleanup del Dashboard quedaron generados pero **no ejecutados** contra Supabase |
| Plan RLS | `EXPLAIN` con `role = authenticated` | La política aparece como `Filter` sobre la tabla; `current_app_role()` no se relee fuera del plan |
| Contenido del bundle | búsqueda de `service_role`, `SUPABASE_SECRET`, JWT en `dist/assets/*.js` | Sin claves; `sb_secret_` aparece solo como literal de detección de `supabase-js` (revisado 2026-12-14) |
| Historial de secretos | `git log --all` con patrones de JWT, `sb_secret_*` y `sbp_*` | Sin coincidencias en 35 commits (revisado 2026-12-14) |
| Prueba visual de la interfaz | `impeccable shot` | Fixtures con el CSS real de Pedidos y Dashboard en 1440, 768, 390 y 320 px (skeleton, selector, modal, tarjetas, gráfico, panel financiero, filtros y badges); vista `/pedido/:id` y app autenticada no capturadas |
| Prueba HTTP por rol para Tipos de prenda | — | No existe una matriz completa; la integración de catálogos cubre el límite de medidas y la matriz se complementa con pgTAP |
| Prueba física de impresión térmica | Prueba manual en dispositivos (2026-12-14) | Google Chrome: laptop Windows, laptop Windows 10 (tras actualizar Chrome), tablet Android y teléfono Android **funcionando**; entorno Apple probado con Chrome, Safari y Brave: incompatibilidad indicada por el navegador; Edge, Firefox y otros dispositivos no probados |

Los scripts de integración crean cuentas temporales y las eliminan al final. Conservan un Admin local (`rbac-local-admin@prismar.test`). No se ejecutaron contra el proyecto remoto. El 2026-12-15 no se re-ejecutaron porque requieren `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` del entorno local (no presentes en la sesión y no leídos de `.env` por restricción de la auditoría) y el runtime de Edge estaba detenido.

El **2026-12-15** se re-ejecutaron lint, `tsc -b`, build, `npm audit` (0 vulnerabilidades) y pgTAP contra el stack local. El **2026-12-16**, durante la implementación y corrección del Dashboard, se ejecutaron lint, `tsc -b` y build (métricas en la tabla superior), además de comprobaciones Node de sus cálculos, el detector de Impeccable y capturas con fixture; no se re-ejecutaron pgTAP, `npm audit` ni las integraciones HTTP. El detalle histórico está en [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) §16 y §17.

## 17. Configuración necesaria de Supabase

### Entorno local

- `npx supabase start`.
- `npx supabase db reset --local` aplica las **15 migraciones** de `supabase/migrations/` en orden.
- `npx supabase migration up --local` aplica solo las pendientes según `supabase_migrations.schema_migrations`. Las migraciones existentes están aplicadas en la base de datos según el contexto del proyecto; el esquema final consolidado está en `supabase/schema/` y no lo aplica el CLI.
- Las pruebas pgTAP y las integraciones HTTP se ejecutan contra `127.0.0.1:54321/54322`.

### Proyecto remoto

Requisitos que deben confirmarse **en el panel del proyecto remoto**, no en el repositorio:

1. Email habilitado en Auth.
2. Registro público deshabilitado (`disable_signup: true`).
3. Migraciones aplicadas o esquema consolidado instalado con autorización.
4. `public.users`, `public.tallas`, `public.empresas`, `public.tipo_prenda`, `public.productos`, `public.producto_variantes`, `public.pedidos`, `public.pedido_items`, `public.cuentas_bancarias`, `public.pagos` y `public.notas` con sus políticas, triggers y RPC.
5. Privilegios de `service_role` sobre `public.users` documentados y verificados.
6. Edge Function `admin-users` desplegada con la versión revisada y `verify_jwt` activo.
7. Bootstrap manual del primer Admin.

**No se ejecutó ningún comando contra el proyecto remoto en esta auditoría.** No se usó `supabase link`, `supabase db push`, `supabase migration up --linked`, `supabase functions deploy` ni SQL remoto.

### Contraste con el inventario de producción (Dashboard de Supabase, 2026-12-14; histórico)

El contraste original se realizó con los archivos SQL que existían en `supabase/migrations/` al 2026-12-14. El repositorio tiene ahora **15 migraciones** y **11 tablas** en `public` (incluye `public.notas`), por lo que las cifras siguientes son **históricas** y no reflejan las migraciones posteriores (`20261215000000` a `20261216000000`):

| Aspecto | Migraciones locales | Inventario de producción | Resultado |
|---|---|---|---|
| Tablas de `public` | 10 tablas | 10 tablas | Nombres y número de columnas coincidentes: `cuentas_bancarias` (13), `empresas` (4), `pagos` (9), `pedido_items` (11), `pedidos` (10), `producto_variantes` (7), `productos` (7), `tallas` (4), `tipo_prenda` (5) y `users` (7) |
| Funciones de `public` | 59 funciones | 59 funciones | Nombres coincidentes; las seis funciones `SECURITY DEFINER` del inventario (`create_pedido_with_items`, `current_app_role`, `delete_pedido`, `enforce_last_admin`, `set_pedido_activo`, `update_pedido_with_items`) coinciden con las declaradas así en las migraciones |
| Índices | 33 índices (incluidos PK, `UNIQUE` y el índice parcial `cuentas_bancarias_efectivo_unique`) | 33 índices | Nombres, tablas y columnas coincidentes |
| Triggers y restricciones | 26 triggers normales y 6 constraint triggers; políticas RLS y restricciones definidas en SQL | El inventario lista funciones de trigger, no triggers ni políticas | Las funciones de trigger del inventario coinciden por nombre; la correspondencia de triggers individuales, restricciones y FK no puede demostrarse con el inventario |
| RLS | 34 políticas para `authenticated`; RLS habilitado en las 10 tablas | No disponible en el inventario | **No verificable** contra producción |
| Historial de migraciones | 11 archivos locales en orden cronológico | 101 filas en `realtime.schema_migrations` y 82 en `storage.migrations` | Esquemas administrados por Supabase; **no** representan migraciones de PRISMAR SUITE. No se dispone del historial de migraciones propio de producción |

Observaciones del contraste:

- La secuencia local (`20261212000000` a `20261214000100` al momento de ese inventario) es cronológicamente coherente; las redefiniciones de funciones y la retirada de firmas antiguas en `20261214000100_eliminar_anulacion_pagos.sql` y `20261213000700_pedido_items_cantidad.sql` corresponden a evolución incremental, no a migraciones duplicadas. Después se añadieron `20261215000000_pedido_entregado_independiente.sql` y `20261215000100_pedido_entregado_pagos.sql`, no cubiertas por el inventario del 2026-12-14.
- La coincidencia de nombres, conteos de columnas, índices y funciones indica **consistencia estructural aparente** con el inventario de producción, pero no demuestra que las migraciones estén aplicadas ni que las definiciones SQL completas sean idénticas: el Dashboard no es una exportación del esquema y no muestra cuerpos de funciones, firmas completas, triggers, restricciones, FK, políticas RLS, privilegios ni `search_path`.
- El inventario estima datos en producción: `empresas` 6, `tallas` 14, `tipo_prenda` 6, `productos` 6, `producto_variantes` 22, `pedidos` 4, `pedido_items` 4, `pagos` 4, `cuentas_bancarias` 2 y `users` 3 filas. Realtime está deshabilitado en todas las tablas de `public`.
- No se modificó ni sincronizó nada en producción durante esta revisión.

## 18. Organización SQL, reconstrucción y aplicación manual

La carpeta `supabase/` separa tres responsabilidades distintas:

| Carpeta | Rol | Se ejecuta automáticamente |
|---|---|---|
| `supabase/migrations/` | Historial inmutable de las **15 migraciones** aplicadas por Supabase CLI | Sí (`db push`, `migration up`, `db reset`) |
| `supabase/schema/` | **Esquema final consolidado**: 12 archivos numerados (un archivo por tabla más las RPC que cruzan tablas); su antiguo `README.md` fue eliminado en el commit del Dashboard | No |
| `supabase/snippets/` | **3 scripts manuales independientes**: `20261214_recrear_cuenta_efectivo.sql` y los scripts demo `dashboard_demo_seed.sql` / `dashboard_demo_cleanup.sql` | No |

### Historial de migraciones (compatibilidad con Supabase CLI)

`supabase migration list`, `supabase db push`, `supabase migration up` y `supabase db reset` comparan los nombres de archivo de `supabase/migrations/` con la tabla `supabase_migrations.schema_migrations` de la base. Las migraciones existentes ya están aplicadas; por eso **no se renombraron, editaron ni eliminaron**. Añadir un archivo consolidado nuevo a `migrations/` haría que `db push` intentara aplicarlo sobre una base que ya contiene los objetos y que `db reset` siguiera ejecutando el historial anterior.

Migraciones conservadas, en orden cronológico:

| Migración | Contenido |
|---|---|
| `20261212000000_create_users_rbac.sql` | `public.users`, `current_app_role()`, último Admin y RLS |
| `20261213000000_create_tallas_secure.sql` | Tallas, normalización, orden y RLS |
| `20261213000100_create_empresas_secure.sql` | Empresas, normalización, orden y RLS |
| `20261213000200_create_tipos_prenda_secure.sql` | Tipos de prenda, `medidas`, orden y RLS |
| `20261213000300_create_productos_secure.sql` | Productos, variantes, invariantes, RPC y RLS |
| `20261213000400_limit_tipo_prenda_medidas.sql` | Límite de 10 medidas en `tipo_prenda` |
| `20261213000500_create_pedidos_secure.sql` | Pedidos, líneas históricas, RPC y RLS |
| `20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql` | Nombre del cliente en MAYÚSCULAS y medidas vacías |
| `20261213000700_pedido_items_cantidad.sql` | `pedido_items.cantidad` y totales `precio × cantidad` |
| `20261214000000_create_cuentas_bancarias_pagos.sql` | Cuentas bancarias, EFECTIVO, pagos, RPC y RLS |
| `20261214000100_eliminar_anulacion_pagos.sql` | Retiro de la anulación y eliminación física de pagos |
| `20261215000000_pedido_entregado_independiente.sql` | Entrega global independiente (`set_pedido_entregado`) |
| `20261215000100_pedido_entregado_pagos.sql` | `update_pedido_pagos` para pedidos entregados |
| `20261215000200_create_notas_pedido.sql` | `public.notas`, RPC y RLS |
| `20261216000000_pedidos_filtro_todos.sql` | Categoría «Todos» en `list_pedidos` |

### Esquema final consolidado (`supabase/schema/`)

Es la referencia para consultar o reconstruir el esquema final sin leer 15 migraciones incrementales. Cada archivo contiene la definición definitiva (no el historial de cambios) y está envuelto en `begin; ... commit;`:

| Archivo | Contenido |
|---|---|
| `01_users.sql` | `public.users`, `current_app_role()`, último Admin y RLS |
| `02_tallas.sql` | Tabla `public.tallas` completa |
| `03_empresas.sql` | Tabla `public.empresas` completa |
| `04_tipo_prenda.sql` | Tabla `public.tipo_prenda` con límite de 10 medidas |
| `05_productos.sql` | Tabla `public.productos` |
| `06_producto_variantes.sql` | `public.producto_variantes`, invariantes, RPC y RLS |
| `07_pedidos.sql` | Tabla `public.pedidos`, triggers, RPC de pedidos y RLS |
| `08_pedido_items.sql` | Tabla `public.pedido_items`, medidas, cantidad y RLS |
| `09_cuentas_bancarias.sql` | Tabla `public.cuentas_bancarias`, EFECTIVO, orden y RLS |
| `10_pagos.sql` | Tabla `public.pagos`, integridad, `update_pedido_pagos` y RLS |
| `11_notas.sql` | Tabla `public.notas`, RPC y RLS |
| `12_rpc_pedidos_pagos.sql` | Payloads y RPC transaccionales que cruzan Pedidos y Pagos |

La validación local del 2026-12-16 ejecutó los 12 archivos en orden sobre una base PostgreSQL 17 temporal con un esquema `auth` mínimo y sin errores: 11 tablas, 35 políticas, 65 funciones, 33 triggers, 35 índices y la fila EFECTIVO presente.

### Cómo consultar, reconstruir y migrar

1. **Consultar el esquema final:** leer los archivos numerados de `supabase/schema/`; cada cabecera indica qué migraciones consolida. El `README.md` que acompañaba a esa carpeta ya no existe.
2. **Reconstruir una base local con Supabase CLI:** `npx supabase db reset --local` aplica `supabase/migrations/` en orden. No usar `schema/` como migraciones.
3. **Instalar en una base Supabase nueva sin el CLI:** ejecutar `supabase/schema/*.sql` en orden ascendente con el esquema `auth` y los roles de Supabase disponibles; después aplicar los `GRANT` manuales de `service_role` sobre `public.users` descritos en §9 y aprovisionar el primer Admin.
4. **Migrar una base existente:** aplicar la migración pendiente con autorización explícita o, si se parte de una instalación incompleta, revisar primero el esquema consolidado. No renombrar migraciones aplicadas ni reejecutar las históricas.
5. **Nunca** ejecutar este procedimiento directamente contra producción sin copia de seguridad, revisión previa y autorización.

### Snippets manuales

Los archivos de `supabase/snippets/` son scripts manuales para el SQL Editor de Supabase, fuera del pipeline de despliegue y sin ejecución automática.

- **`20261214_recrear_cuenta_efectivo.sql`:** recupera manualmente la fila especial `EFECTIVO` si desapareció de `public.cuentas_bancarias`. No duplica EFECTIVO si ya existe, no modifica otras cuentas ni pagos, no asigna `"order"` manualmente (lo calcula el trigger) y verifica el resultado antes de confirmar. El estado inicial de EFECTIVO también está incluido en `supabase/schema/09_cuentas_bancarias.sql`.
- **`dashboard_demo_seed.sql`:** inserta 50 pedidos de demostración (septiembre 11, octubre 14, noviembre 10 y diciembre 15 de 2026; diciembre sin fechas posteriores al 16-12-2026), sus líneas copiadas del catálogo activo real (productos, variantes, tallas y precios; empresa y tipo de prenda reales cuando existen) y 65 pagos repartidos entre las cuentas bancarias activas reales (incluida EFECTIVO si está activa). Incluye escenarios completos, parciales y sin pago, con pagos en meses posteriores al pedido. Usa UUID deterministas reservados (`d3a00000-` pedidos, `d3a00001-` líneas y `d3a00002-` pagos), transacción única, validaciones previas de esquema/catálogo/cuentas y aborta si los identificadores reservados ya existen. Requiere al menos 2 productos activos y 3 variantes con precio mayor que 0, y al menos una cuenta activa; no crea catálogos ni cuentas. La secuencia de `numero_pedido` avanza 50 posiciones (no se revierte al limpiar) y, debido al trigger que sobrescribe `created_at` en `INSERT`, el script corrige la fecha histórica de cada pedido de prueba.
- **`dashboard_demo_cleanup.sql`:** elimina exclusivamente los registros identificados por los UUID/prefijos reservados: valida que no haya líneas, pagos ni notas ajenas bajo esos pedidos, usa la marca transaccional `prismar.autoriza_borrado_pedido` y borra en orden pagos → líneas → pedidos. Es transaccional e idempotente, muestra el resumen de eliminados y no toca catálogos ni datos reales.

Estos dos scripts de demo se entregaron para revisión y ejecución manual; **no se ejecutaron en Supabase ni en PostgreSQL** desde este entorno. No modifican el esquema ni crean tablas, RPC, triggers, índices o políticas.

## 19. Despliegue e infraestructura (Cloudflare Workers y GitHub Actions)

### Hosting: Cloudflare Workers (assets estáticos)

Configuración versionada en `wrangler.jsonc`:

```jsonc
{
  "name": "prismar-suite",
  "compatibility_date": "2026-12-12",
  "assets": {
    "directory": "./dist/",
    "not_found_handling": "single-page-application"
  }
}
```

Hechos verificados:

- El Worker se llama `prismar-suite` y **solo sirve assets**: no hay script de Worker, bindings, KV, R2 ni Durable Objects.
- `assets.directory` coincide con la salida real de Vite (`dist/`, comprobado tras `npm run build`).
- `not_found_handling: "single-page-application"` resuelve el requisito de `BrowserRouter` (recarga y enlaces profundos devuelven la SPA).
- El contenido publicado son `index.html`, `assets/index-*.js`, `assets/index-*.css`, `favicon.svg` e `icons.svg`. **No incluye** `.env`, `supabase/`, `node_modules/`, documentación ni sourcemaps.
- `wrangler.jsonc` no contiene secretos ni variables de entorno.
- No hay ningún dominio personalizado declarado en el repositorio. Si existe, se configuró desde el panel de Cloudflare y **no se verificó**.

Según la documentación oficial de Cloudflare (Static Assets · Headers, actualizada el 2026-11-12), los assets se sirven con `Cache-Control: public, max-age=0, must-revalidate` y `ETag` por defecto, y es posible sobrescribir o añadir cabeceras con un archivo `_headers` en el directorio de assets.

- **No existe `public/_headers`**, por lo que no se aplica ninguna cabecera de seguridad (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`).
- Al publicarse desde `public/`, un archivo `_headers` se copiaría a `dist/` en cada build. Conviene verificar en el entorno desplegado que las cabeceras se aplican también a la respuesta del fallback SPA.
- Los archivos de `/assets/` llevan hash de contenido, por lo que pueden cachearse de forma agresiva con `_headers`; hoy se revalidan en cada carga.

### Despliegue automatizado: GitHub Actions

Archivo `.github/workflows/deploy-cloudflare.yml`:

| Elemento | Valor |
|---|---|
| Nombre | `Deploy PRISMAR SUITE to Cloudflare Workers` |
| Eventos | `push` a `main` y `workflow_dispatch` |
| Permisos | `contents: read` |
| Concurrencia | `prismar-suite-production`, `cancel-in-progress: false` |
| Runner y timeout | `ubuntu-latest`, 20 minutos |
| Pasos | `actions/checkout@v6` → `actions/setup-node@v7` (Node 22, caché npm) → `npm ci` → `npm run lint` → `npm run typecheck --if-present` → verificación de `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` → `npm run build` → `cloudflare/wrangler-action@v4` con `wranglerVersion: 4.173.1` y `command: deploy` |
| Secretos usados | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |

Estado real y limitaciones del pipeline (verificado el 2026-12-12):

1. **El workflow no está en `main`.** `git ls-tree main .github/workflows/` está vacío y `main` está 30 commits por detrás de `development`. Mientras no se fusione, **ningún push a `main` ejecuta este workflow**.
2. **El paso de TypeScript no hace nada:** `package.json` no define `typecheck`, y `--if-present` convierte el paso en un no-op. La comprobación real ocurre en `npm run build` (`tsc -b && vite build`), que sí bloquea el despliegue si falla.
3. **No se ejecutan pruebas ni `npm audit`.** Un error de lint o de compilación impide desplegar; un fallo funcional cubierto por pgTAP o por las integraciones locales, no.
4. **No hay validación previa en pull requests** ni workflow de CI independiente: el único workflow es el de despliegue y solo reacciona a `main`.
5. **Acciones fijadas por etiqueta mayor mutable** (`@v6`, `@v7`, `@v4`) en lugar de SHA completo. La acción que recibe `CLOUDFLARE_API_TOKEN` es de terceros, por lo que es la de mayor riesgo de cadena de suministro.
6. **Sin GitHub Environment ni aprobación manual:** cualquier push a `main` o ejecución manual despliega a producción.
7. **Sin trazabilidad explícita del despliegue:** el workflow no registra el SHA desplegado ni una versión del Worker (`wrangler versions`). El historial queda en los logs del run y en el panel de Cloudflare, que **no se verificó**.
8. **La Edge Function `admin-users` no se despliega desde el pipeline.** Su publicación sigue siendo manual con Supabase CLI (`supabase functions deploy`), fuera del alcance de este repositorio.

### Requisitos para el primer despliegue automatizado

1. Fusionar `development` en `main` (30 commits) para que el workflow y `wrangler.jsonc` lleguen a la rama que dispara el despliegue.
2. Configurar los cuatro secretos indicados en la sección 14.
3. Confirmar que `VITE_SUPABASE_*` apuntan al proyecto de Supabase correcto: **se incrustan en el bundle**.
4. Revisar el nombre del Worker (`prismar-suite`) para no sobrescribir otro Worker existente.
5. Ejecutar el workflow y revisar el resultado del paso `wrangler deploy`.
6. Validar la URL publicada: `curl -I` para cabeceras, recarga de una ruta interna (`/tallas`) y login.
7. Definir el procedimiento de rollback (Cloudflare permite gestionar versiones del Worker, pero la estrategia no está documentada en el repositorio).

Otros puntos de infraestructura:

- No hay separación formal de entornos (desarrollo, pruebas, producción): un único Worker y un único proyecto de Supabase configurado a mano.
- `.wrangler/tmp` es estado local del CLI, vacío y no versionado.
- **No se ejecutó ningún despliegue en esta auditoría.** No se usó `wrangler deploy` ni se modificó la cuenta de Cloudflare.

## 20. Limitaciones actuales

### Verificación y despliegue

- El estado remoto de Supabase **no se verificó con acceso directo**: el inventario del Dashboard (2026-12-14) muestra coincidencia estructural aparente de tablas, funciones, índices y funciones de trigger con las migraciones locales, pero no demuestra qué migraciones están aplicadas ni compara definiciones completas, políticas RLS, privilegios SQL, configuración de Auth, Storage ni la versión desplegada de `admin-users`.
- Las migraciones y la Edge Function están validadas en local; el inventario confirma la presencia de `admin-users` en producción (4 despliegues, última actualización observada hace 3 días), pero no que la versión activa coincida con el código local.
- El cambio manual de permisos de `service_role` no está registrado en una migración reproducible.
- La prueba visual de Cuentas Bancarias, Pagos y modales se realizó con fixtures del CSS compilado en 1440, 768 y 390 px; no se capturó la aplicación autenticada contra el stack real.
- La integración HTTP de Cuentas y Pagos crea pedidos y cuentas con pagos que, por `ON DELETE RESTRICT`, no pueden eliminarse con la API pública; el script los conserva como historial local y elimina el resto de datos temporales.
- No se realizó una prueba visual completa del módulo Productos (escritorio, tablet y móvil).
- No existe prueba HTTP por rol para Tipos de prenda; su matriz se valida con pgTAP.

### Autenticación y cuentas

- Sin recuperación de contraseña ni cambio de contraseña por el propio usuario.
- Sin MFA ni política de contraseñas verificada en la aplicación.
- Sin auditoría de altas, bajas, cambios de rol o restablecimientos de contraseña.
- Posible acceso con un JWT vigente tras deshabilitar o banear una cuenta hasta que el token expire.
- El correo de `public.users` puede desincronizarse si se cambia fuera de la Edge Function.

### Seguridad y operación

- CORS comodín en `admin-users`.
- Sin CSP ni cabeceras de seguridad: no existen en el repositorio y no se configuró `public/_headers` en Cloudflare.
- Los privilegios por defecto de `PUBLIC` no se revocan para `tipo_prenda_medidas_canonical` (verificado en `pg_proc`).
- Las funciones trigger `enforce_last_admin` y `set_users_updated_at` conservan EXECUTE por defecto para `PUBLIC`/`anon` (verificado en `pg_proc`); se recomienda revocarlo.
- Sin pruebas de frontend ni E2E. El pipeline no ejecuta pruebas ni `npm audit`, y el paso `typecheck` es un no-op.
- Pedidos: la vista de detalle `/pedido/:id` existe y está protegida por rol; no se capturó visualmente ni tiene pruebas E2E. La búsqueda tiene debounce de 300 ms y el listado usa TanStack Query con claves por usuario y filtros.
- Pedidos: las notas del taller se persisten en `public.notas` (máximo 10 por pedido) mediante RPC; no hay historial de versiones ni adjuntos.
- Pedidos: el QR del ticket apunta a `/pedido/{uuid}` con un dominio fijo en `TICKET_QR_BASE_URL`; el enlace requiere sesión Admin/Manager y no es una vista pública para clientes.
- Pedidos: el test `13_pedido_entregado_pagos.test.sql` falla en su montaje (TEST-07) por un `INSERT` inválido en `cuentas_bancarias`; el esquema consolidado incluye `update_pedido_pagos` y la entrega independiente en `supabase/schema/`.
- Pedidos: la secuencia avanza aunque una transacción falle o un pedido se elimine; los huecos son intencionales y no se corrigen con `setval` ni reinicios.
- Pedidos: los productos de un pedido no descuentan stock ni generan movimientos de inventario.
- El workflow de despliegue no está en `main`, no valida pull requests y no usa GitHub Environments ni aprobación manual.
- Acciones del workflow referenciadas por etiqueta mayor mutable, incluida la que recibe `CLOUDFLARE_API_TOKEN`.
- Sin rate limiting propio ni WAF verificados.
- Sin política de backups, retención o respuesta a incidentes documentada en el repositorio.
- Sin estrategia de rollback documentada para el Worker.

### Funcionalidad

- Dashboard financiero implementado; no incluye reportes adicionales, exportaciones, comprobantes ni vista pública por QR. No se probó con una sesión autenticada real ni con pruebas E2E; la verificación visual se realizó con fixture del CSS compilado.
- Los scripts manuales de datos demo del Dashboard (`dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql`) no se han ejecutado contra Supabase ni PostgreSQL; el seed avanza la secuencia de `numero_pedido` 50 posiciones y exige catálogo/cuentas activas suficientes.
- El Dashboard consulta todos los pedidos creados hasta el mes seleccionado y todos sus pagos (en bloques de 100 pedidos y paginación de 1000 filas) para calcular cuentas por cobrar; está pensado para el volumen de una PYME y no se ha medido con volúmenes grandes de producción.
- Productos, Pedidos, Cuentas Bancarias y Pagos están implementados. Los pagos no se incluyen en el ticket térmico; Pedidos conserva copias históricas y no descuenta stock; no hay inventario transaccional.
- Pedidos no tiene tabla de clientes independiente: el nombre y el teléfono se guardan en el pedido.
- La revisión visual de los módulos nuevos se realizó con fixtures del CSS compilado (1440, 768, 390 y 320 px, incluido Dashboard); no se capturó la app autenticada y no hay pruebas E2E ni de frontend.
- Impresión térmica de pedidos implementada para la MPT-II. Pruebas remotas realizadas el 2026-12-14 con Google Chrome: funcionando en laptop Windows, laptop Windows 10 (tras actualizar Chrome), tablet Android y teléfono Android. En el entorno Apple probado (Chrome, Safari y Brave) el navegador indicó incompatibilidad; Microsoft Edge, Firefox y otros dispositivos no fueron probados. Requiere contexto HTTPS y un navegador compatible con Web Serial o Web Bluetooth.
- No hay inventario ni movimientos de stock: el stock es un valor informativo por talla.
- La eliminación definitiva de un producto está reservada a Admin y no tiene papelera ni deshacer.
- No hay notificaciones por correo ni integración de Storage.
- Los pagos de un pedido entregado pueden crearse, editarse y eliminarse mediante `update_pedido_pagos` (resuelve PED-11 de `mejoras.md`); la edición general del pedido entregado sigue bloqueada.
- `/pedidos` no muestra contadores por categoría y la RPC `pedidos_resumen` no se consume (PED-10 en `mejoras.md`).

### Calidad y rendimiento

- `"order"` puede quedar desordenado o con huecos si un Admin/Manager autorizado actualiza la columna directamente por API; no hay trigger de protección en UPDATE (DB-10).
- No existe `.env.example` y, si faltan variables, `supabase.ts` lanza un error genérico que deja la aplicación en blanco.
- Bundle único de 1.131,03 kB (gzip 308,97 kB) y CSS 71,29 kB (gzip 11,87 kB); sin división por rutas ni `React.lazy`. El Dashboard añadió `dashboard.css` y la vista `/pedido/:id` su propio CSS (`pedido-detalle.css`).
- Los archivos de `/assets/` se sirven con `Cache-Control: public, max-age=0, must-revalidate`; no se aprovecha el hash del nombre para cachearlos a largo plazo.
- Catálogos y usuarios se cargan completos, sin paginación; la búsqueda es local.
- Los catálogos no tienen `updated_at`, autor de creación ni borrado lógico; `public.users` sí mantiene `updated_at`.
- El adaptador Zod–React Hook Form es propio y solo interpreta el primer segmento de la ruta de error; los arrays anidados se manejan de forma específica en Tipos de prenda.
- `tsconfig` no habilita `strict`.
- No hay Error Boundary global.
- `date-fns`, `libphonenumber-js` y `qrcode-generator` se usan en Pedidos/impresión; no hay paquetes declarados sin uso.
- `public/icons.svg` es un recurso estático sin uso; los antiguos archivos de `src/assets/` se eliminaron el 2026-12-15.
- `index.html` declara `lang="en"` y no incluye metadatos descriptivos.
- `memory-bank/` y `.clinerules/` no se versionan.
- `src/vite-env.d.ts` está ignorado por `.gitignore` y no se versiona; en un clon nuevo se pierde el tipado específico de `VITE_SUPABASE_*` (ARCH-16 en `mejoras.md`).

### Pérdida de foco en Tipos de prenda (reporte)

El código actual de `TipoPrendaFormModal.tsx` implementa medidas para evitar el remontaje de filas: usa `useFieldArray`, `key={field.id}`, no reemplaza el array mientras se escribe y normaliza cada campo con `setValueAs`/evento. **Por inspección, el patrón que provocaba la pérdida de foco está corregido**, pero no se realizó una prueba visual en navegador, por lo que el comportamiento real queda **por verificar**.

## 21. Documentación adicional

| Documento o carpeta | Contenido |
|---|---|
| [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) | Auditoría técnica integral 2026-12-14 y actualizaciones 2026-12-15 (§16) y 2026-12-16 (§17): seguridad, base de datos, consumo de Supabase, rendimiento, funcionamiento, dependencias, infraestructura, Dashboard financiero y hallazgos detallados |
| [`DESIGN.md`](./DESIGN.md) | Sistema de diseño visual real: tokens, App Shell, tablas, botones, modales, menú contextual `RowActionsMenu`, panel de pagos, Dashboard y responsive |
| [`PRODUCT.md`](./PRODUCT.md) | Comportamiento funcional: módulos, roles, Productos, Pedidos, totales, Cuentas Bancarias, EFECTIVO, Pagos, Dashboard, integridad financiera, RPC y limitaciones |
| [`mejoras.md`](./mejoras.md) | Hallazgos, severidad, estado, evidencia, riesgos, recomendaciones y pruebas pendientes |
| `supabase/migrations/*` | 15 migraciones históricas: RBAC, Tallas, Empresas, Tipos de prenda, Productos, Pedidos, Cuentas Bancarias, Pagos, entrega independiente, pagos en entregados, notas y filtro «Todos» |
| `supabase/schema/*` | Esquema final consolidado: 12 archivos SQL (uno por tabla y las RPC de Pedidos/Pagos), sin `README.md` desde el commit del Dashboard |
| `supabase/snippets/*` | 3 scripts manuales independientes: recuperación de la cuenta EFECTIVO y `dashboard_demo_seed.sql` / `dashboard_demo_cleanup.sql` para datos de prueba del Dashboard |
| `supabase/functions/admin-users/*` | Edge Function de administración de cuentas |
| `supabase/tests/database/*` | 14 archivos pgTAP: esquema, RLS, orden, protecciones, Productos, Pedidos, Cuentas Bancarias, Pagos, entrega independiente, pagos en entregados y notas |
| `supabase/tests/edge/*` | Integraciones locales de `admin-users`, catálogos, Productos, Pedidos, Cuentas Bancarias y Pagos |
| `supabase/config.toml` | Configuración local de Supabase |
| `wrangler.jsonc` | Configuración del Worker de Cloudflare (assets de `dist/` y fallback SPA) |
| `.github/workflows/deploy-cloudflare.yml` | Pipeline de lint, build y despliegue |
| `src/features/auth/*` | Sesión, perfil, roles y guardias |
| `src/features/users/*` | Módulo Gestionar usuarios |
| `src/features/tallas/*` | Módulo Tallas |
| `src/features/empresas/*` | Módulo Empresas |
| `src/features/tipos-prenda/*` | Módulo Tipos de prenda |
| `src/features/productos/*` | Módulo Productos, selectores y variantes |
| `src/features/pedidos/*` | Módulo Pedidos: listado, formulario, productos, selectores, panel y modales de pagos, vista de detalle `PedidoDetalle*` (`/pedido/:id`), API, hooks e impresión MPT-II |
| `src/features/dashboard/*` | Módulo Dashboard: página, tarjetas, gráfico, panel financiero, últimos pedidos, API, hooks y utilidades mensuales |
| `src/features/cuentas-bancarias/*` | Módulo Cuentas Bancarias: página, tabla, modales, API, hooks, esquema y opciones de bancos/tipos |
| `src/styles/pedidos.css` | Estilos del módulo Pedidos |
| `src/styles/pedido-detalle.css` | Estilos de la vista `/pedido/:id` |
| `src/styles/pedidos-pagos.css` | Panel flotante de pagos, resumen de abonos y ajustes responsive |
| `src/styles/dashboard.css` | Estilos del Dashboard: tarjetas, gráfico CSS, tooltip, panel, tabla/filtros y responsive |
| `src/styles/cuentas-bancarias.css` | Estilos de la tabla y el formulario de Cuentas Bancarias |
| `src/styles/productos.css` | Estilos del módulo Productos |
| `src/components/PasswordInput.tsx` | Campo de contraseña con visibilidad alternable |
| `memory-bank/` | Memoria técnica local, no versionada |
| `.clinerules/` | Reglas de trabajo del agente, no versionadas |

## 22. Desarrollador

Desarrollado para **PRISMAR CONFECCIONES**. Mantenimiento: equipo de desarrollo de Prismar Suite.

Última revisión documental: **2026-12-16**. Rama `development` (HEAD `955441b`), con la vista «Ver pedido», el QR real, los pagos en pedidos entregados, las notas del taller persistentes, el filtro «Todos», el Dashboard financiero mensual, sus correcciones de pagos/cuentas por cobrar/historial, los scripts manuales demo del Dashboard y el esquema SQL consolidado en `supabase/schema/`. La limpieza SQL del 2026-12-16 consolidó las 15 migraciones en 12 archivos SQL, eliminó los snippets redundantes, conservó la recuperación de EFECTIVO y validó el esquema en una base PostgreSQL 17 temporal local (11 tablas, 35 políticas, 65 funciones, 33 triggers, 35 índices y EFECTIVO); el commit del Dashboard eliminó posteriormente `supabase/schema/README.md`. La implementación y corrección del Dashboard del 2026-12-16 verificó lint, `tsc -b`, build, cálculos con Node y `impeccable detect`, con capturas de fixture; no se re-ejecutaron pgTAP, `npm audit` ni integraciones HTTP y no se probó con sesión autenticada real. La auditoría técnica histórica está en [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) (§16 y §17) y los hallazgos y su actualización en `mejoras.md` (§29, §30 y §31). No se accedió al proyecto remoto de Supabase ni a la cuenta de Cloudflare, y no se ejecutó ningún despliegue.
