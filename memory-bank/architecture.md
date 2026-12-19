# Arquitectura de autenticación, roles, RLS y módulos

_Actualizado: 2026-12-12. Estado: implementado en repositorio; pendiente de aplicar y validar en remoto._

## Fuente de verdad

- `auth.users` (Supabase Auth) es la única fuente de credenciales.
- `public.users` es la fuente de verdad del rol y del perfil.
- `user_metadata` **no** se usa para autorización: el usuario puede modificarlo.
- Roles: `admin`, `manager`, `user`. Cualquier otro valor es inválido y no concede permisos.

## Tabla public.users

- `id uuid` PK y FK a `auth.users(id)` con `ON DELETE CASCADE`.
- `role text not null` con `CHECK (role IN ('admin','manager','user'))`.
- `nombre`, `apellido` (1–80, sin espacios sobrantes), `email` único, normalizado en minúsculas y con formato validado.
- `created_at`, `updated_at` (trigger).
- Sin contraseñas, hashes ni tokens.
- Sin FK desde tablas empresariales: los datos históricos no se borran al eliminar una cuenta.

## Catálogos normalizados: tallas y empresas

- `public.tallas` y `public.empresas` tienen `id uuid` PK (`gen_random_uuid()`), `nombre text not null` y `created_at timestamptz not null default now()`. Tallas admite 1–40 caracteres; Empresas, 1–120.
- `nombre` es el único campo de negocio. La unicidad se aplica sobre el valor canónico (`unique (nombre)`), por lo que `S`, `s`, ` S ` y `s ` son equivalentes; la concurrencia la resuelve el índice único.
- Triggers `tallas_normalize_nombre` y `empresas_normalize_nombre` (`BEFORE INSERT OR UPDATE OF nombre`) llaman a funciones PL/pgSQL `SECURITY INVOKER` con `search_path = ''`. Normalizan con `upper(btrim(...))` y rechazan valores vacíos o solo con espacios (`23514`).
- Restricciones `*_nombre_canonical_check` (`nombre = upper(btrim(nombre))`) y `*_nombre_not_blank` garantizan el invariante aunque el trigger se desactive. No se usan funciones `SECURITY DEFINER` nuevas.
- `"order" bigint not null` es la única referencia de posición. `*_order_unique` es `unique ("order") deferrable initially deferred` y `*_order_positive_check` exige `>= 1`. Las consultas ordenan por `"order"` ascendente, nunca por nombre. La interfaz reordena solo mediante RPC; no existe un trigger que impida que un Admin/Manager autorizado actualice la columna directamente por API (hallazgo DB-10).
- `assign_tallas_order()` y `assign_empresas_order()` son triggers `BEFORE INSERT` que asignan `MAX("order") + 1` bajo `pg_advisory_xact_lock`; ignoran cualquier `"order"` enviado por el cliente. La inicialización de datos existentes usa `created_at ASC, id ASC` y solo toca filas con `"order"` NULL.
- `reorder_talla(uuid, text)` y `reorder_empresa(uuid, text)` son RPC `SECURITY INVOKER`, `search_path = ''`, validan `current_app_role()` (`admin`/`manager`) y ejecutan `up`/`down`/`first`/`last` de forma atómica bajo el mismo bloqueo. `authenticated` tiene EXECUTE; `anon` no. Las funciones de trigger no se conceden a roles de API.
- La creación, la normalización, el orden y el RLS viven en una única migración por tabla: `20261213000000_create_tallas_secure.sql` y `20261213000100_create_empresas_secure.sql`. Las migraciones antiguas separadas fueron eliminadas del repositorio; la reconciliación del historial remoto es manual. Para bases existentes se usa `supabase/snippets/20261213_add_catalog_order.sql`.

## Tipos de prenda y plantilla de medidas

- `public.tipo_prenda`: `id uuid` PK (`gen_random_uuid()`), `nombre text not null` (1–80), `medidas jsonb not null default '[]'::jsonb`, `"order" bigint not null`, `created_at timestamptz not null default now()`.
- `nombre` normalizado con `normalize_tipo_prenda_nombre` (`BEFORE INSERT OR UPDATE OF nombre`): `upper(btrim(...))`, rechazo de vacíos (`23514`) y unicidad canónica (`tipo_prenda_nombre_unique`), más checks `tipo_prenda_nombre_not_blank` y `tipo_prenda_nombre_canonical_check`.
- `medidas` es la **plantilla** de nombres de medidas (array de strings), no los valores del cliente. `normalize_tipo_prenda_medidas` (`BEFORE INSERT OR UPDATE OF medidas`) valida que sea un array de textos, normaliza cada elemento a `upper(btrim())`, rechaza vacíos, elementos de más de 60 caracteres y duplicados, y conserva el orden de ingreso. `tipo_prenda_medidas_canonical(jsonb)` (IMMUTABLE) respalda la restricción `tipo_prenda_medidas_canonical_check`, que protege el invariante aunque el trigger no se ejecute. `[]` es válido. La migración `20261213000400_limit_tipo_prenda_medidas.sql` añade `tipo_prenda_medidas_max_check` (`jsonb_array_length(medidas) <= 10`), refuerza el trigger para rechazar la undécima medida y verifica los datos existentes antes de aplicar (aborta sin truncar si alguno supera 10).
- `"order"`: `tipo_prenda_order_unique` (`unique deferrable initially deferred`), `tipo_prenda_order_positive_check` (`>= 1`) y `assign_tipo_prenda_order` (`BEFORE INSERT`, `MAX("order") + 1` bajo `pg_advisory_xact_lock`). La inicialización para bases existentes usa `created_at ASC, id ASC` y solo toca filas con `"order"` NULL.
- `reorder_tipo_prenda(uuid, text)`: `SECURITY INVOKER`, `search_path = ''`, valida `current_app_role()` (`admin`/`manager`) y ejecuta `up`/`down`/`first`/`last` de forma atómica. EXECUTE solo `authenticated`; `anon` no. Las funciones de trigger y `assign_tipo_prenda_order` no se conceden a roles de API.
- Creación y protección viven en `supabase/migrations/20261213000200_create_tipos_prenda_secure.sql`. Para bases existentes se usa `supabase/snippets/20261213_add_tipos_prenda.sql` (idempotente; crea la tabla si no existe y aplica `ALTER TABLE` para columnas faltantes). No modifica `pedidos` ni crea valores de medidas de clientes.

## Productos y variantes por talla

- Migración `20261213000300_create_productos_secure.sql`. Aplicada y validada **solo en local**.
- `public.productos`: `id uuid` PK, `nombre text not null` único (1–120, canónico `upper(btrim())`), `tipo_prenda_id` y `empresa_id` uuid opcionales con `ON DELETE RESTRICT`, `activo boolean not null default true`, `created_at` y `updated_at`.
- `public.producto_variantes`: `producto_id` FK `ON DELETE CASCADE`, `talla_id` FK `ON DELETE RESTRICT`, `precio numeric(12,0) not null check (>= 0)`, `stock integer null check (stock is null or stock >= 0)`, `UNIQUE (producto_id, talla_id)`, `created_at` y `updated_at`.
- Normalización: `validate_producto_nombre(text)` (IMMUTABLE) + trigger `productos_normalize_nombre` + checks canónicos. Desactivar un producto no libera su nombre.
- Fechas: triggers `productos_set_timestamps` y `producto_variantes_set_timestamps` usan `clock_timestamp()` (no `now()`, que no cambia dentro de una transacción). `touch_producto_from_variante` (AFTER INSERT/UPDATE/DELETE en variantes) refresca `productos.updated_at`.
- Invariante de mínimo una variante: constraint triggers `productos_min_one_variante` y `producto_variantes_min_one`, `DEFERRABLE INITIALLY DEFERRED`, con `assert_producto_tiene_variantes(uuid)`. Ignoran los productos ya eliminados para que el borrado en cascada funcione.
- RPC `create_producto_with_variantes(text, uuid, uuid, jsonb)` y `update_producto_with_variantes(uuid, text, uuid, uuid, jsonb)`: `SECURITY INVOKER`, `search_path = ''`, validan `current_app_role()`, usan `producto_variantes_payload(jsonb, boolean)` (campos permitidos, tallas sin duplicar, precio entero ≥ 0, stock opcional) y ejecutan todo en una transacción. La actualización conserva los ids de variantes enviados; las omitidas se eliminan solo si el rol es Admin.
- Listado: `order=updated_at.desc,created_at.desc,id.desc`. La agrupación por empresa usa el `"order"` actual del catálogo Empresas; los productos sin empresa van al grupo `SIN EMPRESA ASIGNADA`.
- Frontend `src/features/productos/`: página con acordeones por empresa **cerrados por defecto** (`gruposAbiertos`, solo se despliega la empresa que el usuario abre), fila expandible (detalle de variantes), formulario con `useFieldArray` para variantes, selectores en modal (empresa, tipo de prenda y tallas múltiple), confirmaciones de estado y de eliminación. El detalle expandido cierra con clic exterior o Escape, ignora portales (menú y modales) y solo permite un producto abierto.
- Tipos de prenda no se modificó: los productos solo leen su `nombre` y `medidas` como referencia.

## Pedidos y copias históricas

- Migración `20261213000500_create_pedidos_secure.sql` e incrementos `20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql` y `20261213000700_pedido_items_cantidad.sql`. Aplicadas y validadas **solo en local**.
- `public.pedidos`: `numero_pedido bigint GENERATED ALWAYS AS IDENTITY (START 100001, INCREMENT 1, MINVALUE 100001, NO CYCLE)`, `UNIQUE`, `NOT NULL`; `nombre_cliente` 1–120 normalizado, `telefono_cliente` E.164, `fecha_entrega date`, `entregado` y `activo`, `empresa_id` FK `ON DELETE RESTRICT`, `created_at`/`updated_at` con trigger.
- `public.pedido_items`: copias históricas (`nombre`, `tipo_prenda`, `empresa`, `talla`, `precio`, `cantidad integer not null default 1 check (>= 1)`, `medidas jsonb`, `completo`) sin FK al catálogo; `pedido_id` FK `ON DELETE CASCADE`; medidas con máximo 10, claves UPPERCASE y valores de texto.
- RPC `create_pedido_with_items` y `update_pedido_with_items` (`SECURITY DEFINER`, `search_path = ''`, `current_app_role()`): crean/editan pedido y líneas en una transacción. Al agregar líneas nuevas validan producto activo, variante y talla y construyen las copias desde el catálogo; en líneas existentes solo permiten medidas, precio, cantidad y completo. Las líneas repetidas del mismo producto se insertan por separado (sin upsert). `set_pedido_activo` y `delete_pedido` (solo Admin) completan las escrituras.
- `authenticated` solo tiene `SELECT` en ambas tablas; INSERT/UPDATE/DELETE están revocados. Las RPC validan el rol y `anon` no tiene EXECUTE. RLS activo en ambas tablas.
- Invariantes: al menos una línea por pedido. La migración `20261215000000_pedido_entregado_independiente.sql` (aplicada solo en local) desacopló `pedidos.entregado` de `pedido_items.completo`: `assert_pedido_integridad` conserva la exigencia de al menos un producto y ya no exige líneas completas para entregar. Nueva RPC `set_pedido_entregado(p_pedido_id uuid)` (`SECURITY DEFINER`, `search_path = ''`, Admin/Manager, bloquea la fila, idempotente) que solo actualiza `pedidos.entregado` sin tocar líneas ni pagos. `create_pedido_with_items` y `update_pedido_with_items` mantienen sus validaciones y un pedido entregado no se reabre ni se edita; solo se desactiva o reactiva.
- Lectura: `list_pedidos(categoria, busqueda, fecha_referencia, page, page_size)` con categorías excluyentes (Inactivos > Entregados > Atrasados > Activos), búsqueda por cliente/empresa/número (`PED-100001` o `100001`), orden `numero_pedido ASC`, `SUM(precio × cantidad)` y `count(*) over()`; `pedidos_resumen(date)` devuelve los cuatro contadores.
- Frontend `src/features/pedidos/`: listado responsive, filtros con contadores, búsqueda con debounce, paginación 25, modal de alta/edición con selector de producto/variante, medidas dinámicas, campo Cantidad junto a Precio de línea, aviso de producto repetido, total `precio × cantidad`, entrega y confirmaciones de estado/eliminación. El selector de productos reutiliza el orden de `/productos`: empresa por `"order"`, posición del listado y talla, con los productos sin empresa al final. «Ver pedido» navega a la ruta `/pedido/:id` (Admin/Manager), implementada en `PedidoDetallePage.tsx` con cabecera/menú, productos, pagos, notas locales y cliente/entrega, reutilizando los modales y `RowActionsMenu` existentes. Fecha con `Intl.DateTimeFormat` (`America/Santiago`) + `date-fns`; teléfono con `libphonenumber-js` y almacenamiento E.164.
- Pruebas: `10_pedidos.test.sql` (185 aserciones) y `pedidos-rls.local.mjs` (72 comprobaciones, incluye cantidades, líneas repetidas, concurrencia, rollback y escenario PED-100010 → PED-100011). Resultados locales: 513/513 pgTAP y 72/72 HTTP.

## Funciones y triggers

- `public.current_app_role()`: SQL `STABLE SECURITY DEFINER`, sin parámetros, `search_path = ''`, lee `auth.uid()` en `public.users`, EXECUTE solo `authenticated`.
- `public.enforce_last_admin()`: trigger `BEFORE UPDATE OR DELETE`; usa `pg_advisory_xact_lock` y cuenta administradores en la misma transacción. Impide degradar o eliminar al último Admin.
- `public.set_users_updated_at()`.
- **No activar `FORCE ROW LEVEL SECURITY` en `public.users`**: rompería la función `SECURITY DEFINER` (recursión/denegación).

## RLS

| Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `users` | propio o Admin | nadie (solo service_role) | nadie (solo service_role) | nadie (solo service_role) |
| `tallas` | admin/manager/user | admin/manager | admin/manager | admin/manager |
| `empresas` | admin/manager/user | admin/manager | admin/manager | admin/manager |
| `tipo_prenda` | admin/manager/user | admin/manager | admin/manager | admin/manager |
| `productos` | admin/manager | admin/manager | admin/manager | solo admin |
| `producto_variantes` | admin/manager | admin/manager | admin/manager | solo admin |

- `users`: una sola política SELECT (`id = auth.uid() OR current_app_role() = 'admin'`), `authenticated` solo con `SELECT`, `anon` sin privilegios.
- `tallas`: la migración elimina todas las políticas previas y crea cuatro. Los privilegios de tabla se mantienen para `authenticated` porque PostgreSQL no distingue roles de aplicación.
- UPDATE/DELETE denegados por RLS afectan a 0 filas, no devuelven error; `tallas-api.ts` lo detecta con `.select('id')`.

## Edge Function admin-users

- `list`, `create`, `update`, `delete`.
- Variables: `SUPABASE_URL`; publicable desde `SUPABASE_PUBLISHABLE_KEYS.default` → `SUPABASE_ANON_KEY` → `SUPABASE_PUBLISHABLE_KEY`; secreta desde `SUPABASE_SECRET_KEYS.default` → `SUPABASE_SERVICE_ROLE_KEY`. Si falta alguna: 500 `misconfigured` y log solo con estados (`ok`/`missing`), nunca valores. Las claves nuevas no son JWT: el cliente administrativo envía la secreta solo en `apikey`; un `Authorization: Bearer` con `sb_secret_...` hace que PostgREST use el rol `anon` y devuelva `42501`. Si la secreta coincide con la publicable, se rechaza.
- Valida `Authorization: Bearer`, ejecuta `getUser(jwt)` y lee el rol con el cliente privilegiado de servidor, filtrando exclusivamente por el UUID que devolvió `getUser`. La autorización no depende de RLS.
- Exige `role === 'admin'`; después usa `service_role` solo en servidor.
- Zod `.strict()`; correo normalizado; contraseñas nunca se devuelven ni registran.
- `createUser` usa `email_confirm: true` (decisión explícita de aprovisionamiento administrativo).
- Compensaciones: eliminar cuenta recién creada si falla el perfil; revertir correo si falla el perfil; informar estado parcial si la compensación falla.
- No permite autodegradarse el rol ni autoeliminarse. El último Admin está protegido por BD.

## Frontend

- `AuthProvider`: sesión + perfil; estados `loading`, `ready`, `missing`, `invalid`, `error`.
- `RequireAuth` no renderiza contenido protegido sin perfil válido.
- `RequireRole` protege módulos; `/usuarios` solo Admin.
- `getNavGroupsForRole()` filtra el menú por rol y lo agrupa por `group` (`pedidos`, `operacion`, `finanzas`, `administracion`); la separación visual entre grupos es `--nav-group-gap` en `src/styles/app-shell.css` (20 px por defecto).
- Claves de caché: `['current-user-profile', userId]`, `['admin-users']`, `['tallas', userId]`, `['empresas', userId]`, `['tipos-prenda', userId]`, `['productos', userId]`.
- Módulo Empresas: mismo patrón que Tallas (servicio, hooks TanStack Query, formulario RHF + Zod, tabla y modales). Solo `admin` y `manager` ven y ejecutan el CRUD; `user` solo consulta. La normalización UPPERCASE se aplica al escribir, en el esquema Zod y en la API antes de enviar.
- Módulo Tipos de prenda: mismo patrón que Empresas, con lectura para los tres roles y escritura solo para `admin`/`manager`. El formulario usa `useFieldArray` para agregar y eliminar nombres de medidas; el estado de cada medida se normaliza a UPPERCASE con `setValueAs` en el propio campo y el valor visible se normaliza en el evento, mientras que el recorte de espacios se aplica al perder el foco. **Nunca** se llama `setValue('medidas', …)` ni `replace`/`reset` del array mientras se escribe: React Hook Form emite el evento `array`, `useFieldArray` regenera todos los `field.id` y las filas se remontan perdiendo el foco. Las filas usan `key={field.id}`. Zod rechaza medidas vacías o duplicadas y la API envía siempre `string[]`. La tabla muestra las medidas como `pill` y `Sin medidas` cuando el array está vacío.
- Tallas, Empresas y Tipos de prenda comparten `RowActionsMenu`: Subir, Bajar, Subir al principio, Bajar al final, Editar y Eliminar. Las cuatro acciones de movimiento llaman a una sola RPC, invalidan la consulta `['tallas'|'empresas'|'tipos-prenda', userId]` y deshabilitan las acciones mientras hay una operación o recarga pendiente. La lista se filtra localmente sin cambiar el orden de `"order"`.
- La caché se limpia al cerrar sesión y al cambiar de usuario.
- `Modal` compartido (una sola implementación para todos los módulos): el overlay alinea arriba y `.modal` es una columna flex con `max-height: calc(100dvh - 2*gap)` y `margin-block: auto`; solo `.modal__body` desplaza (`overflow-y: auto`, `min-height: 0`). Así los formularios largos (medidas o variantes) se recorren completos y el encabezado y el pie permanecen visibles. Los selectores anidados siguen usando portales y el formulario ignora su cierre mientras hay un selector abierto.
- Campo de contraseña reutilizable `src/components/PasswordInput.tsx`: alterna `type` entre `password` y `text` con estado local (sin persistencia), usa `type="button"`, `aria-label`/`aria-pressed`/`aria-controls`, restaura el cursor y evita el cambio de foco con `onMouseDown`. Se usa en `LoginPage` y `UserFormModal`; el formulario de usuario solo tiene un campo de contraseña (sin confirmación).

## Cuentas Bancarias y pagos (2026-12-14, solo local)

- Migración base `20261214000000_create_cuentas_bancarias_pagos.sql` y migración incremental `20261214000100_eliminar_anulacion_pagos.sql` (solo local). `public.cuentas_bancarias` mantiene el patrón de catálogos (nombre canónico, `"order"`, EFECTIVO protegido) y `reorder_cuenta_bancaria`.
- `public.pagos` es el modelo definitivo sin anulación: `id`, `pedido_id`, `cuenta_bancaria_id`, `monto numeric(12,0) > 0`, `fecha_pago date`, `created_by`, `updated_by`, marcas de tiempo. FK `pedido_id → pedidos.id` y `cuenta_bancaria_id → cuentas_bancarias.id` con `ON DELETE RESTRICT`; no existen `anulado`, `anulado_at`, `anulado_by`, índice parcial ni trigger de bloqueo de borrado. `authenticated` solo tiene `SELECT` sobre `pagos`.
- `create_pedido_with_items(..., p_items, p_pagos)` acepta solo `insert`. `update_pedido_with_items(..., p_items, p_pagos, p_pagos_eliminar_ids uuid[])` acepta `insert`/`update` y ejecuta `DELETE` físico de los UUID indicados dentro de la misma transacción con el pedido bloqueado por `FOR UPDATE`. Se valida pertenencia al pedido, duplicados y solapamiento; el total abonado es `SUM(pagos.monto)`.
- Frontend: el modal de Pedidos mantiene los pagos en estado local; «Eliminar pago» marca el UUID en `pagosEliminarIds` y actualiza panel/totales sin tocar Supabase; «Guardar pedido» envía `p_pagos_eliminar_ids`; «Cancelar» descarta todo. La interfaz visual no cambió.
- Snippets manuales: `20261214_eliminar_anulacion_pagos.sql` (idempotente, elimina pagos `anulado = true` y retira el modelo anterior), `20261214_cuentas_bancarias_pagos.sql` (instalación limpia) y `20261214_recrear_cuenta_efectivo.sql`.

## Bootstrap del primer Admin

Manual y autorizado: crear/localizar la cuenta Auth, obtener su UUID de `auth.users`, insertar el perfil con `role = 'admin'` desde el SQL Editor autorizado, verificar la coincidencia y probar el acceso. No se versionan credenciales ni UUID reales.

## Validación local (2026-12-12)

- Supabase CLI 3.6.0 + Docker 29.10.1; `supabase start`, `db reset --local` y `test db` ejecutados.
- 6 migraciones aplicadas en local; `public.users`, `public.tallas`, `public.empresas`, `public.tipo_prenda`, `public.productos` y `public.producto_variantes` existen con sus políticas, triggers y RPC. El esquema local se actualizó con `supabase/snippets/20261213_add_catalog_order.sql` sin `db reset`, con las migraciones `20261213000200`, `20261213000300` y `20261213000400` mediante `supabase migration up`; el snippet de catálogos se validó dos veces (idempotente) y la inicialización determinista se probó en una tabla temporal (`S,L,M` por `created_at`, no por nombre). El snippet `20261213_add_tipos_prenda.sql` se ejecutó dos veces sobre la tabla existente sin errores.
- 328/328 aserciones pgTAP aprobadas (9 archivos: `users`, RLS de users, tallas, guardrails, empresas, orden de catálogos, tipos de prenda, productos y límite de medidas con 12 aserciones).
- Productos: se probaron creación transaccional, normalización, unicidad, talla repetida, precio/stock inválidos, payload no permitido, mínimo de una variante con `SET CONSTRAINTS ALL IMMEDIATE`, borrado en cascada sin bloquear el invariante, `updated_at`, FKs RESTRICT y la matriz Admin/Manager/User/anon. La integración HTTP `npm run test:productos:local` obtuvo **37/37 PASS**.
- Límite de medidas: 12 aserciones pgTAP (0, 1, 9 y 10 permitidas; 11 rechazada al crear y al actualizar; duplicados intactos; CHECK válido con triggers desactivados) y **42/42** comprobaciones HTTP de catálogos, que incluyen crear con 10, rechazar 11 al crear y al editar, conservar 10 tras el intento y reducir a 9.
- Tipos de prenda: el trigger y la restricción canónica rechazan arrays con objetos, números o arrays anidados, medidas vacías y duplicados con distinta capitalización; el `"order"` enviado por el cliente se ignora y la RPC responde `42501` para `user` y `anon`.
- Prueba HTTP local (solo lectura): `GET /rest/v1/tipo_prenda` y `POST /rest/v1/rpc/reorder_tipo_prenda` sin autenticación responden `401` en `127.0.0.1:54321`. No se creó una prueba HTTP con tokens por rol para este módulo; la matriz de permisos se validó con pgTAP.
- 37/37 comprobaciones HTTP de RLS/orden/normalización de Tallas/Empresas aprobadas con `npm run test:catalogs:local` (REST directo con tokens Admin/Manager/User y sin autenticación; incluye `order=order.asc` y RPC).
- 41/41 comprobaciones de integración de `admin-users` aprobadas con cuentas temporales (`supabase/tests/edge/admin-users.local.mjs`). El script solo acepta `127.0.0.1:54321`/`localhost` y limpia las cuentas temporales; conserva `rbac-local-admin@prismar.test`.
- El runtime local declara `verifyJWT: true` para `admin-users`.
- Validado: rol degradado invalida permisos con el mismo JWT (403); cuenta Auth eliminada (401/403); perfil eliminado con JWT válido (403).
- 2026-12-12, tras el 403 remoto reportado: el rol se lee con el cliente de servidor por el UUID validado; **41/41 PASS** y prueba de humo (sin perfil → `403 profile_missing`; `manager` → `403 forbidden`).
- Pendiente: aplicar/desplegar en remoto, bootstrap remoto y prueba visual de la interfaz.
