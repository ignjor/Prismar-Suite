# PRISMAR SUITE · Descripción funcional del producto

Documento funcional de **Prismar Suite** al estado actual del repositorio. Describe únicamente lo implementado y verificable en código y base de datos. La identidad visual se documenta en [`DESIGN.md`](./DESIGN.md).

<!-- impeccable:product-schema 1 -->

## Platform

web

## Positioning

Aplicación web interna de **PRISMAR CONFECCIONES** que centraliza en un solo lugar los catálogos maestros, el catálogo comercial de productos con variantes por talla, los pedidos con copias históricas, el catálogo de cuentas bancarias y los pagos asociados a cada pedido. No es un ERP ni un sistema contable: registra cómo se recibió el dinero de un pedido, sin pasarelas de pago, conciliación bancaria ni documentos tributarios.

## Operating Context

- Uso interno por usuarios autenticados con roles `admin`, `manager` y `user`; la fuente de verdad del rol es `public.users.role` (nunca `user_metadata`).
- Operación diaria desde una SPA React 19 + Vite + TypeScript con Supabase (Auth, PostgreSQL, PostgREST, RLS y la Edge Function `admin-users`).
- Montos en pesos chilenos enteros (CLP); fechas de entrega y de pago según el calendario de `America/Santiago`.
- La impresión térmica del ticket de un pedido se realiza en impresora Bluetooth MPT-II.
- Publicación de assets estáticos de `dist/` en Cloudflare Workers con fallback SPA.

## Evidence on Hand

- Código y documentación versionados en el repositorio: frontend en `src/` (componentes compartidos, módulos por feature y estilos propios), esquema y RPC en `supabase/migrations/`, snippets en `supabase/snippets/`, pruebas pgTAP en `supabase/tests/` e integraciones HTTP locales.
- Documento funcional `PRODUCT.md` y sistema visual `DESIGN.md` en la raíz del repositorio.
- No existen testimonios, clientes públicos, benchmarks ni material de marketing en el repositorio; no deben fabricarse.

## Product Principles

- La base de datos es la autoridad: permisos, validaciones e integridad financiera viven en RLS, privilegios SQL, constraints y RPC; ocultar botones o rutas es solo presentación.
- Los pedidos conservan copias históricas independientes: cambiar o eliminar un producto del catálogo no altera un pedido existente.
- Toda operación que afecta pedido, líneas y pagos es transaccional: si una validación falla no queda ningún cambio parcial.
- Lo no implementado se documenta como pendiente o fuera de alcance; el producto no simula funciones ausentes (por ejemplo, reportes adicionales o comprobantes no implementados).

## 1. Propósito

Prismar Suite es una aplicación web interna para **PRISMAR CONFECCIONES** que centraliza:

- El acceso de usuarios internos con roles (`admin`, `manager`, `user`).
- Los catálogos maestros de **Tallas**, **Empresas** y **Tipos de prenda**.
- El catálogo comercial de **Productos** con variantes por talla.
- La gestión de **Pedidos** con productos personalizados, copias históricas y numeración permanente.
- El catálogo de **Cuentas Bancarias** y el registro de **Pagos** asociados a cada pedido.
- El **Dashboard financiero** mensual con pagos recibidos, pedidos creados, valor de pedidos, cuentas por cobrar, pagos por cuenta e historial de pedidos.
- La impresión térmica del ticket de un pedido en impresora Bluetooth MPT-II.

No es un ERP ni un sistema contable: registra cómo se recibió el dinero de un pedido, sin pasarelas de pago, conciliación bancaria ni documentos tributarios.

## 2. Arquitectura general

- **Frontend:** SPA React 19 + Vite + TypeScript, estilos CSS propios, TanStack Query para caché, React Hook Form + Zod para formularios y Sonner para notificaciones.
- **Backend:** Supabase (Auth, PostgreSQL, PostgREST, RLS y una Edge Function administrativa `admin-users`). Toda la lógica de datos y permisos vive en PostgreSQL y las RPC; no hay lógica de servidor en Cloudflare Workers.
- **Publicación:** assets estáticos de `dist/` en Cloudflare Workers con fallback SPA.
- **Patrón de mutaciones:** las operaciones transaccionales sensibles se exponen como RPC `SECURITY DEFINER` con `search_path = ''`, validación explícita de `public.current_app_role()` y `EXECUTE` solo para `authenticated`. Los catálogos simples usan PostgREST con RLS.
- **Caché de frontend:** las claves TanStack Query incluyen el `userId` de la sesión (`['tallas', userId]`, `['empresas', userId]`, `['tipos-prenda', userId]`, `['productos', userId]`, `['pedidos', userId, ...]`, `['pedidos', userId, 'dashboard', ...]`, `['cuentas-bancarias', userId]`).

## 3. Módulos

| Módulo | Ruta | Descripción funcional |
|---|---|---|
| Iniciar sesión | `/login` | Autenticación con correo y contraseña mediante Supabase Auth |
| Tallas | `/tallas` | Catálogo con nombre normalizado, orden manual y CRUD |
| Empresas | `/empresas` | Catálogo con nombre normalizado, orden manual y CRUD |
| Tipos de prenda | `/tipos-de-prenda` | Catálogo con nombre y plantilla de nombres de medidas (máximo 10) |
| Productos | `/productos` | Producto, tipo de prenda y empresa opcionales, variantes por talla con precio y stock |
| Pedidos | `/pedidos` | Pedidos con cliente, teléfono, fecha de entrega, empresa opcional, productos históricos, pagos e impresión térmica |
| Dashboard | `/dashboard` | Panel financiero y operativo mensual (Admin/Manager) |
| Cuentas Bancarias | `/cuentas-bancarias` | Catálogo de cuentas para pagos, con la cuenta especial EFECTIVO |
| Gestionar usuarios | `/usuarios` | Administración de cuentas de acceso mediante la Edge Function `admin-users` |

- La ruta `/cuentas` (antigua) redirige a `/dashboard`.
- La ruta de entrada tras iniciar sesión es `/pedidos` (`DEFAULT_ROUTE`). El rol `user`, sin acceso a Pedidos, entra en `/tallas` (`FALLBACK_ROUTE`).
- Rutas desconocidas redirigen a la ruta de entrada.
- El orden del menú lateral es: Tallas, Empresas, Tipos de prenda, Productos, Pedidos, Dashboard, Cuentas Bancarias y Gestionar usuarios (solo Admin). Dashboard y Cuentas Bancarias son elementos independientes.

### Dashboard financiero (`/dashboard`)

- Disponible para Admin y Manager; la antigua ruta `/cuentas` redirige a `/dashboard`.
- Selector mensual en el encabezado: por defecto el mes actual de Santiago; permite los últimos 12 meses o desde el mes con actividad más antiguo (pedidos, pagos de pedidos activos o gastos) y no ofrece meses futuros. Todo el contenido depende del mes seleccionado.
- Indicadores: **Pagos recibidos** (`SUM(pagos.monto)` por `fecha_pago`), **Pedidos creados** (conteo de pedidos activos por `created_at`), **Valor de pedidos** (`SUM(precio × cantidad)` oficial de los pedidos activos por `created_at`) y **Variación del valor de pagos recibidos** (pagos del mes frente al mes calendario anterior, ambos por `fecha_pago`; «Sin base de comparación» si el mes anterior es `$0`). Pagos recibidos, variación, pedidos creados y valor de pedidos excluyen los pedidos inactivos (`pedidos.activo = false`); los pedidos entregados con `activo = true` se siguen contabilizando y la entrega es independiente de la actividad.
- **Actividad mensual:** cinco meses consecutivos terminando en el mes seleccionado; columnas apiladas con gastos en la base (rojo sutil) y pagos recibidos encima (tono oscuro), con el resultado neto `Pagos recibidos − Gastos` en pequeño sobre cada columna (verde positivo, rojo con signo negativo, neutro en cero). Tooltip con mes/año, pedidos, pagos recibidos, total de gastos y diferencia `Pagos recibidos − Gastos`, accesible con mouse, foco o toque y sin recortes del viewport. Los pagos de pedidos inactivos quedan excluidos de los cinco meses; el conteo de pedidos del gráfico y los gastos se contabilizan igual que antes.
- **Cuentas por cobrar:** el número principal suma los saldos pendientes positivos de los pedidos activos creados en el mes seleccionado; el texto secundario informa por separado el saldo pendiente de pedidos activos de meses anteriores (`X pendiente corresponde a pedidos de meses anteriores.`). El saldo individual es `total oficial − todos sus pagos`, sin importar la fecha de los pagos; no hay sobrepagos. Los pedidos inactivos (`activo = false`) quedan excluidos por completo: no suman deuda del mes seleccionado ni de meses anteriores, tengan pagos completos, parciales o ninguno.
- **Pagos por cuenta:** pagos del mes de pedidos activos agrupados por `cuenta_bancaria_id` según `fecha_pago`, con el nombre real de la cuenta (incluida EFECTIVO) y orden descendente por monto.
- **Últimos pedidos:** solo pedidos activos del mes seleccionado, del más reciente al más antiguo, con las columnas **Cliente | Pedido | Total | Saldo pendiente** y menú «Ver pedido» hacia `/pedido/:id`. El nombre del cliente proviene de `public.pedidos.nombre_cliente` dentro de la misma RPC. Filtro **Con saldo pendiente** (predeterminado), **Sin saldo pendiente** y **Todos** aplicado en PostgreSQL antes de paginar; paginación por cursor (`created_at`, `id`) de cinco registros con **Cargar más pedidos** / **Mostrar menos**. El saldo positivo usa tokens `warning` y el saldo cero tokens `success`.
- **Gastos del mes:** tabla debajo de Últimos pedidos con motivo (una línea con elipsis), total en CLP, fecha y menú de tres puntos (Editar gasto / Eliminar gasto). Filtra por `gastos.fecha_cargo` del mes seleccionado, pagina cinco por carga con cursor y permite crear, editar y eliminar gastos mediante modales (cuenta bancaria opcional, monto entero, fecha y motivo). El gasto afecta el gráfico y el resumen del mes, no pedidos, pagos ni cuentas por cobrar.
- **Datos y permisos:** el resumen financiero, la actividad de cinco meses, las cuentas por cobrar y los pagos por cuenta se calculan en PostgreSQL con `dashboard_resumen`; Últimos pedidos usa `dashboard_ultimos_pedidos` y Gastos del mes `dashboard_gastos_mes`. `dashboard_resumen` excluye los pagos, las deudas, los pedidos creados y el valor de pedidos de pedidos inactivos, y `dashboard_ultimos_pedidos` filtra `pedidos.activo = true` en PostgreSQL antes de ordenar, paginar y devolver el nombre del cliente. Las tres RPC son `SECURITY INVOKER` con RLS vigente para Admin/Manager. La tabla `public.gastos` aplica RLS (Admin/Manager CRUD; User y anon sin acceso). Las consultas usan `staleTime` de cinco minutos y se invalidan con mutaciones de pedidos, pagos, cuentas y gastos. No hay reportes adicionales, exportaciones ni comprobantes.
- Los scripts manuales `supabase/snippets/dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql` permiten cargar/eliminar datos demo del Dashboard; no se han ejecutado contra Supabase.

## 4. Roles y permisos

La fuente de verdad es `public.users.role`; nunca se usa `user_metadata`. Los roles válidos son `admin`, `manager` y `user`.

| Capacidad | Admin | Manager | User |
|---|---|---|---|
| Ver su propio perfil | Sí | Sí | Sí |
| Ver todos los perfiles | Sí (RLS) | No | No |
| Tallas, Empresas y Tipos de prenda: leer | Sí | Sí | Sí |
| Tallas, Empresas y Tipos de prenda: crear, editar, eliminar y reordenar | Sí | Sí | No |
| Productos: leer, crear y editar | Sí | Sí | No |
| Productos: eliminar | Sí | No | No |
| Pedidos: leer, crear, editar, desactivar y reactivar | Sí | Sí | No |
| Pedidos: eliminar | Sí | No | No |
| Cuentas Bancarias: leer, crear, editar, reordenar y eliminar | Sí | Sí | No |
| Pagos: leer, registrar, editar y eliminar | Sí | Sí | No |
| Gastos: leer, crear, editar y eliminar | Sí | Sí | No |
| Gestionar usuarios (crear, editar, eliminar cuentas y roles) | Sí | No | No |

- Ocultar botones o rutas es solo presentación. La autorización real la aplican RLS, privilegios SQL y las RPC; la Edge Function `admin-users` valida el JWT y vuelve a leer el rol con el cliente de servidor.
- `anon` no tiene privilegios de tabla ni EXECUTE sobre RPC de negocio.
- El último Admin no puede degradarse ni eliminarse (trigger `enforce_last_admin`).

## 5. Productos y variantes

- `public.productos`: nombre único y canónico (MAYÚSCULAS, 1–120), tipo de prenda y empresa opcionales, `activo` y `updated_at`.
- `public.producto_variantes`: una fila por talla del producto, `UNIQUE (producto_id, talla_id)`, precio CLP entero `>= 0` y stock entero `>= 0` o `NULL` (sin dato).
- Un producto debe tener al menos una variante; la regla se comprueba con constraint triggers diferidos.
- El listado agrupa por empresa según el `"order"` de Empresas (grupos cerrados por defecto) y ordena los productos por `updated_at DESC`.
- Desactivar un producto no libera su nombre y lo excluye de los selectores de pedidos nuevos; las líneas históricas no se alteran.
- La eliminación definitiva está reservada a Admin y elimina las variantes en cascada.

## 6. Pedidos y copias históricas

- `public.pedidos`: `numero_pedido` comercial permanente, asignado por PostgreSQL con `IDENTITY ALWAYS` desde 100001, único e inmutable; el prefijo visible `PED-` no se almacena. Nombre de cliente (MAYÚSCULAS, 1–120), teléfono E.164, `fecha_entrega date`, `entregado`, `empresa_id` opcional (`ON DELETE RESTRICT`) y `activo`.
- `public.pedido_items`: copias históricas e independientes de cada línea (`nombre`, `tipo_prenda`, `empresa`, `talla`, `medidas`, `precio`, `cantidad`, `completo`). No hay FK al catálogo de productos, tallas, tipos ni empresas; cambiar o eliminar un producto no altera un pedido existente. `pedido_id` usa `ON DELETE CASCADE`.
- Al crear un pedido o agregar una línea nueva, PostgreSQL valida que el producto esté activo, que la variante pertenezca al producto y que la talla exista, y construye la copia desde el catálogo.
- En líneas existentes solo se pueden editar `medidas`, `precio`, `cantidad` y `completo`.
- Las líneas repetidas del mismo producto se guardan por separado, cada una con su cantidad, medidas y precio.
- `medidas` es un objeto JSONB con claves UPPERCASE sin espacios externos, sin duplicados, valores de texto de hasta 60 caracteres (pueden estar vacíos) y máximo 10 medidas.
- Estados independientes: `pedidos.activo`, `pedidos.entregado` y `pedido_items.completo`. Un pedido entregado no se reabre ni edita; solo se desactiva o reactiva. La entrega global se marca con `set_pedido_entregado` y es independiente del estado completo de las líneas (el alta/edición con `p_entregado = true` sigue rechazando líneas incompletas y el formulario completa todas las líneas al marcar «Pedido entregado»). No se puede dejar un pedido sin líneas. Sus pagos sí pueden administrarse (crear, editar y eliminar) sin desbloquear la edición general.
- Categorías derivadas y excluyentes del listado: Inactivos (`activo = false`) > Entregados (`activo` y `entregado`) > Atrasados (`activo`, pendiente, fecha anterior a hoy en Santiago) > Activos (resto).
- El filtro «Todos», ubicado entre Entregados e Inactivos, muestra todos los pedidos con `activo = true`: incluye Activos, Atrasados y Entregados, y excluye los Inactivos.
- Búsqueda por cliente, empresa o número (`PED-100001` o `100001`), paginación de 25, orden `fecha_entrega ASC, numero_pedido DESC`.
- Fecha de entrega: fecha calendario de `America/Santiago` (`DATE`, sin hora).
- `activo` permite ocultar un pedido sin borrar datos; `delete_pedido` (solo Admin) solo es posible si el pedido no tiene pagos registrados.
- El pedido entregado restringe `update_pedido_with_items` (datos generales, líneas y estado de entrega); desactivar/reactivar no modifica productos ni pagos. La administración de pagos usa `update_pedido_pagos`, que no modifica `pedidos` ni `pedido_items` y sigue disponible aunque el pedido esté entregado.

### Cotización por WhatsApp

- En `/pedidos`, el botón **Nuevo pedido** abre el mismo menú flotante de los tres puntos con dos opciones: **Nuevo pedido** (abre el modal de alta existente sin cambios en su flujo) y **Enviar cotización**.
- El modal **Enviar cotización** (Admin y Manager) pide **Teléfono** (obligatorio) y **Empresa o colegio** (opcional, catálogo de Empresas) y permite agregar productos activos con su talla, precio unitario y cantidad usando el mismo catálogo, selector y validaciones que el alta de pedidos; muestra el subtotal de cada línea y el total. No incluye nombre de cliente, fecha de entrega, pagos, estado de entrega ni medidas personalizadas.
- Al pulsar **Enviar** valida el teléfono (E.164) y las líneas, arma un mensaje con empresa o colegio (si existe), productos, talla, cantidad, precio unitario, subtotal por línea y total, y abre `https://wa.me/<número>?text=<mensaje>` codificado en una pestaña nueva. La cotización no crea pedidos, no registra pagos ni persiste datos; no requiere cambios de base de datos.

## 7. Cálculo de totales del pedido

- **Total oficial del pedido:** `SUM(pedido_items.precio * pedido_items.cantidad)`. Se calcula en SQL (listado y RPC) y en el formulario con la misma fórmula (`toPrecioTotal`). No existe una columna total duplicada.
- **Total abonado:** `SUM(pagos.monto)` de todos los pagos registrados del pedido, sin filtros de estado.
- **Total pendiente del pedido:** `total del pedido - total abonado`.
- El formulario de pedido muestra el total oficial y, cuando hay pagos registrados, el total abonado y el total pendiente en jerarquía secundaria. Los cambios locales de pagos actualizan el resumen sin consultar la base de datos y excluyen inmediatamente los pagos marcados para eliminación.
- No se permite guardar si el total abonado resultante supera el total del pedido. La regla se valida en el formulario, en las RPC y en un constraint trigger diferido.

## 8. Cuentas Bancarias

- Ruta `/cuentas-bancarias` (Admin y Manager). Catálogo `public.cuentas_bancarias` ordenado por `"order"` persistido; nunca se ordena alfabéticamente al abrir la página.
- Campos: `nombre`, `banco`, `tipo_cuenta`, `numero_cuenta` (texto, conserva ceros iniciales), `rut_titular` (texto), `nombre_titular`, `correo` (opcional), `activo`, `es_efectivo`, `"order"`, `created_at` y `updated_at`.
- Normalización: `nombre` se guarda en MAYÚSCULAS sin espacios externos, es único tras normalizar y admite 1–120 caracteres. `correo` se guarda en minúsculas o `NULL` si está vacío; se valida formato cuando tiene contenido.
- Listas estáticas centralizadas en `src/features/cuentas-bancarias/cuentas-bancarias-options.ts` y en las funciones `cuenta_bancaria_banco_valido` / `cuenta_bancaria_tipo_valido`:
  - 19 bancos: Banco de Chile, Banco del Estado de Chile (BancoEstado), Banco Internacional, Scotiabank Chile, Banco de Crédito e Inversiones (BCI), Banco BICE, HSBC Bank (Chile), Banco Santander-Chile, Banco Itaú Chile, Banco Falabella, Banco Ripley, Banco Consorcio, Banco BTG Pactual Chile, Tanner Banco Digital, Tenpo Bank Chile, JPMorgan Chase Bank, N.A. (Agencia en Chile), China Construction Bank (Agencia en Chile), Bank of China (Agencia en Chile) y Otro.
  - 5 tipos: Cuenta Corriente, Cuenta Vista, Cuenta de Ahorro, Cuenta RUT y Otro.
- La tabla principal muestra solo **Nombre**, **Banco** y **Tipo de cuenta** (más la columna de acciones para Admin/Manager). No muestra número de cuenta, RUT, titular, correo, UUID ni fechas.
- Alta: todos los campos bancarios son obligatorios salvo el correo; una cuenta nueva siempre comienza activa y no puede marcarse como EFECTIVO desde el formulario.
- Edición: permite modificar todos los datos, incluido `activo`. El UUID y `"order"` no se modifican desde el formulario; el orden solo cambia con las acciones del menú contextual (Subir, Bajar, Subir al principio y Bajar al final), que llaman a `reorder_cuenta_bancaria` y reutilizan el patrón de Tallas/Empresas.
- Una cuenta inactiva sigue existiendo, conserva su UUID y sus pagos registrados, no se ofrece para pagos nuevos y no altera pagos anteriores.
- Eliminación: permitida solo si la cuenta no tiene ninguna fila en `public.pagos` que la referencie. La interfaz deshabilita la acción usando la consulta agregada `cuentas_bancarias_con_pagos` y PostgreSQL la bloquea con la FK `ON DELETE RESTRICT`. No existe la categoría de pagos anulados.

### Cuenta especial EFECTIVO

- Existe una única fila predeterminada con `nombre = 'EFECTIVO'`, `es_efectivo = true`, `activo = true` y todos los datos bancarios en `NULL` (banco, tipo, número, RUT, titular y correo).
- Un índice único parcial sobre `es_efectivo` garantiza que no exista más de una cuenta EFECTIVO.
- EFECTIVO no puede editarse, desactivarse, convertirse en cuenta normal ni eliminarse; las protecciones viven en triggers y restricciones de PostgreSQL, no solo en React.
- EFECTIVO sí puede reordenarse como cualquier otra cuenta.
- Si el registro se perdiera por una intervención manual, `supabase/snippets/20261214_recrear_cuenta_efectivo.sql` lo recrea de forma segura e idempotente (herramienta manual, fuera del pipeline). Los scripts `dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql` son herramientas manuales independientes para datos de prueba del Dashboard y no crean ni modifican cuentas.

## 9. Pagos de pedidos

- Tabla `public.pagos`: `id` UUID, `pedido_id` (FK a `pedidos.id`, `ON DELETE RESTRICT`), `cuenta_bancaria_id` (FK a `cuentas_bancarias.id`, `ON DELETE RESTRICT`), `monto numeric(12,0) > 0`, `fecha_pago date` (predeterminada al día actual de `America/Santiago`), `created_by`, `updated_by`, `created_at` y `updated_at`. Un pago existe o no existe: no hay columnas ni estado de anulación.
- Un pedido puede tener múltiples pagos; no hay relación uno a uno ni unicidad sobre `pedido_id`. Cada pago conserva su cuenta, monto y fecha propios y no se fusiona.
- Montos en pesos chilenos enteros (sin decimales); se rechazan cero, negativos y decimales.
- Registro en la interfaz: dentro del modal Nuevo Pedido o Editar Pedido, el botón **Pagos** (a la izquierda del pie) abre un panel flotante hacia arriba con los pagos persistidos y los borradores locales. Cada fila muestra nombre de cuenta (truncado con elipsis si es extenso), monto en CLP, fecha secundaria y un botón de tres puntos con las acciones **Editar pago** y **Eliminar pago**; al pie está **+ Nuevo pago**.
- Modal Nuevo Pago: cuenta bancaria (solo cuentas activas en el orden persistido, incluida EFECTIVO), monto del pago y fecha del pago (por defecto hoy en Santiago). Modal Editar Pago: mismos campos; si el pago usa una cuenta hoy inactiva, se conserva y muestra como opción, y puede cambiarse por una cuenta activa.
- Validación del monto máximo:
  - Pago nuevo: `total del pedido - total abonado actual`.
  - Edición: `total del pedido - total abonado actual + monto del pago editado`.
  - Superar el máximo muestra validación y bloquea la confirmación; PostgreSQL aplica la misma regla al guardar el pedido.
- Los cambios de pagos dentro de los modales viven primero en el estado local del formulario principal. No se persisten hasta pulsar **Guardar pedido**; **Cancelar** descarta todos los cambios no guardados de pedido, productos y pagos sin ejecutar ninguna operación en la base de datos.
- Eliminar un pago persistido es una eliminación diferida: el pago desaparece del panel y del total abonado local, y su UUID queda en la lista `pagosEliminarIds`. No se ejecuta ningún `DELETE` al confirmar el modal de eliminación.
- Al pulsar **Guardar pedido**, la RPC `update_pedido_with_items` recibe `p_pagos_eliminar_ids` y ejecuta el `DELETE` físico de esos UUID dentro de la misma transacción que actualiza el pedido y sus líneas. Si cualquier validación o escritura falla, se revierte todo y ningún pago se elimina.
- Eliminar un pago que aún es un borrador local solo lo quita del estado; no genera UUID persistido ni operación `DELETE`.
- La consulta de pagos de un pedido recupera todos sus registros existentes sin filtros de anulación; el total abonado es `SUM(pagos.monto)`.
- Antes de eliminar se muestra un modal de confirmación con la cuenta, el monto y la advertencia de que el cambio se aplicará al guardar el pedido.
- Vista «Ver pedido» (`/pedido/:id`): la tarjeta Pagos reutiliza `PagoFormModal`, `PagoDeleteModal` y el mismo flujo, y persiste cada alta, edición o eliminación mediante `update_pedido_pagos`, que solo opera sobre `public.pagos`. Funciona también cuando el pedido está entregado; los totales abonado y pendiente y el estado de pago se derivan de los pagos realmente registrados y el estado de entrega no cambia. En el modal de edición de `/pedidos`, un pedido entregado permanece en solo lectura.

## 10. Relaciones e integridad financiera

Relaciones efectivas:

- `pedidos.empresa_id → empresas.id` (`ON DELETE RESTRICT`).
- `pedido_items.pedido_id → pedidos.id` (`ON DELETE CASCADE`).
- `pagos.pedido_id → pedidos.id` (`ON DELETE RESTRICT`).
- `pagos.cuenta_bancaria_id → cuentas_bancarias.id` (`ON DELETE RESTRICT`).
- `pagos.created_by` y `pagos.updated_by → auth.users.id` (`ON DELETE SET NULL`).
- `pedido_items` mantiene copias históricas sin FK al catálogo; `productos` relaciona `tipo_prenda` y `empresas`, y `producto_variantes` relaciona `tallas`.

| Situación | Comportamiento |
|---|---|
| Cuenta normal sin pagos | Puede eliminarse |
| Cuenta con pagos registrados | No puede eliminarse |
| Cuenta que solo tuvo pagos ya eliminados | Puede eliminarse (no queda ninguna fila en `pagos`) |
| Cuenta inactiva | No es seleccionable para pagos nuevos |
| Cuenta inactiva con pagos registrados | Los pagos permanecen intactos y la cuenta se conserva en la edición de esos pagos |
| EFECTIVO | Siempre existe, permanece activo y no puede editarse ni eliminarse; solo puede reordenarse |
| Pedido sin pagos | Puede existir normalmente |
| Pedido con uno o varios pagos | Se conservan todos los pagos registrados |
| Pedido con pago completo | Saldo pendiente cero |
| Pedido con abono parcial | Mantiene saldo pendiente |
| Pedido con total inferior a lo abonado | No se puede guardar (formulario y PostgreSQL) |
| Eliminar pedido con pagos | PostgreSQL lo bloquea (`ON DELETE RESTRICT`) |
| Eliminar pago persistido | Eliminación física (`DELETE`) dentro de la RPC transaccional al guardar el pedido |
| Cancelar el formulario tras marcar un pago | No se ejecuta `DELETE`; el pago permanece intacto |
| Borrar un pago directamente desde el cliente | Rechazado (`42501`): `authenticated` solo tiene `SELECT` sobre `pagos` |

Reglas de creación, edición y eliminación de pagos:

- Se permiten abonos parciales positivos hasta cubrir el saldo pendiente, un pago único por el total y varios pagos por pedido con cuentas y fechas independientes.
- Se rechazan pagos con monto cero, negativo, decimal o superior al saldo pendiente; cuentas inexistentes o inactivas para pagos nuevos; fechas inválidas; pagos de otro pedido; y usuarios sin permisos.
- Las operaciones sobre pagos ocurren en la misma transacción que el pedido y sus productos. Si cualquier validación falla, no queda pedido, línea ni pago parcial, y las eliminaciones solicitadas se revierten.
- Editar un pedido envía operaciones explícitas de pago (`insert`, `update`) en `p_pagos` y los UUID a eliminar físicamente en `p_pagos_eliminar_ids`. Los pagos existentes omitidos permanecen intactos; no se reinserta el historial completo ni se duplican pagos.
- Para cada UUID de `p_pagos_eliminar_ids` se valida que exista, que pertenezca al pedido editado y que no esté repetido ni se modifique en la misma solicitud. El `DELETE` se ejecuta en la misma transacción que actualiza el pedido.
- La fila del pedido se bloquea con `SELECT ... FOR UPDATE` al editar; el total oficial y el total abonado se recalculan dentro de la transacción, evitando sobrepagos concurrentes.
- El sistema no implementa pasarelas de pago, cobros automáticos, integración bancaria ni almacenamiento de tarjetas o credenciales bancarias: solo registra cómo se recibió el dinero.

## 11. RPC y transacciones

| RPC | Rol requerido | Comportamiento |
|---|---|---|
| `create_pedido_with_items(p_nombre_cliente, p_telefono_cliente, p_fecha_entrega, p_empresa_id, p_entregado, p_items, p_pagos)` | Admin / Manager | Crea pedido, líneas y pagos nuevos en una transacción; valida cuentas activas y saldo; devuelve el UUID del pedido |
| `update_pedido_with_items(p_pedido_id, p_nombre_cliente, p_telefono_cliente, p_fecha_entrega, p_empresa_id, p_entregado, p_items, p_pagos, p_pagos_eliminar_ids)` | Admin / Manager | Bloquea el pedido, sincroniza líneas, aplica `insert`/`update` de pagos y elimina físicamente los UUID de `p_pagos_eliminar_ids`; valida que el total no quede bajo lo abonado |
| `update_pedido_pagos(p_pedido_id, p_pagos, p_pagos_eliminar_ids)` | Admin / Manager | Administra solo los pagos (altas, ediciones y eliminaciones físicas) con la fila del pedido bloqueada; permitido en pedidos entregados y sin modificar `pedidos` ni `pedido_items` |
| `set_pedido_activo(p_pedido_id, p_activo)` | Admin / Manager | Desactiva o reactiva sin tocar productos ni pagos |
| `delete_pedido(p_pedido_id)` | Admin | Elimina el pedido y sus líneas; falla si existen pagos |
| `list_pedidos(...)` / `pedidos_resumen(...)` | Admin / Manager | Listado paginado con total y contadores por categoría |
| `reorder_cuenta_bancaria(p_cuenta_bancaria_id, p_action)` | Admin / Manager | Mueve una cuenta con `up`, `down`, `first` o `last`; incluye EFECTIVO |
| `cuentas_bancarias_con_pagos()` | Admin / Manager | Devuelve las cuentas con pagos registrados asociados |

- Las firmas antiguas sin `p_pagos` de `create_pedido_with_items` y `update_pedido_with_items`, y la firma de 8 argumentos sin `p_pagos_eliminar_ids`, fueron retiradas para que no exista un camino que omita la validación financiera o conserve la anulación lógica.
- Los pagos solo se escriben y eliminan a través de estas RPC: `authenticated` tiene únicamente `SELECT` sobre `public.pagos`. `update_pedido_pagos` es `SECURITY DEFINER`, valida Admin/Manager y concede EXECUTE solo a `authenticated`.
- `cuentas_bancarias` usa el patrón de catálogos: `authenticated` conserva privilegios de tabla y RLS restringe lectura y escritura a Admin/Manager.

## 12. Funcionalidades actuales y limitaciones pendientes

Implementado:

- Login, RBAC de tres roles, rutas protegidas y menú filtrado.
- Catálogos Tallas, Empresas y Tipos de prenda con orden manual.
- Gestionar usuarios mediante Edge Function.
- Productos con variantes por talla.
- Pedidos con copias históricas, estados, filtros (incluido «Todos»), búsqueda, paginación, impresión térmica MPT-II y pagos.
- Cotización independiente desde `/pedidos` con envío por WhatsApp (sin persistencia ni cambios de base de datos).
- Vista de detalle del pedido «Ver pedido» (`/pedido/:id`), con entrega global independiente, estado por producto, pagos administrables mediante `update_pedido_pagos`, notas del taller persistentes en `public.notas` (máximo 10) y eliminación.
- Cuentas Bancarias con EFECTIVO protegido.
- Dashboard financiero mensual (`/dashboard`) para Admin y Manager.
- Esquema SQL consolidado en `supabase/schema/` (12 archivos) e historial de 15 migraciones en `supabase/migrations/`. Snippets manuales: recuperación de EFECTIVO (`supabase/snippets/20261214_recrear_cuenta_efectivo.sql`) y datos demo del Dashboard (`dashboard_demo_seed.sql`, `dashboard_demo_cleanup.sql`, no ejecutados).
- Pruebas pgTAP (14 archivos; última ejecución registrada: 723/723 PASS en 12 archivos; `13_pedido_entregado_pagos.test.sql` falla en el montaje y `14_notas_pedido.test.sql` tiene 50 aserciones) e integraciones HTTP locales.

Pendiente o fuera de alcance:

- Reportes adicionales, exportaciones, comprobantes y vista pública por QR.
- Historial visual de pagos eliminados (no existe: los pagos se borran físicamente).
- Inclusión de pagos o saldos en la impresión del ticket térmico.
- Clientes como entidad independiente, inventario, movimientos de stock y notificaciones.
- Recuperación de contraseña, MFA y auditoría funcional.
- Aplicación de migraciones y scripts en el proyecto remoto de Supabase (validación y ejecución remota no verificadas desde este entorno).
- Verificación visual autenticada y pruebas E2E de los distintos módulos; el Dashboard se verificó con comprobaciones de cálculo y fixture del CSS compilado, no con sesión autenticada real. Los scripts demo del Dashboard no se han ejecutado. (La prueba física de impresión se realizó el 2026-12-14 con Google Chrome en laptop Windows, laptop Windows 10 actualizada, tablet Android y teléfono Android: funcionando; en el entorno Apple probado con Chrome, Safari y Brave el navegador indicó incompatibilidad; Edge, Firefox y otros dispositivos no fueron probados.)

