# AUDITORÍA TÉCNICA INTEGRAL — PRISMAR SUITE

**Seguridad, integridad de datos, consumo de Supabase, rendimiento y funcionamiento**

| Dato | Valor |
|---|---|
| Fecha de auditoría | 2026-12-14 (informe original) |
| Actualización vigente | **2026-12-15** — commit `71e4755` (vista «Ver pedido», QR real hacia `/pedido/:id`, pagos en pedidos entregados). Resultados actuales en §16 |
| Rama activa | `development` (seguimiento de `origin/development`) |
| Commit auditado | `37d1262` — «feat: agrega todo el modulo de cuentas bancarias, pagos por pedido, migraciones sql y testings…» (informe original); `71e4755` en la actualización §16 |
| Árbol de trabajo | Limpio al inicio de cada revisión; al cierre de la actualización §16 se modificaron únicamente los tres documentos |
| Rama `main` | `848e82e` (2026-12-11), **38 commits por detrás** de `development` al 2026-12-15; no contiene `.github/workflows/` ni `wrangler.jsonc` |
| Entorno | Windows, Node v22.22.3, npm 10.9.8, Supabase CLI 3.6.0, Docker 29.10.1 con stack local activo en `127.0.0.1:54321/54322` |
| Alcance | `src/`, `supabase/` (migraciones, snippets, Edge Function, pruebas), dependencias y lockfile, `.gitignore`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `wrangler.jsonc`, `.github/workflows/`, `dist/` generado, PostgreSQL local (solo lectura), documentación (`README.md`, `mejoras.md`, `DESIGN.md`, `PRODUCT.md`) |
| Acceso remoto | **No disponible ni utilizado**. No se ejecutó `db push`, `migration up --linked`, `functions deploy`, `wrangler deploy`, SQL remoto ni cambios en Cloudflare/Supabase remoto |
| Operaciones en producción | **Ninguna** |
| Modificaciones funcionales | **Ninguna**. En la revisión original se creó este informe y se actualizaron `README.md` y `mejoras.md`; en la actualización §16 se actualizaron los tres documentos |
| Pruebas ejecutadas | `npm run lint`, `npx tsc -b`, `npm run build`, `npm audit`, `npm ls --depth=0`, `npm outdated`, `npm run test:db`, `npm run test:functions:local`, `npm run test:catalogs:local`, `npm run test:productos:local`, `npm run test:pedidos:local`, `npm run test:cuentas-pagos:local`, consultas SQL de solo lectura y una prueba HTTP local con la clave anónima (corresponde al 2026-12-14; ver §16 para las pruebas del 2026-12-15) |

> **Nota de vigencia:** las secciones 1 a 15 conservan la auditoría del 2026-12-14 con correcciones puntuales de hechos ya superados. La **auditoría vigente al 2026-12-15** (commit `71e4755`) está en **§16** e incluye la vista «Ver pedido», el QR real, los pagos en pedidos entregados, el resultado real de pgTAP y los hallazgos nuevos.

---

## 1. Resumen ejecutivo

### 1.1 Estado general

La aplicación está en un estado funcional y de seguridad **razonablemente sólido para su alcance actual** (gestión interna de catálogos, productos, pedidos, cuentas bancarias y pagos). El núcleo de autorización está bien resuelto: la fuente de verdad del rol es `public.users`, RLS está habilitado en las 10 tablas públicas con 34 políticas por rol, `anon` no tiene privilegios de tabla, las operaciones sensibles pasan por RPC `SECURITY DEFINER` con validación explícita de rol y `search_path = ''`, y la Edge Function `admin-users` valida JWT y rol con el cliente de servidor.

**No se identificó ninguna vulnerabilidad crítica ni alta nueva explotable en local.** La única severidad alta sigue siendo condicional al proyecto remoto (SEC-01): el estado real de migraciones, RLS, privilegios, Auth y la versión desplegada de `admin-users` no puede verificarse desde este entorno.

Se registraron **13 hallazgos nuevos** (10 de prioridad baja y 3 informativos), **2 actualizaciones de evidencia** (SEC-07 y SEC-08) y actualizaciones de cifras/estado en hallazgos existentes. Ningún hallazgo nuevo es crítico ni alto.

### 1.2 Principales riesgos

1. **Estado remoto no verificado** (SEC-01, Alta condicionada): migraciones, políticas efectivas, privilegios manuales de `service_role` y versión activa de `admin-users`.
2. **Endurecimiento pendiente**: CORS comodín y ausencia de `Cache-Control: no-store` en `admin-users`; sin CSP ni cabeceras de seguridad (`public/_headers` no existe); sin manejo global de sesión expirada; sin recuperación de contraseña; sin auditoría administrativa.
3. **Pipeline de despliegue**: no está en `main`, no valida pull requests, no ejecuta pruebas ni `npm audit`, el paso de TypeScript es un no-op y las acciones se referencian por etiqueta mutable.
4. **Integridad y mantenibilidad**: triggers diferidos por fila con agregados repetidos en Pedidos (DB-12), `vite-env.d.ts` ignorado por Git (ARCH-16), comentario contradictorio sobre privilegios de `pedido_items` (DB-13), validación de tipos laxa en RPC de Productos (VAL-07).

### 1.3 Seguridad

- Sin vulnerabilidades críticas ni altas confirmadas en local. RLS verificada directamente en PostgreSQL: 34 políticas, todas para `authenticated`, **ninguna con `USING (true)` o `WITH CHECK (true)`**; RLS activo en las 10 tablas (`relforcerowsecurity = false` por diseño).
- `anon` sin privilegios de tabla; `authenticated` solo `SELECT` en `users`, `pedidos`, `pedido_items` y `pagos`.
- Funciones: 60 funciones públicas; solo 3 conservan EXECUTE para `PUBLIC`/`anon` (SEC-07/SEC-08). Se confirmó por HTTP local que `anon` puede invocar `tipo_prenda_medidas_canonical` (200, función pura sin acceso a datos); `enforce_last_admin` no es invocable por RPC.
- 28 funciones de trigger adicionales conservan EXECUTE para `authenticated` por privilegios por defecto de Supabase; una llamada directa falla porque son funciones de trigger (actualización de SEC-08).
- Sin secretos en el bundle (`service_role`: 0; `SUPABASE_SECRET`: 0; JWT: 0), sin `.env` versionado y sin coincidencias de credenciales en el árbol de HEAD.
- Sin vectores XSS encontrados (`dangerouslySetInnerHTML`, `innerHTML`, `eval`: 0). El módulo de impresión sanea caracteres de control (solo ASCII imprimible 0x20–0x7E y mapa CP850; el resto se sustituye por `?`), lo que descarta inyección de comandos ESC/POS a través de nombres de cliente o producto.

### 1.4 Eficiencia y consumo de Supabase

- El uso de caché es correcto (TanStack Query con claves por `userId`, `staleTime` 60 s, `gcTime` 5 min, `refetchOnWindowFocus: false` global y limpieza de caché al cerrar sesión/cambiar de usuario).
- **Consumo innecesario identificado**: la invalidación raíz `['pedidos', userId]` al guardar una edición provoca el refetch del detalle (2 consultas) y de los pagos del modal que se está cerrando (3 lecturas evitables por guardado, PERF-07); la apertura del modal de pedido descarga el catálogo completo de productos y variantes aunque no se abra el selector (hasta 6 solicitudes la primera vez, PERF-08); `retry: 1` global reintenta errores deterministas de cliente (PERF-09).
- `pedidos_resumen` y `usePedidosResumenQuery` existen pero no se consumen (los contadores se retiraron de la UI); documentación desactualizada (PED-10).
- `productos` y `producto_variantes` se descargan completos sin paginación (PROD-05 / PERF-03, vigentes). `list_pedidos` está paginado (25) y agrega totales en SQL; la búsqueda textual usa `ILIKE` sin trigram (PED-04, vigente).
- Índices: 34 índices verificados, alineados con las consultas reales; no se identificaron índices redundantes ni faltantes evidentes para el volumen actual.

### 1.5 Rendimiento del frontend

- Bundle único de **1.069,61 kB (gzip 294,89 kB)** y CSS **47,82 kB (gzip 8,70 kB)**, sin code splitting ni `React.lazy` (ARCH-05/PED-03 actualizados). El build transforma 3.519 módulos y avisa del chunk > 500 kB.
- `PedidoFormModal` (832 líneas) observa todo el array `items` con `useWatch` y recalcula totales/duplicados en cada pulsación; es una oportunidad de optimización acotada (se describe en la sección 11, sin hallazgo propio).
- Re-renderizados evitables y cálculos repetidos existen pero son acotados; no se identificó una degradación grave con el volumen actual.

### 1.6 Consumo y costos

- No se estiman importes monetarios: se desconoce el plan de Supabase/Cloudflare, el volumen de usuarios y la actividad real. Supabase Realtime y Storage están deshabilitados en local; no hay suscripciones en tiempo real.
- Factores de costo reales: lecturas de tablas completas de productos/variantes, `list_pedidos` agregado por página, invocaciones de `admin-users` (solo Admin) y transferencia del bundle (~295 kB gzip inicial).
- Cloudflare Workers solo sirve assets estáticos (5 archivos en `dist/`); sin lógica de Worker ni bindings.

### 1.7 Funcionamiento

- Autenticación, navegación, RBAC, catálogos, productos, pedidos, pagos, cuentas bancarias y administración de usuarios están implementados y cubiertos por pruebas locales: **684/684 pgTAP**, **41/41** `admin-users`, **42/42** catálogos, **37/37** Productos, **72/72** Pedidos, **54/54** Cuentas y Pagos.
- Limitaciones funcionales confirmadas: `Ver pedido` deshabilitado; Dashboard es un placeholder; no se pueden registrar pagos nuevos en pedidos ya entregados (PED-11); la clasificación «hoy» de Pedidos queda congelada hasta recargar (UX-08); el ticket imprime el total del listado y las líneas del detalle, con posible desfase si el listado está obsoleto (PED-12).
- Impresión térmica: implementación aislada y cuidadosa en la liberación de conexiones (Web Serial y Web Bluetooth); sin prueba física verificable desde este entorno. (Actualización 2026-12-14: pruebas remotas posteriores con Google Chrome en laptop Windows, laptop Windows 10 actualizada, tablet Android y teléfono Android: funcionando; entorno Apple probado con Chrome, Safari y Brave: incompatible.)

### 1.8 Calidad técnica e infraestructura

- Lint, TypeScript y build correctos; `npm audit`: 0 vulnerabilidades en 399 dependencias (29 prod, 371 dev/opcional).
- Documentación extensa (`README.md` 1.012 líneas, `mejoras.md` 1.123 líneas, `DESIGN.md`, `PRODUCT.md`); esta auditoría corrigió afirmaciones desactualizadas (contadores de Pedidos, número de migraciones/snippets, tamaño del bundle, estado de commit y de ramas).
- Deuda técnica conocida y registrada: sin pruebas de frontend/E2E, sin CI de validación, sin `strict` en TypeScript, sin Error Boundary, sin `.env.example`.

### 1.9 Conclusión ejecutiva

El sistema está **listo para seguir avanzando sobre la base local**, pero **no debe considerarse verificado en producción** hasta: (1) verificar y aplicar lo pendiente en Supabase remoto con autorización, (2) poner el pipeline en condiciones (acciones a SHA, environment, CI de validación), (3) endurecer el hosting (`public/_headers`) y (4) revisar la postura de sesión/auditoría. Ningún hallazgo nuevo exige detener el desarrollo; los de prioridad baja pueden abordarse de forma incremental.

---

## 2. Alcance de auditoría

### 2.1 Código inspeccionado

- **Frontend**: `src/App.tsx`, `src/main.tsx`, `src/lib/*`, `src/types/database.ts`, `src/components/*` y todos los módulos de `src/features/` (auth, tallas, empresas, tipos-prenda, productos, pedidos, pedidos/impresion, cuentas-bancarias, users), además de `src/styles/*` (revisión estructural) e `index.html`.
- **Base de datos**: 10 migraciones en `supabase/migrations/` (desde `20261212000000_create_users_rbac.sql` hasta `20261214000000_create_cuentas_bancarias_pagos.sql`), 6 snippets en `supabase/snippets/` y `supabase/config.toml`.
- **Edge Function**: `supabase/functions/admin-users/{index,http,operations,validation}.ts`.
- **Pruebas**: 11 archivos pgTAP (`supabase/tests/database/`) y 5 integraciones locales (`supabase/tests/edge/`).
- **Infraestructura**: `wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml`, `.gitignore`, `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `dist/` generado.

### 2.2 Base de datos y verificaciones SQL

Consultas **de solo lectura** al PostgreSQL local (`127.0.0.1:54322`): `pg_policies`, `pg_class`, `information_schema.role_table_grants`, `pg_proc` (ACL, `prosecdef`, `proconfig`), `pg_indexes`, `pg_trigger`, más consultas puntuales de comportamiento de casts de PostgreSQL. Una prueba HTTP local con la clave anónima contra PostgREST.

### 2.3 Pruebas ejecutadas

Detalle completo en la sección 12. Todas las suites locales se ejecutaron contra el stack local; los scripts rechazan hosts remotos (verificado en su código: solo `127.0.0.1`, `localhost` o `::1` en el puerto 54321).

### 2.4 Elementos no verificables

- Proyecto remoto de Supabase (migraciones aplicadas, políticas y privilegios efectivos, configuración de Auth, versión de `admin-users`, Storage).
- Cuenta y Worker de Cloudflare (dominio, cabeceras reales, token, versiones).
- Protección de rama y environments de GitHub.
- Comportamiento visual con sesión autenticada real y hardware de impresión física.
- Consumo real y facturación (sin métricas de producción).

### 2.5 Restricciones respetadas

No se modificó código fuente, SQL funcional, RLS, RPC, Edge Functions, configuración, dependencias, workflow ni Cloudflare/Supabase remoto. No se leyeron `.env`, `.env.*` ni `supabase/.temp`. No se ejecutó ningún despliegue ni migración remota. Los únicos archivos escritos son `AUDITORIA_TECNICA.md`, `README.md` y `mejoras.md`. La memoria local (`memory-bank/`) **no se actualizó** por restricción explícita de la tarea.

---

## 3. Auditoría de seguridad

### 3.1 Autenticación y sesiones

**Implementación observada** (`src/features/auth/AuthProvider.tsx`, `RouteGuards.tsx`, `use-profile.ts`, `profile-api.ts`, `LoginPage.tsx`):

- Supabase Auth con correo y contraseña; sesión persistida por `supabase-js` (almacenamiento del navegador por defecto) y renovada con refresh token. `src/lib/supabase.ts` no sobrescribe las opciones de auth.
- El provider se suscribe a `onAuthStateChange` y en paralelo llama a `getSession()`; ambos caminos actualizan `session` y `status` (carrera conocida, AUTH-01, sigue pendiente).
- Al quedar sin sesión se ejecuta `queryClient.clear()`; al cambiar de usuario también se limpia la caché (`lastUserIdRef`). `signOut()` cierra sesión y limpia la caché.
- El perfil se consulta en `public.users` con RLS (fila propia). Estados: `loading`, `ready`, `missing`, `invalid`, `error`; un perfil ausente, un rol no reconocido o un error bloquean el contenido protegido (`AccessBlocked`).
- `RequireAuth` exige sesión y perfil válido; `RequireRole` exige rol permitido; `RedirectIfAuthenticated` evita volver al login con sesión activa. La ruta comodín redirige a `/pedidos` y el rol `user` cae en `/tallas` sin bucles.
- No hay recuperación de contraseña, cambio por el propio usuario ni MFA (AUTH-02/AUTH-05).
- Sesión expirada: cada módulo traduce `PGRST301`/401 a mensajes locales; no hay `signOut` centralizado (SEC-04). El perfil se refresca al recuperar foco (`refetchOnWindowFocus: true`, `staleTime: 30 s`), lo que permite detectar cambios de rol o perfil sin recargar (PERF-04).
- El frontend **no es fuente de verdad de permisos**: aunque se manipule el estado o se llame a PostgREST directamente, RLS y las RPC autorizan en PostgreSQL.

### 3.2 Control de acceso y RBAC

Roles reales: `admin`, `manager`, `user` (replicados en `src/features/auth/roles.ts`, `CHECK users_role_check` y Zod de la Edge Function). Fuente de verdad: `public.users.role`; `user_metadata` no se usa.

Matriz verificada contra PostgreSQL local y pruebas:

| Recurso | anon | user | manager | admin |
|---|---|---|---|---|
| `users` | sin privilegios | SELECT propia fila | SELECT propia fila | SELECT todas |
| `tallas`, `empresas`, `tipo_prenda` | sin privilegios | SELECT | SELECT/INSERT/UPDATE/DELETE + reorder | igual manager |
| `productos`, `producto_variantes` | sin privilegios | 0 filas | SELECT/INSERT/UPDATE | + DELETE |
| `pedidos`, `pedido_items` | sin privilegios | 0 filas | SELECT + RPC (crear/editar/estado) | + `delete_pedido` |
| `cuentas_bancarias` | sin privilegios | 0 filas | SELECT/INSERT/UPDATE/DELETE + reorder | igual manager |
| `pagos` | sin privilegios | 0 filas | SELECT + RPC de pedidos | igual manager |

- Las rutas `/pedidos`, `/productos`, `/dashboard`, `/cuentas-bancarias` y `/cuentas` están bajo `RequireRole(BUSINESS_ROLES)`; `/usuarios` bajo `RequireRole(ADMIN_ROLES)`; `/tallas`, `/empresas` y `/tipos-de-prenda` son accesibles a cualquier perfil válido (lectura para `user`).
- Las páginas de catálogo y tablas ocultan botones de escritura a `user` (`canManage`), pero la autorización efectiva es RLS/RPC (verificado en pgTAP e integraciones HTTP con tokens por rol).
- No se encontró escalada de privilegios: no existen políticas ni privilegios de escritura de `authenticated` sobre `users`; las funciones de administración de usuarios solo existen en la Edge Function con clave secreta.

### 3.3 Auditoría RLS

Verificado en local (`pg_policies`, `pg_class`):

- 10 tablas con `relrowsecurity = true` y `relforcerowsecurity = false` (FORCE no debe activarse: rompería `current_app_role()`, DB-07).
- **34 políticas**, todas `TO authenticated`, ninguna `USING (true)` ni `WITH CHECK (true)`:
  - `users`: 1 política SELECT (`id = auth.uid() OR current_app_role() = 'admin'`); sin INSERT/UPDATE/DELETE.
  - `tallas`, `empresas`, `tipo_prenda`: 4 políticas cada una (SELECT admin/manager/user; INSERT/UPDATE/DELETE admin/manager).
  - `productos` y `producto_variantes`: 4 cada una (SELECT/INSERT/UPDATE admin/manager; DELETE solo admin).
  - `pedidos`: 4 (SELECT/INSERT/UPDATE admin/manager; DELETE solo admin). `pedido_items`: 4 (todas admin/manager).
  - `cuentas_bancarias`: 4 (admin/manager). `pagos`: 1 SELECT (admin/manager).
- `anon` no tiene privilegios de tabla (PostgREST responde `42501` antes de evaluar RLS).
- `authenticated` conserva CRUD de tabla en catálogos, Productos y Cuentas Bancarias; en `users`, `pedidos`, `pedido_items` y `pagos` solo `SELECT`. En `pedidos`/`pedido_items` las políticas de INSERT/UPDATE/DELETE existen pero son inalcanzables porque el privilegio de tabla está revocado (defensa en profundidad; ver DB-13 sobre el comentario contradictorio).
- No se identificaron IDOR: las tablas de negocio no tienen filas por usuario; las RPC validan pertenencia de líneas y pagos al pedido y de variantes al producto.

### 3.4 Auditoría de RPC y funciones SQL

- 60 funciones en `public`. `SECURITY DEFINER` verificadas: `current_app_role()`, `enforce_last_admin()`, `create_pedido_with_items(...)`, `update_pedido_with_items(...)`, `set_pedido_activo(uuid, boolean)` y `delete_pedido(uuid)`. Todas declaran `search_path = ''` (confirmado en `pg_proc.proconfig`) y usan referencias calificadas.
- Las RPC de Pedidos validan `current_app_role() in ('admin','manager')` (y `= 'admin'` en `delete_pedido`) antes de escribir; los parámetros JSON se validan con funciones tipadas y sin SQL dinámico (`pedido_items_payload`, `pagos_payload`, `pedido_item_catalogo`, `producto_variantes_payload`).
- `delete_pedido` usa `set_config('prismar.autoriza_borrado_pedido','on', true)` (transaccional) para permitir el borrado en cascada de líneas de un pedido entregado (ver SEC-12).
- RPC de lectura `list_pedidos` y `pedidos_resumen`: `SECURITY INVOKER`, validan rol y parámetros; `list_pedidos` escapa comodines de `ILIKE` y usa SQL estático.
- `reorder_talla/empresa/tipo_prenda/cuenta_bancaria`: `SECURITY INVOKER`, rol explícito, `search_path = ''`, `pg_advisory_xact_lock` para serializar con las altas.
- Permisos de ejecución (verificados en `pg_proc`):
  - RPC de negocio y helpers de validación: EXECUTE solo `authenticated` (+ propietario y `service_role`), sin `PUBLIC` ni `anon`.
  - Funciones de trigger: 28 conservan EXECUTE para `authenticated` por privilegios por defecto de Supabase, además de las 3 con `PUBLIC`/`anon`; una llamada directa falla por ser funciones de trigger (SEC-08 actualizado).
  - `public.tipo_prenda_medidas_canonical(jsonb)`: conserva EXECUTE para `PUBLIC` y `anon`; **confirmado por HTTP local** que `anon` puede invocarla vía PostgREST (HTTP 200, `true`). Es una función pura sin acceso a datos; el impacto es consumo de CPU con JSON arbitrario (SEC-07 actualizado).
  - `enforce_last_admin()` no es invocable por RPC (PostgREST devolvió `PGRST202` al buscar la firma).
  - `pedido_items_payload`, `pedido_item_catalogo` y `pagos_payload`: sin EXECUTE para `authenticated` ni `anon`.

### 3.5 Supabase, PostgREST y secretos

- Solo se usa la clave publicable en el frontend (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). La clave secreta solo existe en el entorno de `admin-users`.
- Bundle de producción (`dist/assets/index-*.js`): 0 apariciones de `service_role`, `SUPABASE_SECRET` y `eyJhbGciOi`; `sb_secret_` aparece 1 vez (literal de detección de `supabase-js`) y `sb_publishable_` 2 veces (lógica de la librería). No contiene sourcemaps ni archivos del repositorio.
- `.env` está ignorado (`.gitignore:25`), nunca se versionó (`git log --all -- .env` vacío) y no se leyó su contenido. `git grep` en `HEAD` con patrones de JWT/`sb_secret_*`/`sbp_*` devolvió 0 coincidencias.
- No hay claves ni secretos en `wrangler.jsonc`, workflow ni migraciones.
- Datos expuestos legítimamente al frontend: catálogos, productos, pedidos, pagos y cuentas (solo Admin/Manager por RLS); perfiles propios y (Admin) todos los perfiles.
- `public.users` expone `email` a Admin (necesario para el módulo de usuarios) y la fila propia a cualquier usuario autenticado.

### 3.6 Edge Function `admin-users`

Verificado en `supabase/functions/admin-users/` e integración local 41/41:

- Acepta solo `POST` (405 al resto) y responde `OPTIONS` para CORS.
- Exige `Authorization: Bearer` y valida con `callerClient.auth.getUser(accessToken)` (cliente con clave publicable y el JWT del solicitante).
- Lee el rol en `public.users` con el cliente privilegiado filtrando por el UUID devuelto por `getUser` (no depende de RLS ni de datos del frontend); exige `role === 'admin'` y distingue `profile_missing` / `profile_unavailable` / `forbidden`.
- Zod `.strict()` en todas las acciones; acciones permitidas `list|create|update|delete`; no admite campos extra; contraseña 8–72; UUID; correo normalizado a minúsculas; no devuelve contraseñas ni tokens.
- Cliente administrativo: la clave secreta nueva (`sb_secret_...`) viaja solo en `apikey` (se elimina `Authorization` si coincide con la secreta); las claves legacy JWT sí se envían como Bearer. Rechaza configuraciones donde la clave secreta coincide con la publicable y responde `500 misconfigured` sin exponer valores.
- Compensaciones: borra la cuenta Auth si falla el perfil; revierte el correo si falla el perfil; informa de estados parciales (contraseña no reversible). No permite auto-eliminación ni autodegradación; el último Admin está protegido por la Edge Function y por el trigger `enforce_last_admin`.
- Pendientes de endurecimiento confirmados: CORS `*` sin `Vary: Origin` (SEC-02), respuestas sin `Cache-Control: no-store` (SEC-10), sin rate limiting propio verificado (EDGE-01), listado sin paginación (DB-04, `max_rows = 1000`).
- El nuevo módulo de pagos no amplía la superficie de `admin-users`; al eliminar una cuenta, las FKs `pagos.created_by/updated_by/anulado_by` usan `ON DELETE SET NULL`, por lo que la eliminación no se bloquea pero se pierde la atribución (DB-14).

### 3.7 Validación de datos (frontend, Zod y PostgreSQL)

- Cada formulario usa React Hook Form + resolver Zod propio (`src/lib/zod-resolver.ts`) y la API/PostgreSQL repiten la validación (defensa en profundidad).
- Límites alineados y verificados: nombres de catálogo (40/120/80), medidas de tipo de prenda (máx. 10, 1–60), nombre de producto (1–120), precio `numeric(12,0)` 0–999.999.999.999, stock `integer` ≥ 0 o NULL, nombre de cliente 1–120 en MAYÚSCULAS, teléfono E.164, fecha `date`, medidas de línea (objeto, claves UPPERCASE 1–60, valores vacíos permitidos 0–60, máx. 10), nombre/número/RUT/titular/correo de cuenta bancaria, monto de pago entero > 0, fecha de pago, usuarios (80/254/contraseña 8–72).
- **VAL-07 (nueva, Baja)**: `producto_variantes_payload(jsonb, boolean)` no exige que `stock` o `precio` sean de tipo JSON número; `(v_item ->> 'stock')::integer` acepta la cadena JSON `"5"` como 5 y `(v_item ->> 'precio')::numeric` acepta `"1000"`. Los decimales se rechazan (PostgreSQL devuelve `22P02` al castear texto `"1.5"` a `integer`, y el precio tiene comprobación `<> trunc`). Solo es alcanzable llamando a la RPC directamente; la UI envía números.
- Los triggers, checks canónicos e índices únicos cubren los casos de concurrencia y normalización (mayúsculas, espacios, duplicados) aunque el frontend se omita.
- Las medidas de `pedido_items` son libres (claves UPPERCASE) y no se contrastan con la plantilla del tipo de prenda; es una decisión funcional documentada (PRODUCT.md §6).
- `pedido_items_payload` sí valida el tipo de `cantidad` (número JSON entero 1–2147483647) y `pagos_payload` valida tipo y rango de `monto`, UUID de cuenta/pago y formato de `fecha_pago`.

### 3.8 Seguridad del frontend e impresión

- Sin `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` ni `window.open` en `src/`. React escapa el contenido; `PedidoTicketPreview` usa `src` con un data URL generado localmente.
- Sin `localStorage`/`sessionStorage`/cookies propias; la sesión la gestiona `supabase-js` por defecto (almacenamiento del navegador), expuesto a XSS si existiera una inyección (no se encontró).
- Los parámetros de ruta son ids UUID consumidos por PostgREST parametrizado; no se construyen consultas por concatenación.
- El módulo de impresión (`src/features/pedidos/impresion/`): `encodeCP850` solo deja pasar ASCII imprimible (0x20–0x7E) y caracteres españoles mapeados; cualquier otro carácter (incluido ESC 0x1B) se sustituye por `?`, por lo que datos de cliente/producto no pueden inyectar comandos ESC/POS. Los transportes liberan `writer`/puerto y GATT en `finally`, al cerrar el modal y al desmontar; no persisten dispositivos ni MAC.
- No hay cabeceras CSP en el repositorio (SEC-03/CF-01); la sesión persistida en el navegador es el principal activo expuesto ante un eventual XSS.

### 3.9 Hosting y cabeceras del navegador

- `wrangler.jsonc`: Worker `prismar-suite` solo de assets (`./dist/`, fallback SPA). Sin bindings, sin secretos, sin lógica de servidor.
- `public/_headers` no existe: no hay CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` ni protección contra framing desde el repositorio (SEC-03, CF-01). Los assets con hash se sirven con revalidación por defecto (CF-03).
- `index.html` declara `lang="en"` y no incluye meta description (A11Y-02).
- No se verificó el comportamiento real del dominio desplegado.

---

## 4. Auditoría de base de datos

### 4.1 Modelo y relaciones

- 10 tablas en `public`: `users`, `tallas`, `empresas`, `tipo_prenda`, `productos`, `producto_variantes`, `pedidos`, `pedido_items`, `cuentas_bancarias`, `pagos`.
- Relaciones: `users.id → auth.users.id` (CASCADE); `productos.tipo_prenda_id → tipo_prenda.id` y `productos.empresa_id → empresas.id` (RESTRICT); `producto_variantes.producto_id → productos.id` (CASCADE) y `.talla_id → tallas.id` (RESTRICT); `pedidos.empresa_id → empresas.id` (RESTRICT); `pedido_items.pedido_id → pedidos.id` (CASCADE); `pagos.pedido_id → pedidos.id` y `.cuenta_bancaria_id → cuentas_bancarias.id` (RESTRICT); `pagos.created_by/updated_by/anulado_by → auth.users.id` (SET NULL).
- `pedido_items` es copia histórica sin FK al catálogo de productos (decisión funcional correcta, no se recomienda cambiarla).
- `numero_pedido` es `IDENTITY ALWAYS` desde 100001, único e inmutable (trigger `prevent_pedido_numero_update`); la secuencia no retrocede (huecos intencionales).

### 4.2 Restricciones, triggers e índices

- Checks canónicos en todos los catálogos/productos/pedidos/cuentas; `medidas jsonb` con checks canónicos respaldados por funciones `IMMUTABLE`; montos y precios `numeric(12,0)`; `cantidad >= 1`; EFECTIVO protegido por checks, índice único parcial y trigger; pagos con check de anulación coherente.
- 33 triggers verificados en local (normalización, `"order"`, timestamps con `clock_timestamp()`, propagación de `updated_at` de líneas/variantes al padre, guardas de pedido entregado, pagos anulados, EFECTIVO, último Admin).
- 34 índices verificados (PK/UNIQUE incluidos): `pedidos_categoria_idx`, `pedidos_orden_idx`, `pedidos_empresa_id_idx`, `pedido_items_pedido_id_idx`, `pagos_pedido_id_idx`, `pagos_cuenta_bancaria_id_idx`, `pagos_activos_pedido_idx` (parcial), `productos_updated_at_idx`, FKs de productos/variantes, unicidad de nombres/orden.
- **DB-12 (nueva, Baja)**: los constraint triggers diferidos son `FOR EACH ROW` y re-ejecutan agregados completos: `pedidos_integridad` (AFTER INSERT/UPDATE en `pedidos`), `pedido_items_integridad` (AFTER I/U/D en `pedido_items`), `pagos_integridad` y `pedido_items_pagos_integridad`; además `touch_pedido_from_item` actualiza `pedidos.updated_at` por cada línea, lo que encola también `pedidos_integridad`. Guardar un pedido con N líneas ejecuta del orden de 3N comprobaciones diferidas, cada una sumando líneas y pagos del pedido: coste potencial O(N²). Con pedidos típicos es despreciable; conviene medirlo antes de pasar a triggers por sentencia o una comprobación única.
- **DB-13 (nueva, Baja)**: el comentario de `20261213000500_create_pedidos_secure.sql` (sección «RLS y privilegios») afirma que Manager conserva DELETE sobre `pedido_items`; en realidad `revoke all ... from authenticated` deja `authenticated` solo con `SELECT`. Inconsistencia documental que puede inducir a error sobre los privilegios reales.
- **DB-14 (nueva, Informativa)**: las FKs de atribución de `pagos` usan `ON DELETE SET NULL`; al eliminar una cuenta de usuario se pierde quién creó/editó/anuló el pago. Es coherente con no bloquear la baja de cuentas, pero reduce la auditabilidad (relacionado con SEC-05).

### 4.3 Transacciones y concurrencia

- Alta/edición de pedido y pagos y de productos/variantes ocurren en RPC transaccionales; edición de pedido bloquea la fila con `SELECT ... FOR UPDATE`.
- Altas de catálogos y reordenamientos se serializan con `pg_advisory_xact_lock` propio de cada tabla; el `"order"` asignado por trigger ignora el valor del cliente.
- `pagos` no tiene escritura directa para `authenticated`; el borrado físico está bloqueado por trigger; los anulados no se editan ni reactivan (trigger + validación en RPC).
- Integridad financiera diferida (`assert_pedido_pagos_integridad`): el total abonado no puede superar `SUM(precio × cantidad)` del pedido. La RPC recalcula total y abonado dentro de la transacción antes de aplicar operaciones.
- Concurrencia de numeración: `IDENTITY` con `NO CYCLE`; las pruebas HTTP cubren creación concurrente de 8 pedidos sin duplicados.

### 4.4 Migraciones y snippets

- 10 migraciones en orden cronológico coherente (RBAC → catálogos → límite de medidas → Productos → Pedidos → nombre/medidas → cantidad → Cuentas/Pagos). Las migraciones crean tablas desde cero (documentado DB-08); para bases existentes hay 6 snippets idempotentes.
- Se comparó la migración `20261214000000` con su snippet `20261214_cuentas_bancarias_pagos.sql`: mismos 79 objetos/grants, con variantes `create or replace`/`if not exists` para idempotencia; ambos eliminan las firmas antiguas sin `p_pagos` de las RPC de Pedidos. No se detectó divergencia funcional.
- Aplicar el snippet sobre una base con las firmas antiguas de Pedidos requiere ejecutarlo completo (incluye los `drop function`); ejecutar solo partes dejaría overloads sin validación financiera. Está documentado en la cabecera del snippet; no es un defecto del archivo.
- Pruebas pgTAP (11 archivos, 684 aserciones) e integraciones HTTP cubren RLS, normalización, orden, límites, invariantes, reglas financieras y concurrencia; todas pasan en local.

---

## 5. Consumo y eficiencia de Supabase

### 5.1 Inventario de consultas por módulo

| Módulo | Operación | Tipo | Observación |
|---|---|---|---|
| Auth/perfil | `getSession` (local), `onAuthStateChange`, `select users` | 1 lectura por sesión + 1 al enfocar pestaña si expiró `staleTime` (30 s) | `refetchOnWindowFocus: true` solo en perfil |
| Tallas/Empresas/Tipos | `select` completo ordenado por `"order"` | 1 lectura por página (catálogo pequeño) | Mutaciones: 1 escritura/RPC + 1 refetch |
| Productos | `select productos` + `select producto_variantes` (2 consultas en paralelo) | 2 lecturas por carga | Descarga completa sin paginar; también la usa el modal de pedido |
| Productos | `create/update_producto_with_variantes` | 1 RPC por guardado + refetch 2 lecturas | `setProductoActivo`/`deleteProducto` directos con `.select('id')` |
| Pedidos | `list_pedidos` (paginado 25, agregado `SUM(precio×cantidad)`, `count(*) over()`) | 1 RPC por página/filtro/búsqueda | Sin `keepPreviousData`: cada cambio muestra skeleton |
| Pedidos | `pedidos_resumen` | **0 lecturas: no se usa en la UI** (PED-10) | RPC y hook disponibles |
| Pedido detalle | `select pedidos` + `select pedido_items` (2 en paralelo) | 2 lecturas al editar o imprimir | Sin N+1 |
| Pagos | `select pagos` del pedido (`anulado=false`) | 1 lectura al editar | Índice parcial `pagos_activos_pedido_idx` |
| Pedidos (guardar) | `create/update_pedido_with_items` | 1 RPC (pedido + líneas + pagos en una transacción) | Ver PERF-07 sobre refetch al guardar |
| Pedidos (estado/borrar) | `set_pedido_activo` / `delete_pedido` | 1 RPC + refetch listado | |
| Cuentas bancarias | `select cuentas_bancarias` + `cuentas_bancarias_con_pagos()` | 2 lecturas por página | Evita N+1 al decidir si se puede eliminar |
| Usuarios | Edge Function `list` | 1 invocación (2 lecturas de tabla en servidor: rol + perfiles) | Solo Admin; sin paginación |
| Impresión | detalle del pedido | 0 o 2 lecturas | Reutiliza caché si el detalle ya se consultó |

### 5.2 TanStack Query

- Claves con `userId` en catálogos, productos, pedidos, cuentas y perfil; `['admin-users']` es la excepción conocida (FE-01, mitigada por `queryClient.clear()`).
- `staleTime` global 60 s, `gcTime` 5 min, `retry: 1`, `refetchOnWindowFocus: false`; perfil con `staleTime` 30 s y foco activo.
- Las claves de Pedidos incluyen categoría, búsqueda, fecha de referencia y página; cambiar de filtro no reutiliza resultados de otra categoría (correcto).
- Invalidaciones amplias: `pedidosKeys.all(userId)` invalida también `detail` y `pagos` activos del modal abierto (PERF-07). En catálogos/Productos/Cuentas la invalidación de la raíz del módulo solo afecta a la lista activa.
- Los catálogos se descargan completos y se filtran en memoria (PERF-03/UX-04 vigentes); aceptable para el volumen actual.

### 5.3 RPC y operaciones transaccionales

- Las operaciones críticas ya están agrupadas: pedido + líneas + pagos en una RPC; producto + variantes en una RPC. No se detectaron viajes de red evitables en las escrituras.
- No hay N+1 en listados: `list_pedidos` devuelve total agregado por fila; `cuentas_bancarias_con_pagos()` resuelve las cuentas con pagos en una consulta.
- `fetchProductos` hace 2 consultas planas (productos y todas las variantes) y agrupa en memoria; no hace una consulta por producto (correcto), pero el volumen crece O(productos × tallas).

### 5.4 Consumo estimado por flujo (estructural, sin mediciones de producción)

| Flujo | Solicitudes a Supabase (estimación) | Problema | Optimización |
|---|---|---|---|
| Iniciar sesión | 2 (Auth + perfil) | — | — |
| Cargar App Shell → `/pedidos` (Admin/Manager) | 3 (sesión local, perfil, `list_pedidos`) | — | — |
| Abrir «Nuevo pedido» (primera vez en la sesión) | +6 (productos, variantes, tallas, tipos, empresas, cuentas) | Descarga catálogo completo aunque no se abra el selector | PERF-08: cargar productos/variantes/tallas/tipos solo al abrir el selector |
| Editar pedido (primera vez) | +9 (6 catálogos + pedido + líneas + pagos) | Igual que el anterior | PERF-08 |
| Abrir selector «Agregar producto» | 0 (usa caché) | — | — |
| Guardar edición de pedido | 5 (1 RPC + listado + detalle ×2 + pagos) | 3 refetch del modal que se cierra | PERF-07: invalidar solo listado (y resumen si se usara) |
| Guardar pedido nuevo | 2 (1 RPC + listado) | — | — |
| Desactivar/reactivar/eliminar pedido | 2 (1 RPC + listado) | — | — |
| Buscar pedido (debounce 300 ms) | 1 por pausa | `list_pedidos` agrega sobre el conjunto filtrado | PED-04: medir y evaluar `pg_trgm` si crece |
| Cambiar página de pedidos | 1 por página | Sin `keepPreviousData`, parpadeo de skeleton | Opcional: `placeholderData: keepPreviousData` |
| Abrir `/productos` | 5 (productos, variantes, empresas, tallas, tipos) | Descarga completa | PROD-05/PERF-03 |
| Abrir `/cuentas-bancarias` | 2 (cuentas + cuentas con pagos) | — | — |
| Abrir `/usuarios` | 1 Edge Function (+2 lecturas internas) | Sin paginación | DB-04 |
| Abrir `/tallas`, `/empresas`, `/tipos-de-prenda` | 1 cada uno | — | — |
| Guardar cualquier mutación | 1 escritura/RPC + refetch del módulo | — | — |
| Imprimir pedido | 0–2 (detalle) | — | — |
| Volver a la pestaña | +1 perfil (si expiró `staleTime`) | Intencional para detectar cambios de rol | PERF-04 |

> Las cifras son **estimación estructural** derivada del código; no se instrumentaron procesos de producción.

### 5.5 Índices y planificación

- Índices existentes cubren filtros y orden de `list_pedidos` (`pedidos_categoria_idx`, `pedidos_orden_idx`), FK de `pedido_items` y `pagos`, y el índice parcial de pagos activos.
- La búsqueda textual de `list_pedidos` usa `ILIKE '%...%'` sin índice trigram (PED-04); el número de pedido sí aprovecha el índice único (se compara como entero cuando la búsqueda es numérica o `PED-n`).
- `EXPLAIN` local con el volumen de prueba no aporta conclusiones representativas de producción; no se afirma que un índice «nunca se use».
- No se identificaron índices redundantes evidentes: los índices de FK coexisten con restricciones únicas que cubren prefijos (`producto_variantes (producto_id, talla_id)` cubre `producto_id`; `productos_empresa_id_idx` y `productos_tipo_prenda_id_idx` son necesarios para FK y borrados).

### 5.6 Almacenamiento y datos

- `pedido_items` conserva copias históricas (decisión funcional; no se recomienda eliminar ni compactar).
- ~~`pagos` anulados se conservan por trazabilidad~~ **Actualizado:** desde `20261214000100` no existe anulación lógica; los pagos se eliminan físicamente mediante las RPC y no queda rastro del pago eliminado (ver DB-14).
- `medidas jsonb` y textos de nombres están acotados por checks (1–60, 1–120); el crecimiento depende principalmente del volumen de pedidos e ítems.
- No se almacenan archivos, imágenes ni adjuntos; Storage no se usa.

---

## 6. Rendimiento del frontend

### 6.1 Bundle y carga inicial

- Build verificado: 3.519 módulos; **JS 1.069,61 kB (gzip 294,89 kB)** en un único chunk; **CSS 47,82 kB (gzip 8,70 kB)**; `dist/` contiene 5 archivos (`index.html`, JS, CSS, `favicon.svg`, `icons.svg` de 5,0 kB sin uso), sin sourcemaps.
- No hay división por rutas ni `React.lazy`; todos los módulos (Pedidos, Productos, Cuentas, impresión, QR, `libphonenumber-js`, `date-fns`) se cargan al abrir la aplicación (ARCH-05/PED-03/PROD-06 vigentes, con cifras actualizadas).
- `date-fns`: se importa el barril `date-fns/locale` en `pedido-utils.ts`, pero el bundle final **no** incluye locales no usados (verificado: 0 apariciones de cadenas de enero en ruso/francés); no es un problema real de tamaño.
- `libphonenumber-js` se importa desde la raíz (metadatos completos); evaluar `libphonenumber-js/min` antes de cambiar, verificando la validación real de números chilenos (sección 11).
- `qrcode-generator` (~14 kB gzip) solo se usa en la vista previa del ticket.
- `@vitejs/devtools*` está como devDependency; `vite.config.ts` limita devtools a `apply: 'serve'`, por lo que no entra en el bundle de producción.

### 6.2 Renderizado y componentes

- Componentes grandes: `PedidoFormModal.tsx` (832 líneas), `ProductosPage.tsx` (490), `PedidoItemsEditor.tsx` (223), `PedidoProductoSelectModal.tsx` (209). El tamaño es manejable pero `PedidoFormModal` concentra formulario, pagos, catálogo y selectores.
- `PedidoFormContent` usa `useWatch({ name: 'items' })`: cada pulsación en cualquier precio/cantidad/medida del array re-renderiza el modal completo y recalcula `toPrecioTotal` y `hayProductosRepetidos`. No remonta inputs ni pierde foco. Con 20–50 líneas es tolerable; con pedidos de 200 líneas (máximo permitido) el coste crece. Oportunidad: derivar total y duplicados con suscripciones más finas o memoizar filas.
- `TipoPrendaFormModal` mantiene el patrón correcto (`useFieldArray`, `key={field.id}`, sin reemplazar el array al escribir) y PERF-01 sigue vigente (observa el array completo).
- `ProductosPage` y `PedidosPage` calculan mapas/agrupaciones con `useMemo` y dependencias correctas; las búsquedas son locales y ligeras.
- Modales, menús y panel de pagos usan portales; los listeners de `document`/`window` se eliminan en el cleanup (`Modal`, `RowActionsMenu`, `PagosPanel`, detalle expandido de Productos).
- `Modal` bloquea el scroll del cuerpo con `overflow: hidden` y restaura el valor previo; con modales anidados (selector sobre formulario) la restauración encadena correctamente.
- Sin estado global innecesario: `AuthContext` memoiza el valor; el resto es estado local.

### 6.3 Formularios

- Precios, cantidades y montos se editan como texto y se convierten en el submit; los `setValue` en handlers de cambio actualizan el estado de RHF sin reemplazar arrays.
- `PedidoItemsEditor` mantiene montados los inputs de medidas ocultas (`hidden`), por lo que no se pierde el valor al plegar/desplegar.
- `ProductoFormModal` usa `replace` solo al confirmar la selección de tallas en el selector (acción explícita), no durante la escritura.
- `PedidoProductoSelectModal` agrupa variantes por producto con `useMemo`; el filtrado por búsqueda se recalcula solo cuando cambian los grupos o el término.

### 6.4 Memoria y recursos

- No hay suscripciones Realtime, WebSockets propios, timers persistentes ni listeners globales sin cleanup.
- `PedidoImpresionModal` crea el encabezado (canvas 384×84) una sola vez por apertura y lo libera al cerrarse; las conexiones Web Serial/Web Bluetooth se cierran en `finally`, en `cerrar()` y en el cleanup de desmontaje, con bandera `montado` para conexiones que resuelven tarde.
- El historial de búsquedas/filtros no se persiste; no hay fugas de estado entre usuarios (caché limpiada al cambiar de sesión).
- No se ejecutaron mediciones de memoria en navegador (sin sesión autenticada ni E2E).

---

## 7. Auditoría funcional: funcionamiento general

### 7.1 Autenticación y navegación

- Login con correo/contraseña, errores traducidos (SEC-09: distingue cuenta no confirmada/baneada), restauración de sesión, cierre de sesión y bloqueo por perfil ausente/rol inválido verificados por inspección y estados de UI.
- Rutas: `/login`, `/tallas`, `/empresas`, `/tipos-de-prenda`, `/pedidos`, `/pedido/:id` (vista de detalle, añadida el 2026-12-15; ver §16), `/productos`, `/dashboard` (placeholder), `/cuentas-bancarias`, `/usuarios`; `/cuentas` redirige a `/dashboard`; raíz y rutas desconocidas redirigen a `/pedidos` (o `/tallas` para `user`).
- Menú filtrado por rol (`NAV_ITEMS`); el orden del menú coincide con PRODUCT.md.
- No se ejecutó una prueba visual con sesión autenticada real (limitación ya registrada, TEST-05).

### 7.2 Catálogos (Tallas, Empresas, Tipos de prenda)

- CRUD completo, normalización UPPERCASE + trim en UI/Zod/API/trigger/check, unicidad canónica, rechazo de vacíos, `"order"` asignado en PostgreSQL y reordenamiento atómico por RPC (`up/down/first/last`).
- `user` solo lectura (oculto en UI y denegado por RLS).
- Verificado por 684 aserciones pgTAP y 42 comprobaciones HTTP locales.
- Punto abierto conocido: `"order"` puede modificarse directamente por API por un Admin/Manager (DB-10).

### 7.3 Productos

- Alta/edición con variantes por talla en una transacción; mínimo una variante garantizado con constraint triggers diferidos; `UNIQUE (producto_id, talla_id)`; precio entero ≥ 0; stock opcional.
- Desactivar no libera el nombre y excluye el producto del selector de pedidos nuevos; eliminar es solo Admin y borra variantes en cascada.
- Listado agrupado por empresa (orden de Empresas), grupos cerrados por defecto, detalle expandible y búsqueda local.
- Verificado por 37 comprobaciones HTTP locales y pruebas pgTAP.

### 7.4 Pedidos

- Creación/edición con copias históricas de producto, empresa, tipo y talla; líneas nuevas validan producto activo y variante; líneas existentes solo admiten medidas, precio, cantidad y completo.
- Numeración permanente desde `PED-100001`; no se reutiliza tras eliminar; secuencia no retrocede.
- Estados y categorías excluyentes; búsqueda por cliente/empresa/número; paginación 25; total `SUM(precio×cantidad)` calculado en SQL.
- Pedido entregado no se reabre ni edita; solo se desactiva/reactiva; no puede entregarse con líneas incompletas ni quedar sin líneas. **Actualización 2026-12-15:** la entrega global desde `/pedido/:id` usa `set_pedido_entregado` y ya no exige líneas completas; las RPC de creación/edición conservan la regla. Los pagos de un pedido entregado sí pueden administrarse con `update_pedido_pagos` (ver §16).
- **Discrepancia documental (PED-10)**: README y PRODUCT.md describen filtros «con contadores» y el uso de `pedidos_resumen`, pero la UI actual muestra el selector sin contadores y el hook/RPC no se consumen.
- **UX-08 (nueva, Baja)**: `hoy` se calcula con `useMemo(() => getSantiagoToday(), [])` una sola vez al montar `PedidosPage`; si la aplicación queda abierta después de medianoche, la clasificación Activos/Atrasados y las etiquetas «Falta/Atrasado» usan la fecha del día anterior hasta recargar.
- **PED-11 (nueva, Informativa; actualizado 2026-12-15 a Implementado en código)**: los pagos de pedidos entregados se administran con `update_pedido_pagos` y la tarjeta Pagos de `/pedido/:id`; la edición general sigue bloqueada. La migración `20261215000100` no está aplicada en local y su prueba falla en el montaje (ver §16).
- **PED-12 (nueva, Baja)**: `PedidoImpresionModal` arma el ticket con `pedido.total` tomado de la fila del listado (posiblemente cacheada hasta 60 s) y las líneas tomadas del detalle (consulta fresca). Si otro usuario editó el pedido en esa ventana, el total impreso puede no coincidir con la suma de las líneas impresas.

### 7.5 Pagos y Cuentas Bancarias

- Cuentas: nombre único canónico, banco/tipo contra listas de Chile, EFECTIVO protegido (no editable/eliminable/convertible/desactivable; solo reordenable), eliminación bloqueada por FK RESTRICT cuando hay pagos y deshabilitada en UI mediante `cuentas_bancarias_con_pagos()`.
- Pagos: múltiples por pedido, monto entero > 0, fecha calendario, **eliminación física** (la anulación lógica se retiró en `20261214000100`), máximo = saldo pendiente (formulario, RPC y constraint trigger diferido). En `/pedido/:id` los pagos se editan al instante con `update_pedido_pagos`, incluso en entregados (§16).
- Edición del pedido con `FOR UPDATE` y recálculo de totales en la transacción; operaciones explícitas `insert/update/anular`; pagos omitidos permanecen intactos.
- El botón Pagos se oculta cuando el pedido está entregado (PED-11).
- Verificado por 54 comprobaciones HTTP locales y las aserciones pgTAP del módulo.

### 7.6 Impresión térmica

- Modelo único del ticket para vista previa y ESC/POS; CP850 con mapa explícito; QR nativo ESC/POS; encabezado raster 384×84; anchos de 32 columnas; bloqueo de operaciones simultáneas y liberación de conexiones.
- Transportes: Web Serial (Windows) y Web Bluetooth (Android), con detección por plataforma; errores traducidos; no guarda dispositivos.
- Datos impresos: número, cliente, teléfono, fecha, empresa, líneas (cantidad, nombre, talla, importe) y total; excluye medidas, pagos y saldos (decisión documentada).
- Sin prueba física de hardware desde este entorno (realizada después, 2026-12-14, con Google Chrome en 2 laptops Windows y 2 dispositivos Android; entorno Apple probado con Chrome, Safari y Brave incompatible).

### 7.7 Administración de usuarios

- Listado, búsqueda local, alta, edición (rol, nombre, correo, contraseña opcional), borrado y protección de último Admin/auto-modificación; todo vía `admin-users`.
- No se probó en remoto; la integración local 41/41 cubre autorización, compensaciones y manejo de errores.

### 7.8 Dashboard y módulos provisionales

- `/dashboard` es `ModulePlaceholder` (sin métricas ni consultas). **Actualización 2026-12-15:** `Ver pedido` está habilitado y abre `/pedido/:id` (PED-06 implementado; ver §16).
- No hay otros placeholders: Pedidos y Cuentas ya están implementados (actualiza UX-06).

---

## 8. Cloudflare y GitHub Actions

### 8.1 Configuración verificada

- `wrangler.jsonc`: `name: prismar-suite`, `compatibility_date: 2026-12-12`, `assets.directory: ./dist/`, `not_found_handling: single-page-application`. Sin `env`, sin bindings, sin `observability`, sin cabeceras.
- `.github/workflows/deploy-cloudflare.yml`: se dispara con `push` a `main` y `workflow_dispatch`; `permissions: contents: read`; `concurrency` `prismar-suite-production`; Node 22 con caché npm; pasos: checkout@v6 → setup-node@v7 → `npm ci` → `npm run lint` → `npm run typecheck --if-present` → verificación de `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` → `npm run build` → `cloudflare/wrangler-action@v4` (`wranglerVersion: 4.173.1`, `command: deploy`).
- Secretos referenciados: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (publicables, se incrustan en el bundle), `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (privados).

### 8.2 Hallazgos vigentes y actualizados

- **CI-01** sigue confirmado: `package.json` no define `typecheck`; `npm run typecheck --if-present` termina con código 0 sin ejecutar nada.
- **CI-02**: no existe workflow de validación para `pull_request` ni `push` a `development`; no se ejecutan pgTAP, integraciones ni `npm audit`.
- **CI-03**: acciones por etiqueta mayor mutable (`actions/checkout@v6`, `actions/setup-node@v7`, `cloudflare/wrangler-action@v4`), incluida la que recibe el token de Cloudflare.
- **CI-04**: sin `environment` ni aprobación; cualquier push a `main` despliega.
- **CI-05**: variables publicables leídas de `secrets` con mensajes que dicen «repository variable».
- **CI-06**: sin Dependabot, CodeQL ni secret scanning en el repositorio.
- **CI-07 actualizado**: el workflow sigue sin estar en `main`; `main` (`848e82e`) está ahora **30 commits** por detrás (antes 15). `git ls-tree main .github/workflows/` y `git ls-tree main wrangler.jsonc` están vacíos.
- **CF-01/CF-02/CF-03** vigentes: sin `public/_headers`; sin versiones/rollback documentados; assets con revalidación por defecto.
- Observación operativa: el workflow no aplica migraciones ni despliega `admin-users`; ambos procedimientos siguen siendo manuales y fuera del repositorio.
- No se verificó la cuenta de Cloudflare ni el token; no se ejecutó ningún despliegue.

---

## 9. Dependencias y cadena de suministro

### 9.1 Versiones instaladas (`npm ls --depth=0`)

**Producción (11 declaradas + `supabase-js`):** `react` 19.3.1, `react-dom` 19.3.1, `react-router` 8.5.4, `@supabase/supabase-js` 2.120.0, `@tanstack/react-query` 5.108.7, `react-hook-form` 7.93.0, `zod` 4.6.7, `sonner` 2.0.8, `lucide-react` 1.90.0, `date-fns` 4.4.0, `libphonenumber-js` 1.13.18, `qrcode-generator` 1.5.2.

**Desarrollo:** `vite` 8.4.2, `@vitejs/plugin-react` 6.3.1, `typescript` 6.0.3, `eslint` 10.17.0, `typescript-eslint` 8.75.0, `eslint-plugin-react-hooks` 7.1.1, `eslint-plugin-react-refresh` 0.5.8, `supabase` (CLI) 3.6.0, `wrangler` 4.173.1, `@types/node` 26.6.12, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `@vitejs/devtools`, `@vitejs/devtools-rolldown`, `@vitejs/devtools-vite` 0.8.3, `@eslint/js` 10.0.1, `globals` 17.15.0.

**Anomalías locales:** dos paquetes `extraneous` (`@emnapi/runtime@1.11.3`, `@img/sharp-wasm32@0.35.5`) en `node_modules` sin declarar en `package.json`; no afectan al build y desaparecerían con `npm ci` limpio.

### 9.2 Vulnerabilidades y actualizaciones

- `npm audit` y `npm audit --omit=dev`: **0 vulnerabilidades** (info/low/moderate/high/critical: 0) sobre **399 dependencias** (29 prod, 371 dev/opcional). Ejecutado con acceso a red.
- `npm outdated` (informativo): `@types/react` 19.3.3 → 19.3.4; `@vitejs/devtools*` 0.8.3 → 0.9.2; `lucide-react` 1.90.0 → 1.91.0; `typescript-eslint` 8.75.0 → 8.76.0; `vite` 8.4.2 → 8.4.3; **`qrcode-generator` 1.5.2 → 2.0.4 (major)**; **`typescript` 6.0.3 → 7.0.2 (major)**. Ninguna es una vulnerabilidad conocida; las actualizaciones major requieren validación y no se aplicaron.
- Dependencias directas sin uso: no se detectaron paquetes declarados sin uso en `src/` (`date-fns`, `libphonenumber-js` y `qrcode-generator` se usan desde Pedidos/impresión; el README anterior tenía una afirmación desactualizada a este respecto y se corrigió).
- Recursos estáticos sin uso: `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg` y `public/icons.svg` (este último se copia a `dist/` en cada build; 5,0 kB). ARCH-04 vigente.
- Sin `engines`/`.nvmrc` (ARCH-08) y sin framework de pruebas de frontend (TEST-01).

### 9.3 Configuración de TypeScript y archivos ignorados

- `tsconfig.app.json` y `tsconfig.node.json` no habilitan `strict` ni `noUncheckedIndexedAccess` (ARCH-07 vigente). `tsc -b` pasa con la configuración actual.
- **ARCH-16 (nueva, Baja)**: `.gitignore` (línea 26) ignora `vite-env.d.ts`; el archivo `src/vite-env.d.ts` (con las interfaces `ImportMetaEnv`/`ImportMeta` para `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`) existe en local pero **no está versionado** (`git ls-files src/vite-env.d.ts` vacío). En un clon nuevo, el proyecto compila por `"types": ["vite/client"]`, pero pierde el tipado específico de las variables de entorno. Recomendación: quitar `vite-env.d.ts` de `.gitignore` y versionar el archivo (o mover estas declaraciones a un archivo versionado).
- `.gitignore` ignora `.env` y `*.local`, pero no `.env.production`, `.env.staging` ni variantes (SEC-11 vigente).

---

## 10. Hallazgos detallados

El catálogo completo de hallazgos previos (SEC-01…SEC-11, DB-01…DB-11, AUTH, EDGE, ARCH, FE-01, VAL-01…VAL-06, PERF-01…PERF-06, UX, A11Y, TEST, EVO, CFG-01, CI, CF, PROD, MODAL, RESP, LIM, PED-01…PED-09, RES) sigue vigente en [`mejoras.md`](./mejoras.md); no se repite aquí. A continuación se detallan los hallazgos **nuevos** y las **actualizaciones de evidencia/estado** de esta auditoría.

### 10.1 Seguridad

#### SEC-07 (actualizado) · `tipo_prenda_medidas_canonical` ejecutable por `anon` vía PostgREST

| Campo | Contenido |
|---|---|
| ID | SEC-07 |
| Categoría | Seguridad / privilegios de funciones |
| Severidad | Baja |
| Estado | Confirmado (evidencia ampliada) |
| Ubicación | `supabase/migrations/20261213000200_create_tipos_prenda_secure.sql` (función `tipo_prenda_medidas_canonical`); `pg_proc.proacl` |
| Evidencia | `proacl = {=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}`. Prueba HTTP local: `POST /rest/v1/rpc/tipo_prenda_medidas_canonical` con clave anónima y cuerpo `{"p_medidas":[]}` → **HTTP 200**, respuesta `true`. |
| Explicación | La migración concede EXECUTE a `authenticated` para que el CHECK pueda evaluarla, pero no revoca el privilegio por defecto de `PUBLIC`; `anon` hereda EXECUTE. PostgREST expone la función en el esquema `public`. |
| Impacto real | La función es pura: no lee tablas ni datos. El único riesgo es consumo de CPU por parte de un cliente no autenticado con un JSON de gran tamaño (hasta el límite de cuerpo de la petición). No permite elevar privilegios ni leer información. |
| Condiciones | Acceso a la red del proyecto con la clave publicable (que es pública por diseño). |
| Recomendación | `revoke all on function public.tipo_prenda_medidas_canonical(jsonb) from public, anon;` conservando `authenticated`. Alternativa: mantener una copia privada para el CHECK y otra expuesta si se requiere validar desde el cliente (hoy el frontend no la llama). |
| Riesgo de la corrección | Bajo: `authenticated` conserva EXECUTE y el CHECK se evalúa con el rol que escribe. Verificar que ningún cliente anónimo la use (búsqueda en `src/`: sin referencias). |
| Dificultad | Baja |
| Validación | `has_function_privilege('anon', 'public.tipo_prenda_medidas_canonical(jsonb)', 'EXECUTE')` debe ser `false`; la suite pgTAP debe seguir pasando; `POST` anónimo debe devolver 401/403. |

#### SEC-08 (actualizado) · 31 funciones de trigger conservan EXECUTE para roles de API

| Campo | Contenido |
|---|---|
| ID | SEC-08 |
| Categoría | Seguridad / privilegios de funciones |
| Severidad | Baja |
| Estado | Confirmado (alcance ampliado) |
| Ubicación | Migraciones de catálogos, Productos, Pedidos y Cuentas/Pagos; `pg_proc` local |
| Evidencia | 3 funciones con EXECUTE para `PUBLIC`, `anon` y `authenticated`: `enforce_last_admin()`, `set_users_updated_at()`, `tipo_prenda_medidas_canonical(jsonb)`. **28 funciones de trigger adicionales** (p. ej. `assign_tallas_order`, `normalize_pedidos_datos`, `guard_pagos_update`, `touch_producto_from_variante`, `check_pedido_pagos_integridad`…) conservan EXECUTE para `authenticated` por los privilegios por defecto de Supabase, pese a los `revoke ... from public, anon` de las migraciones. |
| Explicación | Supabase aplica privilegios por defecto que conceden EXECUTE en funciones nuevas a `anon`, `authenticated` y `service_role`. Revocar de `PUBLIC` no elimina la concesión explícita a `authenticated`. |
| Impacto real | Las funciones de trigger no pueden invocarse directamente (`ERROR: trigger functions can only be called as triggers`), por lo que no hay explotación práctica. Es una desviación de mínimo privilegio y ruido en auditorías. `enforce_last_admin` y `set_users_updated_at` con `PUBLIC`/`anon` ya estaban registrados; se amplía el alcance a las 28 restantes. |
| Recomendación | Revocar EXECUTE de `public`, `anon` y `authenticated` en funciones con tipo de retorno `trigger`, conservando las concesiones a `authenticated` únicamente donde una constraint trigger `SECURITY INVOKER` necesite llamar a una función auxiliar. No tocar las RPC. |
| Riesgo de la corrección | Bajo si se revisa función por función; revocar de más en una constraint trigger `SECURITY INVOKER` haría fallar la escritura. Probar con la suite pgTAP completa. |
| Dificultad | Media (inventario y prueba) |
| Validación | Consulta a `pg_proc` que liste solo las funciones RPC y helpers necesarios con EXECUTE para `authenticated`; la suite 684/684 debe seguir pasando. |

#### SEC-12 (nueva) · Bypass del trigger de pedido entregado mediante GUC de sesión

| Campo | Contenido |
|---|---|
| ID | SEC-12 |
| Categoría | Seguridad / defensa en profundidad |
| Severidad | Informativa |
| Estado | Confirmado en código; **no explotable con los privilegios actuales** |
| Ubicación | `supabase/migrations/20261213000500_create_pedidos_secure.sql` (`guard_pedido_items_entregado`, `delete_pedido`) |
| Evidencia | El trigger permite `DELETE` sobre `pedido_items` cuando `current_setting('prismar.autoriza_borrado_pedido', true) = 'on'`; `delete_pedido` activa ese GUC con `set_config(..., true)` antes de borrar el pedido. `authenticated` **no tiene** privilegio `DELETE` sobre `pedido_items` (solo `SELECT`) y las políticas RLS exigen `admin`/`manager`; PostgREST no expone `set_config`. |
| Explicación | La protección de líneas de pedidos entregados depende también de un ajuste de sesión que cualquier rol con acceso SQL podría fijar. Hoy no hay ruta para fijarlo desde el cliente y, además, un Admin puede eliminar el pedido completo mediante `delete_pedido`. |
| Impacto real | Nulo con el estado actual. Se documenta para que una futura concesión de privilegios o una RPC nueva no abra un bypass silencioso. |
| Condiciones | Un rol que pudiera ejecutar `set_config` y tuviera `DELETE` sobre `pedido_items`. |
| Recomendación | Mantener el diseño, documentar el GUC y, si en el futuro se concede `DELETE` sobre `pedido_items`, usar una comprobación más fuerte (por ejemplo, validar que el pedido padre ya no existe o un flag ligado a la función `SECURITY DEFINER`). |
| Riesgo de la corrección | No aplica (sin cambio inmediato). |
| Dificultad | Baja (documental) / Media (rediseño) |
| Validación | Prueba negativa: como `authenticated` admin/manager, intentar `DELETE` directo sobre `pedido_items` de un pedido entregado → `42501`. |

### 10.2 Integridad y base de datos

#### DB-12 (nueva) · Constraint triggers diferidos por fila con agregados repetidos en Pedidos

| Campo | Contenido |
|---|---|
| ID | DB-12 |
| Categoría | Base de datos / eficiencia |
| Prioridad | Baja (P2 de eficiencia si crecen los pedidos) |
| Estado | Confirmado por definición en PostgreSQL local |
| Ubicación | `20261213000500_create_pedidos_secure.sql` (triggers `pedidos_integridad`, `pedido_items_integridad`, `touch_pedido_from_item`); `20261214000000_create_cuentas_bancarias_pagos.sql` (`pagos_integridad`, `pedido_items_pagos_integridad`) |
| Evidencia | `pg_trigger`: los cuatro constraint triggers son `tgdeferrable = true`, `tginitdeferred = true`, `FOR EACH ROW` (`tgtype` 21/29). Cada uno llama a `assert_pedido_integridad` o `assert_pedido_pagos_integridad`, que ejecutan `SELECT`/`SUM` sobre `pedido_items` y `pagos` del pedido. `update_pedido_with_items` actualiza línea por línea; `touch_pedido_from_item` actualiza `pedidos.updated_at` por cada cambio de línea, lo que encola además `pedidos_integridad`. |
| Explicación | Al confirmar una transacción con N líneas modificadas se ejecutan del orden de 3N comprobaciones diferidas, cada una con agregados sobre el pedido: trabajo potencial O(N²) en PostgreSQL. Con pedidos de pocas líneas el coste es despreciable. |
| Impacto real | Procesamiento extra en escrituras de pedidos grandes (el máximo permitido es 200 líneas). No afecta a integridad ni seguridad. |
| Recomendación | Medir con un pedido de 100–200 líneas antes de optimizar. Si el coste es relevante, convertir las comprobaciones en triggers por sentencia con tablas de transición o una única comprobación por pedido al final de la RPC (manteniendo los triggers como respaldo). |
| Riesgo de la corrección | Medio: tocar invariantes requiere pruebas exhaustivas de los casos borde (cascada, entrega, pagos). |
| Dificultad | Media-Alta |
| Validación | Medición de tiempo con pedidos de 200 líneas sintéticos en local; la suite de Pedidos y Pagos debe seguir pasando. |

#### DB-13 (nueva) · Comentario contradictorio sobre privilegios de `pedido_items`

| Campo | Contenido |
|---|---|
| ID | DB-13 |
| Categoría | Base de datos / documentación |
| Prioridad | Baja |
| Estado | Confirmado |
| Ubicación | `supabase/migrations/20261213000500_create_pedidos_secure.sql`, sección «RLS y privilegios» (comentario que afirma que Manager conserva DELETE sobre `pedido_items`) |
| Evidencia | El mismo archivo ejecuta `revoke all on public.pedido_items from authenticated; grant select on public.pedido_items to authenticated;`. `information_schema.role_table_grants` confirma `authenticated: SELECT` únicamente. |
| Explicación | El comentario quedó desactualizado respecto a los privilegios finales (la RPC es `SECURITY DEFINER` y no necesita el privilegio del llamante). |
| Impacto real | Ninguno en ejecución; puede llevar a un mantenedor a asumir que Manager puede borrar líneas directamente y a no revisar privilegios si se cambia el diseño. |
| Recomendación | Corregir el comentario en la migración o documentarlo en el README (ya refleja el estado real) sin alterar privilegios. No modificar migraciones ya aplicadas en remoto sin una nueva migración/registro. |
| Riesgo de la corrección | Ninguno funcional. |
| Dificultad | Baja |
| Validación | Revisión documental; consulta de privilegios sin cambios. |

#### DB-14 (nueva) · La atribución de pagos se pierde al eliminar la cuenta de usuario

| Campo | Contenido |
|---|---|
| ID | DB-14 |
| Categoría | Base de datos / auditabilidad |
| Prioridad | Informativa |
| Estado | Confirmado |
| Ubicación | `20261214000000_create_cuentas_bancarias_pagos.sql` (`pagos_anulado_by_fkey`, `pagos_created_by_fkey`, `pagos_updated_by_fkey` con `ON DELETE SET NULL`) |
| Evidencia | Definición de las tres FKs en la migración y en `PRODUCT.md` §10. |
| Explicación | Eliminar una cuenta desde `admin-users` pone a `NULL` el autor de los pagos que registró, editó o anuló. |
| Impacto real | Se conserva el pago y su importe, pero se pierde la trazabilidad de quién lo operó; si el usuario fue eliminado por error o compromiso, la evidencia desaparece. |
| Recomendación | Si se requiere auditabilidad financiera, conservar un snapshot textual del autor en `pagos` (por ejemplo, `created_by_email`) o una tabla de auditoría inmutable que no dependa de `auth.users` (relacionado con SEC-05). |
| Riesgo de la corrección | Bajo. |
| Dificultad | Media (esquema + migración incremental). |
| Validación | Eliminar un usuario de prueba con pagos y comprobar que el historial conserva el identificador legible del autor. |

#### VAL-07 (nueva) · La RPC de Productos acepta `stock`/`precio` como cadenas numéricas JSON

| Campo | Contenido |
|---|---|
| ID | VAL-07 |
| Categoría | Validación de datos |
| Prioridad | Baja |
| Estado | Confirmado en PostgreSQL local |
| Ubicación | `20261213000300_create_productos_secure.sql`, función `producto_variantes_payload(jsonb, boolean)` (cast `(v_item ->> 'stock')::integer` y `(v_item ->> 'precio')::numeric`) |
| Evidencia | En PostgreSQL local: `(jsonb_build_object('stock','5') ->> 'stock')::integer` devuelve `5`; `(jsonb_build_object('stock',1.5) ->> 'stock')::integer` devuelve `22P02`; `(jsonb_build_object('stock',5.0) ->> 'stock')::integer` devuelve `22P02`. |
| Explicación | No se exige `jsonb_typeof(...) = 'number'`; una cadena JSON `"1000"` se acepta como número. La UI envía números y los decimales se rechazan por el cast, por lo que el efecto práctico es mínimo. |
| Impacto real | Solo alcanzable invocando `create/update_producto_with_variantes` directamente. No permite valores fuera de rango ni negativos (checks posteriores). |
| Recomendación | Validar `jsonb_typeof` de `precio` (`number`) y `stock` (`number` o `null`) antes del cast; añadir una aserción pgTAP. |
| Riesgo de la corrección | Bajo (mismo comportamiento para payloads válidos). |
| Dificultad | Baja |
| Validación | RPC con `precio: "1000"` debe devolver `22023`; la creación normal sigue pasando. |

### 10.3 Eficiencia y consumo

#### PERF-07 (nueva) · La invalidación raíz de Pedidos refetch el detalle y los pagos del modal que se cierra

| Campo | Contenido |
|---|---|
| ID | PERF-07 |
| Categoría | Eficiencia / TanStack Query |
| Prioridad | Baja (P2 de eficiencia) |
| Estado | Confirmado por inspección del flujo |
| Ubicación | `src/features/pedidos/use-pedidos.ts` (`onSuccess` invalida `pedidosKeys.all(userId)`); `src/features/pedidos/PedidosPage.tsx` (`handleSave`); `src/features/pedidos/PedidoFormModal.tsx` (`usePedidoDetalleQuery` y `usePagosPedidoQuery` activos mientras el modal está abierto) |
| Evidencia | `invalidateQueries({ queryKey: pedidosKeys.all(userId) })` coincide con `list`, `resumen`, `detail` y `pagos`. `mutateAsync` resuelve después de `onSuccess`, y `setFormTarget(null)` (que desmonta el modal) se ejecuta después; por tanto `detail` (2 consultas: pedido + líneas) y `pagos` (1 consulta) están activos y se refetchean justo antes de cerrarse. |
| Explicación | El guardado de una edición produce 1 RPC + refetch del listado + 2 lecturas de detalle + 1 lectura de pagos = 5 solicitudes, de las cuales 3 son innecesarias. |
| Impacto real | 3 lecturas evitables por cada edición de pedido, más el procesamiento de `list_pedidos`. |
| Recomendación | Invalidar solo las claves del listado (prefijo `[...pedidosKeys.all(userId), 'list']`) y, si se usara, `resumen`; o desmontar el modal antes de invalidar; o actualizar la caché de detalle. Mantener la invalidación completa en crear/eliminar. |
| Riesgo de la corrección | Bajo: el detalle del pedido guardado deja de refrescarse tras cerrar; al reabrirlo se usará la caché invalidada o `staleTime` de 60 s. Verificar que no quede información obsoleta si se reabre inmediatamente. |
| Dificultad | Baja |
| Validación | Contar solicitudes con el panel de red al guardar una edición: debe pasar de 5 a 2 (RPC + listado). |

#### PERF-08 (nueva) · El modal de pedido descarga el catálogo completo aunque no se abra el selector

| Campo | Contenido |
|---|---|
| ID | PERF-08 |
| Categoría | Eficiencia / solicitudes innecesarias |
| Prioridad | Baja (P2 de eficiencia) |
| Estado | Confirmado por inspección |
| Ubicación | `src/features/pedidos/PedidoFormModal.tsx` (`PedidoFormContent`): `useProductosQuery`, `useTallasQuery`, `useTiposPrendaQuery`, `useEmpresasQuery`, `useCuentasBancariasQuery` se invocan al montar |
| Evidencia | Las cinco consultas se habilitan siempre que haya `userId`; `productos` dispara 2 lecturas (productos y todas las variantes). La primera apertura del modal en una sesión sin esos datos genera 6 solicitudes; en edición suma 3 más (pedido, líneas, pagos). |
| Explicación | Productos/variantes/tallas/tipos solo se necesitan al abrir el selector «Agregar producto»; empresas y cuentas sí se necesitan en el formulario y en el panel de pagos. |
| Impacto real | Lecturas y transferencia innecesarias cuando el usuario solo abre el modal para editar datos o pagos, o cuando no llega a usar el selector. Se mitiga parcialmente con la caché de 60 s. |
| Recomendación | Activar `productos`, `tallas` y `tipos` solo cuando `selector === 'producto'` (hook con `enabled`), manteniendo empresas y cuentas. Alternativa: un RPC de catálogo ligero que devuelva solo productos activos con variantes. |
| Riesgo de la corrección | Bajo: el selector mostraría su estado de carga al abrirse (ya previsto). Probar la carga inicial y los reintentos. |
| Dificultad | Baja-Media |
| Validación | Abrir «Nuevo pedido» sin pulsar «Agregar producto»: debe generar solo empresas y cuentas (2 solicitudes); al abrir el selector, las restantes. |

#### PERF-09 (nueva) · `retry: 1` global reintenta errores deterministas de cliente

| Campo | Contenido |
|---|---|
| ID | PERF-09 |
| Categoría | Eficiencia / TanStack Query |
| Prioridad | Baja (P3) |
| Estado | Confirmado |
| Ubicación | `src/lib/query-client.ts` (`queries.retry: 1`) y APIs que convierten PostgREST en `Error(message)` perdiendo el código (VAL-06) |
| Evidencia | TanStack Query reintenta una vez cualquier consulta fallida, incluidas las que fallan por validación, permisos (`42501`) o recurso inexistente, porque el error llega como `Error` sin código. |
| Explicación | Un fallo determinista se pide dos veces; con 5 consultas en un modal, un fallo sistemático produce 10 solicitudes. |
| Impacto real | Consumo duplicado puntual en errores; no afecta a la corrección. |
| Recomendación | Definir `retry` como función que reintente solo errores de red/5xx (requiere conservar el código en el error, VAL-06). No aumentar reintentos. |
| Riesgo de la corrección | Bajo. |
| Dificultad | Baja (depende de VAL-06) |
| Validación | Forzar un 403/42501 y comprobar que no hay segunda solicitud. |

### 10.4 Funcionamiento y documentación

#### PED-10 (nueva) · Contadores de categorías retirados de la UI; `pedidos_resumen` y su hook quedan sin uso

| Campo | Contenido |
|---|---|
| ID | PED-10 |
| Categoría | Funcional / eficiencia / documentación |
| Prioridad | Baja (P3) |
| Estado | Confirmado |
| Ubicación | `src/features/pedidos/PedidosPage.tsx` (selector de filtros sin contadores); `src/features/pedidos/use-pedidos.ts` (`usePedidosResumenQuery` definido y no importado); `src/features/pedidos/pedidos-api.ts` (`fetchPedidosResumen` sin llamadas); `supabase/migrations/20261213000500_create_pedidos_secure.sql` (`pedidos_resumen`); `README.md` §3 y `PRODUCT.md` §11 |
| Evidencia | Búsqueda en `src/`: las únicas referencias a `fetchPedidosResumen`/`usePedidosResumenQuery`/`pedidos_resumen` son sus definiciones; `PedidosPage.tsx` no las importa y el `<select>` pinta solo `item.label`. No hay estilos/hooks de contadores. La RPC sigue concedida a `authenticated` y probada en pgTAP/HTTP. |
| Explicación | La funcionalidad de contadores descrita en la documentación (y en mejoras §26.6.1) ya no está en la interfaz. Quedan un hook, un tipo y una RPC sin consumo, además de afirmaciones incorrectas en README/PRODUCT. |
| Impacto real | Ninguno de seguridad. Mantenimiento: código y RPC sin uso que aparentan estar activos; documentación que no coincide con la UI. No se genera consumo hoy porque la RPC no se invoca. |
| Recomendación | Decidir: (a) volver a mostrar contadores usando `usePedidosResumenQuery` (una sola RPC agregada por carga) o (b) retirar hook, tipos y RPC en una migración futura. En cualquier caso, corregir README §3 y PRODUCT.md §11. No se implementa en esta auditoría. |
| Riesgo de la corrección | Bajo. Si se vuelven a mostrar contadores, verificar que la fecha de referencia (`hoy`) se mantenga coherente. |
| Dificultad | Baja |
| Validación | Búsqueda sin referencias muertas o contadores visibles y probados; README/PRODUCT coherentes. |

#### PED-11 (nueva) · No se pueden registrar pagos nuevos en pedidos ya entregados

> **Actualización 2026-12-15:** hallazgo implementado en código mediante la RPC `update_pedido_pagos` (`20261215000100`) y la tarjeta Pagos de `/pedido/:id`. La migración no está aplicada en local y su prueba pgTAP falla en el montaje (ver §16). El bloque siguiente conserva el estado del 2026-12-14.

| Campo | Contenido |
|---|---|
| ID | PED-11 |
| Categoría | Funcional / limitación |
| Prioridad | Informativa |
| Estado | **Implementado en código el 2026-12-15** (antes: confirmado; decisión funcional pendiente) |
| Ubicación | `update_pedido_with_items` (rechaza `v_entregado_actual = true`); `PedidoFormModal.tsx` (`readOnly = detalle?.entregado === true`, oculta el botón Pagos); `PRODUCT.md` §6. Nueva: `update_pedido_pagos` y `PedidoDetallePagos.tsx` |
| Evidencia | La RPC devuelve `23514` «Un pedido entregado ya no puede modificarse…» y no existe otra RPC de pagos; la UI deshabilita todo el formulario en modo lectura. Desde 2026-12-15, `update_pedido_pagos` permite altas, ediciones y eliminaciones en entregados. |
| Explicación | La regla «un pedido entregado no se edita» se aplicó también a los pagos, porque viajan en la misma RPC. En operación real puede requerirse registrar un saldo cobrado después de entregar la prenda. |
| Impacto real | Limitación de negocio: obliga a registrar el pago como parte del pedido antes de marcarlo entregado, o a dejar el pedido sin entregar hasta cobrar. No es un error de implementación. |
| Recomendación | Definir la regla con el negocio. Si se permite cobrar tras la entrega, exponer una RPC acotada (solo pagos) que valide saldo y no modifique líneas ni estado de entrega; si no se permite, documentarlo en PRODUCT.md y en la UI. |
| Riesgo de la corrección | Medio (nueva operación financiera; requiere pruebas de saldo y concurrencia). |
| Dificultad | Media |
| Validación | Caso de prueba: pedido entregado + pago posterior según la regla decidida. |

#### PED-12 (nueva) · El ticket combina el total del listado con las líneas del detalle

| Campo | Contenido |
|---|---|
| ID | PED-12 |
| Categoría | Funcional / consistencia |
| Prioridad | Baja |
| Estado | Confirmado por inspección |
| Ubicación | `src/features/pedidos/PedidoImpresionModal.tsx` (usa `pedido.total` del `PedidoListado` y `detalleQuery.data.items`); `PedidoTicketPreview`/`ticket-model.ts` |
| Evidencia | `crearTicketPedido({ ..., total: pedido.total, items: detalleQuery.data.items })`; el listado puede venir de caché con `staleTime` de 60 s, mientras el detalle se consulta al abrir el modal. |
| Explicación | Si otro usuario modificó el pedido entre la carga del listado y la apertura del modal, el total impreso (del listado) puede no coincidir con la suma de las líneas (del detalle). |
| Impacto real | Inconsistencia visual en el ticket en una ventana de hasta ~60 s; no afecta a datos. |
| Recomendación | Calcular el total del ticket a partir de las líneas del detalle o refrescar el total junto con el detalle (por ejemplo, un RPC de detalle que devuelva ambos, o `sum(precio×cantidad)` en el cliente solo para el ticket verificando que coincida). |
| Riesgo de la corrección | Bajo. |
| Dificultad | Baja |
| Validación | Editar un pedido en otra sesión y abrir la impresión antes de que expire la caché del listado; el ticket debe mostrar total y líneas coherentes. |

#### UX-08 (nueva) · La fecha «hoy» de Pedidos queda congelada hasta recargar

| Campo | Contenido |
|---|---|
| ID | UX-08 |
| Categoría | Funcional / experiencia |
| Prioridad | Baja |
| Estado | Confirmado |
| Ubicación | `src/features/pedidos/PedidosPage.tsx` (`const hoy = useMemo(() => getSantiagoToday(), [])`) |
| Evidencia | `hoy` se pasa a `usePedidosQuery` como `fechaReferencia` y a `PedidosTable`/`PedidoRow` para `tiempoRestante`. La clave de consulta incluye `fechaReferencia`, pero como `hoy` no cambia hasta remontar, no hay refetch ni recálculo al cambiar el día. |
| Explicación | Si la pestaña permanece abierta pasada la medianoche de Santiago, los pedidos con entrega «hoy» siguen clasificados como activos del día anterior y las etiquetas «Falta/Atrasado» quedan desfasadas un día hasta recargar. |
| Impacto real | Cosmético/clasificatorio hasta la siguiente recarga; las fechas guardadas no se alteran. |
| Recomendación | Recalcular `hoy` al recuperar foco/visibilidad o con un temporizador hasta el próximo cambio de día; al cambiar, la nueva clave de consulta refresca la categoría. |
| Riesgo de la corrección | Bajo (una consulta adicional al cambiar de día). |
| Dificultad | Baja |
| Validación | Simular cambio de día (mock de fecha) y comprobar que las categorías y etiquetas se recalculan. |

#### ARCH-16 (nueva) · `src/vite-env.d.ts` está ignorado por Git y no se versiona

| Campo | Contenido |
|---|---|
| ID | ARCH-16 |
| Categoría | Mantenibilidad / configuración |
| Prioridad | Baja |
| Estado | Confirmado |
| Ubicación | `.gitignore` línea 26 (`vite-env.d.ts`); `src/vite-env.d.ts` |
| Evidencia | `git check-ignore -v src/vite-env.d.ts` → `.gitignore:26:vite-env.d.ts`; `git ls-files src/vite-env.d.ts` vacío; el archivo existe en el árbol de trabajo con las interfaces `ImportMetaEnv` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) e `ImportMeta`. |
| Explicación | La plantilla de Vite ignora `vite-env.d.ts`; aquí el archivo fue personalizado para tipar variables de entorno, pero sigue sin versionarse. En un clon nuevo no existe. |
| Impacto real | `tsc -b` compila igual porque `tsconfig.app.json` incluye `"types": ["vite/client"]`, pero se pierde el tipado específico de las variables y cualquier cambio local del archivo no se comparte. |
| Recomendación | Eliminar `vite-env.d.ts` de `.gitignore` y versionar el archivo (o mover las interfaces a `src/types/env.d.ts` versionado). |
| Riesgo de la corrección | Muy bajo; comprobar `npm run lint` y `npx tsc -b`. |
| Dificultad | Baja |
| Validación | `git ls-files src/vite-env.d.ts` debe listar el archivo; `tsc -b` sigue pasando. |

### 10.5 Actualización de estado de hallazgos existentes

| ID | Estado actual tras la auditoría | Evidencia/observación |
|---|---|---|
| SEC-01 | Vigente (Alta condicionada) | Sin acceso remoto; no verificable desde aquí |
| SEC-02, SEC-03, SEC-04, SEC-05, SEC-06 | Vigentes | Sin cambios en código/Edge Function |
| SEC-09, SEC-10, SEC-11 | Vigentes | Sin cambios |
| DB-01 | Vigente | `service_role` conserva todos los privilegios en local (incluido DELETE) |
| DB-02…DB-11 | Vigentes | DB-11 se amplía a `cuentas_bancarias` (authenticated con CRUD, RLS como control efectivo) |
| AUTH-01…AUTH-06 | Vigentes | `AuthProvider` sin cambios |
| EDGE-01…EDGE-03 | Vigentes | |
| ARCH-04 | Vigente con cifras | `public/icons.svg` (5,0 kB) sigue copiándose a `dist/`; assets sin uso |
| ARCH-05 | Vigente con cifras actualizadas | Bundle 1.069,61 kB (gzip 294,89 kB), chunk único |
| ARCH-06, ARCH-07, ARCH-08 | Vigentes | `strict` sigue sin habilitarse; sin Error Boundary; sin `engines` |
| ARCH-12, ARCH-13, ARCH-14, ARCH-15 | Vigentes | |
| FE-01 | Vigente | `usersKeys` sin `userId` |
| VAL-01…VAL-06 | Vigentes | VAL-06 sigue bloqueando un tratamiento global de sesión |
| PERF-01…PERF-06 | Vigentes | PERF-06 (RLS por fila) sin cambios |
| UX-01, UX-02, UX-05, UX-07 | Vigentes | UX-01/UX-02 siguen pendientes de prueba visual |
| UX-06 | **Actualizado**: solo Dashboard es placeholder | Pedidos y Cuentas están implementados; la referencia a «Pedidos y Cuentas son placeholders» quedó obsoleta |
| A11Y-01…A11Y-05 | Vigentes | `lang="en"` sigue en `index.html` |
| TEST-01…TEST-06 | Vigentes | TEST-04 sigue sin matriz HTTP por rol para `tipo_prenda` |
| EVO-01…EVO-06 | Vigentes | EVO-02: Pedidos refuerza el modelo; los catálogos siguen sin FK inversa ni hacia Pedidos (por diseño de copias históricas) |
| CFG-01 / DB-01 | Vigentes | No reproducidos en migraciones |
| CI-01…CI-07 | Vigentes; CI-07 con cifra actualizada | `main` 30 commits por detrás; sin workflow ni `wrangler.jsonc` |
| CF-01…CF-03 | Vigentes | Sin `public/_headers` |
| PROD-01, PROD-05, PROD-06 | Vigentes | PROD-01/DB-11 se amplían a `cuentas_bancarias`; PROD-05: `fetchProductos` también alimenta el selector de Pedidos |
| PED-01…PED-09 | Vigentes | PED-01 (remoto), PED-02 (visual), PED-03 (bundle, cifras actualizadas), PED-06 («Ver pedido») siguen abiertos |
| PED-10…PED-12 | Nuevas | Ver 10.4 |
| MODAL-01, RESP-01, LIM-01, LIM-02 | Vigentes | LIM-02 (migración del límite de medidas no aplicada en remoto) |
| RES-01…RES-09 | Resueltos en repositorio/local | Sin regresión detectada |

---

## 11. Oportunidades de optimización

Ordenadas por relación beneficio / coste / riesgo. Las de bajo coste pueden hacerse ya; las demás requieren medición previa.

| Prioridad | Oportunidad | Referencia | Consumo que reduce | Coste / riesgo |
|---|---|---|---|---|
| 1 | Invalidar solo el listado (y resumen si se usa) al guardar una edición de pedido | PERF-07 | 3 lecturas por cada edición guardada | Bajo / bajo |
| 2 | Cargar productos, variantes, tallas y tipos solo al abrir el selector de producto del pedido | PERF-08 | 4–5 lecturas (y la descarga completa de variantes) por cada primera apertura del modal | Bajo-medio / bajo |
| 3 | Importar `libphonenumber-js/min` (o medir el impacto real) y verificar la validación chilena | §6.1, ARCH-05 | Tamaño del bundle y tiempo de carga inicial | Bajo / bajo (requiere probar números CL) |
| 4 | División de código por rutas con `React.lazy`/`Suspense` (Productos, Pedidos, Cuentas, Usuarios, impresión) | ARCH-05, PED-03, PROD-06 | Tamaño del chunk inicial (~1.069 kB actuales) | Medio / bajo |
| 5 | `keepPreviousData`/`placeholderData` en el listado paginado de Pedidos | §5.4 | No reduce lecturas; mejora la percepción y evita parpadeo | Muy bajo / muy bajo |
| 6 | `retry` selectivo (solo red/5xx) en QueryClient | PERF-09 | Elimina 1 solicitud duplicada por error determinista | Bajo (depende de VAL-06) |
| 7 | Decidir sobre `pedidos_resumen` y `usePedidosResumenQuery` (usar o retirar) | PED-10 | Mantenimiento; 0 hoy | Bajo / bajo |
| 8 | Medir triggers diferidos con pedidos de 100–200 líneas antes de rediseñar | DB-12 | Procesamiento de PostgreSQL en escrituras grandes | Bajo (medición) / nulo |
| 9 | Reutilizar líneas del detalle para el total del ticket o refrescar ambos | PED-12 | Corrige una inconsistencia, no consumo | Bajo / bajo |
| 10 | Recalcular `hoy` al cambiar el día | UX-08 | 1 consulta al día adicional como máximo | Bajo / bajo |
| 11 | Cabeceras de caché larga para `/assets/*` con `public/_headers` | CF-03 | Solicitudes condicionales de JS/CSS en cada visita | Bajo / bajo |
| 12 | Retirar `public/icons.svg` de `public/` si se confirma sin uso | ARCH-04 | 5 kB en cada despliegue | Muy bajo / bajo |
| 13 | Paginación/búsqueda server-side de productos y usuarios cuando el volumen lo justifique | PROD-05, PERF-03, DB-04 | Transferencia y filtrado en cliente | Medio / bajo |
| 14 | Considerar `pg_trgm` para la búsqueda textual de `list_pedidos` si crece el volumen | PED-04 | Tiempo de consulta, no lecturas | Medio / bajo (requiere migración e índice) |
| 15 | Sustituir `useWatch('items')` completo por suscripciones más finas o filas memoizadas | §6.2, PERF-01 | Re-renderizados del modal | Bajo-medio / bajo |
| 16 | `useMemo` de posición de tallas en `PedidoFormModal` (evitar `find` en el comparador de orden) | §6.2 | Cálculo repetido en cada ordenación del catálogo | Muy bajo / nulo |

No se recomienda: aumentar `staleTime` indiscriminadamente (riesgo de datos obsoletos en pedidos/pagos), añadir índices sin medir, ni cambiar el modelo de copias históricas de `pedido_items`.

---

## 12. Pruebas ejecutadas

Todas las pruebas se ejecutaron el **2026-12-14** contra el entorno local. Los scripts de integración se negaron (por código) a ejecutarse contra hosts remotos y usaron las variables del stack local (`127.0.0.1:54321`), cargadas sin imprimir sus valores. Los resultados vigentes al 2026-12-15 están en §16.5 (incluye el fallo del archivo pgTAP 13 y la falta de la migración `20261215000100` en local).

| Prueba | Comando | Resultado | Observación |
|---|---|---|---|
| Lint | `npm run lint` | **PASS** (código 0) | Sin errores ni avisos |
| TypeScript | `npx tsc -b` | **PASS** (código 0) | `strict` no habilitado (ARCH-07) |
| Build | `npm run build` | **PASS** | 3.519 módulos; JS 1.069,61 kB (gzip 294,89 kB); CSS 47,82 kB (gzip 8,70 kB); aviso de chunk > 500 kB; `dist/` = 5 archivos; sin sourcemaps |
| Vulnerabilidades | `npm audit` / `npm audit --omit=dev` | **0 vulnerabilidades** | 399 dependencias (29 prod, 371 dev/opcional); acceso a red disponible |
| Dependencias | `npm ls --depth=0` | OK con 2 `extraneous` | `@emnapi/runtime`, `@img/sharp-wasm32` |
| Desactualizadas | `npm outdated` | 8 paquetes | 2 major (`qrcode-generator`, `typescript`), resto minor/patch |
| pgTAP | `npm run test:db` | **684/684 PASS** | 11 archivos, 3 s |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** | Limpieza de cuentas temporales |
| Integración catálogos | `npm run test:catalogs:local` | **42/42 PASS** | Tallas, Empresas, límite de medidas de Tipos de prenda |
| Integración Productos | `npm run test:productos:local` | **37/37 PASS** | RPC, RLS, invariantes |
| Integración Pedidos | `npm run test:pedidos:local` | **72/72 PASS** | Numeración, concurrencia, medidas vacías, cantidades |
| Integración Cuentas y Pagos | `npm run test:cuentas-pagos:local` | **54/54 PASS** | Reglas financieras, EFECTIVO y orden en esa ejecución; la suite se amplió después a 62/62 con eliminación física de pagos (§28 de `mejoras.md`) |
| RLS y privilegios locales | Consultas de solo lectura (`pg_policies`, `pg_class`, `role_table_grants`, `pg_proc`, `pg_indexes`, `pg_trigger`) | **Verificado** | 34 políticas; 10 tablas con RLS; 0 `USING(true)`; 3 funciones con `PUBLIC`/`anon`; 28 triggers con `authenticated` (SEC-08); 33 triggers; 34 índices |
| Prueba HTTP anónima local | `POST /rest/v1/rpc/tipo_prenda_medidas_canonical` con clave anónima | **HTTP 200** (`true`) | Confirma SEC-07; `enforce_last_admin` devolvió PGRST202 |
| Secretos en bundle | Búsqueda en `dist/assets/index-*.js` | **Sin secretos** | `service_role` 0, `SUPABASE_SECRET` 0, JWT 0, `sb_secret_` 1 (literal de detección) |
| Secretos en árbol | `git grep` en `HEAD` con patrones de JWT/claves | **0 coincidencias** | `.env` ignorado y nunca versionado |
| Prueba física de impresión | — | **NO EJECUTADA** en la auditoría | Requiere hardware MPT-II; fuera de este entorno. Realizada después (2026-12-14): Google Chrome funcionando en 2 laptops Windows y 2 dispositivos Android; entorno Apple probado (Chrome, Safari y Brave) incompatible |
| Prueba visual autenticada / E2E | — | **NO EJECUTADA** | Sin sesión real ni framework E2E |
| Proyecto remoto Supabase / Cloudflare | — | **NO VERIFICADO** | Sin credenciales ni autorización |

---

## 13. Limitaciones y aspectos no verificados

### 13.1 Local vs remoto

- **Verificado en local**: esquema, RLS, privilegios, funciones, triggers, índices, RPC, Edge Function, todas las suites de pruebas, bundle, historial de secretos y configuración del repositorio.
- **No verificado (remoto)**: migraciones aplicadas en Supabase, políticas y privilegios reales, configuración de Auth (`disable_signup`, confirmaciones, expiración de JWT), versión desplegada de `admin-users`, buckets de Storage, cuenta/Worker de Cloudflare, cabeceras reales del dominio, protección de rama/environments de GitHub y alcance del token de Cloudflare.
- Ningún resultado local debe interpretarse como verificación de producción.

### 13.2 Fuera de este entorno

- Prueba física de la impresora MPT-II en Windows (Web Serial) y Android (Web Bluetooth): realizada después de la auditoría (2026-12-14) con Google Chrome en laptop Windows, laptop Windows 10 actualizada, tablet Android y teléfono Android; entorno Apple probado (Chrome, Safari y Brave) incompatible; Edge, Firefox y otros dispositivos no probados.
- Prueba visual/E2E con sesión real de los tres roles y de los modales nuevos.
- Mediciones de rendimiento y consumo con volúmenes reales (no se instrumentaron métricas de producción).

### 13.3 Decisiones no tomadas en esta auditoría

- No se modificaron código, SQL, RLS, RPC, migraciones, dependencias, configuración, workflow ni Cloudflare/Supabase.
- No se actualizó `memory-bank/` por restricción explícita de la tarea (queda desactualizado respecto a este informe).
- No se corrigieron los hallazgos; todos quedan documentados en `mejoras.md` para planificación.

---

## 14. Plan de acción recomendado

### 14.1 Correcciones obligatorias (antes de usar en producción)

| Orden | ID | Acción | Beneficio | Dificultad |
|---|---|---|---|---|
| 1 | SEC-01 | Verificar en modo lectura y aplicar con autorización lo pendiente en Supabase remoto (migraciones/snippets, `service_role`, bootstrap del Admin, redespliegue de `admin-users`) y comprobar los tres roles | Seguridad y funcionamiento real | Media |
| 2 | CI-03, CI-04, CI-01, CI-07 | Fijar acciones a SHA, declarar `environment` con aprobación, definir `"typecheck": "tsc -b"` y fusionar `development` → `main` con revisión | Despliegue controlado y trazable | Media |
| 3 | SEC-03, CF-01 | Añadir `public/_headers` (CSP en modo reporte primero, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors`); validar con `curl -I` tras desplegar | Mitigación de XSS/framing | Baja-Media |
| 4 | SEC-02, SEC-10 | Restringir CORS de `admin-users` por origen y añadir `Cache-Control: no-store` y `Vary: Origin`; redesplegar | Endurecimiento de la función administrativa | Baja |

### 14.2 Recomendadas (seguridad e integridad, sin bloqueo inmediato)

| Orden | ID | Acción | Beneficio | Dificultad |
|---|---|---|---|---|
| 5 | SEC-07, SEC-08 | Revocar EXECUTE innecesario (`tipo_prenda_medidas_canonical` de `PUBLIC`/`anon`; funciones trigger de roles de API) con migración de endurecimiento y revisión función por función | Mínimo privilegio | Baja-Media |
| 6 | SEC-04, AUTH-02 | Manejo global de 401/PGRST301 con `signOut`, y recuperación de contraseña | Sesión y operación | Media |
| 7 | SEC-05, DB-14 | Auditoría administrativa inmutable y atribución estable de pagos | Trazabilidad | Media-Alta |
| 8 | TEST-01, CI-02 | Pruebas de frontend/E2E y workflow de validación para PR/`development` con lint, tsc, build, audit y (si viable) pgTAP/integraciones | Regresiones y dependencias | Media |
| 9 | VAL-07, SEC-12 | Endurecer validación de tipos en `producto_variantes_payload`; documentar el GUC de borrado | Integridad/defensa en profundidad | Baja |
| 10 | DB-01/CFG-01 | Reproducir privilegios de `service_role` en migración idempotente o bootstrap documentado | Paridad local/remoto | Baja |

### 14.3 Optimizaciones y mejoras (incrementales, con medición)

| Orden | ID | Acción | Beneficio | Dificultad |
|---|---|---|---|---|
| 11 | PERF-07, PERF-08 | Invalidación acotada al guardar edición y carga perezosa del catálogo en el modal de pedido | Menos lecturas de Supabase | Baja |
| 12 | ARCH-05, PED-03 | `React.lazy` por rutas y revisión de `libphonenumber-js` | Carga inicial | Media |
| 13 | PED-10, PED-12, UX-08 | Decidir contadores y alinear README/PRODUCT; total del ticket coherente; `hoy` dinámico | Corrección funcional/documental | Baja |
| 14 | ARCH-16, ARCH-04, ARCH-13 | Versionar `vite-env.d.ts`; retirar assets sin uso; añadir `.env.example` | Mantenibilidad | Baja |
| 15 | DB-12, PED-04 | Medir triggers diferidos y búsqueda `ILIKE` con volumen antes de optimizar | Rendimiento de PostgreSQL | Baja (medir) / Alta (rediseño) |
| 16 | ARCH-06, ARCH-07, DB-05, FE-01 | Error Boundary, `strict`, tipos generados, `usersKeys` con `userId` | Calidad | Media |
| 17 | PED-11 | Definir con el negocio si se permiten pagos tras la entrega | Regla funcional | Media |

### 14.4 Orden sugerido

No implementar todo a la vez. Primero **14.1** (producción y pipeline), luego **14.2** (seguridad y trazabilidad), y abordar **14.3** por lotes pequeños con verificación de las suites locales en cada cambio. Cualquier cambio en SQL/RLS/RPC debe ir acompañado de sus pruebas pgTAP/HTTP y, si se aplica en remoto, de una verificación posterior en modo lectura.

---

## 15. Conclusión

PRISMAR SUITE presenta una base técnica sólida para su alcance: autorización en PostgreSQL con RLS y privilegios coherentes, RPC transaccionales bien diseñadas para pedidos, productos y pagos, Edge Function administrativa correctamente autorizada y una batería de pruebas locales que pasaba íntegra en la auditoría del 2026-12-14 (684 pgTAP + 246 comprobaciones HTTP + lint/tsc/build/audit). **Actualización 2026-12-15:** el build, lint, TypeScript y `npm audit` siguen correctos, pero pgTAP queda en **723/723 aserciones correctas en 12 archivos** y el archivo `13_pedido_entregado_pagos.test.sql` falla en su montaje; la migración `20261215000100` no está aplicada en local ni en remoto. El estado vigente y los 8 hallazgos nuevos están en §16.

**No se encontró ninguna vulnerabilidad crítica ni alta explotable en el estado local.** Los riesgos relevantes son de **verificación y endurecimiento** (estado remoto, cabeceras/CORS, sesión, auditoría) y de **proceso** (pipeline inactivo y sin validaciones). Los hallazgos nuevos son de prioridad baja o informativos y no comprometen la integridad de los datos; los más accionables son tres optimizaciones concretas de consumo (PERF-07, PERF-08, PERF-09), una mejora de integridad menor (VAL-07), dos ajustes de mantenibilidad (ARCH-16, DB-13), una limitación funcional a decidir (PED-11) y correcciones de documentación (PED-10 y cifras).

Antes de declarar el sistema operativo en producción debe cerrarse la brecha de verificación remota (SEC-01), activar el pipeline en condiciones y aplicar cabeceras de seguridad. El resto puede gestionarse de forma incremental usando `mejoras.md` como registro.

---

---

## 16. Actualización de auditoría — 2026-12-15 (vista «Ver pedido», QR real y pagos en entregados)

### 16.1 Información general

| Dato | Valor |
|---|---|
| Nombre del proyecto | PRISMAR SUITE (`prismar-suite`, versión `0.0.0`, privada) |
| Fecha de auditoría | 2026-12-15 |
| Rama / commit revisado | `development` · `71e4755` — «feat: agrega los codigos qr reales con redireccion a /pedido/:id, tambien modifica el comportamiento de los pagos en un pedido entregado» |
| Rama `main` | `848e82e` (2026-12-11), **38 commits por detrás**; sin `.github/workflows/` ni `wrangler.jsonc` |
| Árbol de trabajo | Limpio al inicio; al cierre solo se modificaron `README.md`, `mejoras.md` y `AUDITORIA_TECNICA.md` |
| Alcance | Cambios de `src/features/pedidos/` (PedidoDetalle*, pedido-detalle-utils, pedidos-api, use-pedidos, ticket-model, PedidoImpresionModal), `src/App.tsx`, `src/types/database.ts`, migraciones `20261215000000` y `20261215000100`, pruebas pgTAP 12 y 13, build, dependencias y PostgreSQL local (solo lectura) |
| Excluido | `node_modules/`, `dist/` (salvo métricas del build), `.git/`, `.env`, `supabase/.temp/**`; las integraciones `supabase/tests/edge/*` no se re-ejecutaron |
| Tecnologías verificadas | React 19.3.1, React Router 8.5.4, `@supabase/supabase-js` 2.120.0, TanStack Query 5.108.7, React Hook Form 7.93.0, Zod 4.6.7, `qrcode-generator` 1.5.2, Supabase/PostgreSQL (local), Edge Function `admin-users`, Vite 8.4.2, TypeScript 6.0.3, Cloudflare Workers por configuración. Sin dependencias nuevas |
| Acceso remoto | **No disponible ni utilizado**. Sin `db push`, `migration up --linked`, `functions deploy`, `wrangler deploy` ni cambios en Supabase/Cloudflare remotos |
| Entorno | Windows, Node v22.22.3, Docker 29.10.1; stack local activo (`127.0.0.1:54321/54322`), runtime de Edge detenido, Supabase CLI 3.6.0 |
| Limitaciones | Proyecto remoto no verificado; integraciones HTTP no re-ejecutadas (claves locales no presentes en la sesión y no se leyó `.env`); prueba visual/E2E no ejecutada; base local sin migración `20261215000100` |

### 16.2 Estado funcional

Módulos identificados: autenticación y sesión, Tallas, Empresas, Tipos de prenda, Productos, Pedidos, **Ver pedido (`/pedido/:id`)**, Cuentas Bancarias, Pagos, Gestionar usuarios (Edge Function), Dashboard (placeholder) e impresión térmica MPT-II.

**Funcionalidades nuevas verificadas por código (2026-12-15):**

- **Vista `/pedido/:id`:** ruta explícita en `src/App.tsx:54`, dentro de `RequireRole allow={BUSINESS_ROLES}`; valida UUID antes de consultar; muestra cabecera con número, pills Entregado/Pendiente e Inactivo, menú Imprimir/Editar/Desactivar/Reactivar y Eliminar solo Admin; productos con búsqueda/filtro y cambio de estado por línea; tarjeta Pagos; tarjetas de notas y cliente/entrega (WhatsApp); impresión. Evidencia: `PedidoDetallePage.tsx`, `PedidoDetalleHeader.tsx`, `PedidoDetalleProductos.tsx`, `PedidoDetallePagos.tsx`, `PedidoDetalleNotas.tsx`, `PedidoDetalleCliente.tsx`.
- **Entrega global independiente:** la migración `20261215000000` redefine `assert_pedido_integridad` (solo exige ≥1 línea) y crea `set_pedido_entregado(uuid)` (`SECURITY DEFINER`, `search_path=''`, Admin/Manager, idempotente, `FOR UPDATE`). No toca `pedido_items`. Las RPC `create_pedido_with_items`/`update_pedido_with_items` conservan el rechazo de `p_entregado = true` con líneas incompletas y el formulario sigue transformando las líneas a `completo: true` al marcar «Pedido entregado». La acción de la vista se deshabilita si no hay líneas o si los pagos no terminaron de cargar.
- **Pagos en pedidos entregados:** la migración `20261215000100` añade `update_pedido_pagos(uuid, jsonb, uuid[])`; `pedidos-api.ts:455-467` y `useUpdatePedidoPagos` la consumen; `PedidoDetallePagos` ya no recibe bloqueo por entrega y aplica altas, ediciones y eliminaciones al momento. El modal de `/pedidos` sigue siendo solo lectura para entregados (`PedidoFormModal.tsx:172,605-608`).
- **QR real del pedido:** `crearUrlQrPedido` (`ticket-model.ts:8-22`) construye `https://prismar-suite.jorqware.workers.dev/pedido/{uuid}`; dominio fijo en `TICKET_QR_BASE_URL`; UUID inválido → sin QR y aviso «QR NO DISPONIBLE: PEDIDO SIN IDENTIFICADOR VÁLIDO». La vista previa y ESC/POS usan el mismo item `tipo: 'qr'`; `PedidoImpresionModal` pasa `pedidoId`.
- **Eliminación de pedidos con pagos:** `pagos.pedido_id` usa `ON DELETE RESTRICT`; `delete_pedido` no elimina pagos y propaga `23503`. En `/pedido/:id` el botón Eliminar se deshabilita si `pagos.length > 0` (`PedidoDetallePage.tsx:433`); en `/pedidos` no se deshabilita (PED-14).
- **Confirmaciones presentes:** `PedidoEntregadoModal` (advierte productos pendientes), `PedidoItemEstadoModal` (cambio de estado de línea), `PagoDeleteModal` (en `/pedidos` avisa que la eliminación se aplica al pulsar «Guardar pedido»; en `/pedido/:id` informa de la eliminación inmediata) y `PedidoDeleteModal`. No existe un diálogo genérico de confirmación al guardar el pedido.

**Parcialmente implementado o no verificado:**

- **Notas del taller:** solo estado local (`notasPorPedido` en `PedidoDetallePage.tsx:191,471-475`); no hay columna ni persistencia; la UI lo advierte (PED-16).
- **Test pgTAP 13:** falla en el montaje por un `INSERT` inválido en `cuentas_bancarias` (TEST-07) y la migración `20261215000100` no está aplicada en la base local (DB-15).
- **No verificado:** ejecución real en local/remoto del flujo de pagos en entregados (la función no existe en local); QR escaneado desde dispositivo; prueba visual de `/pedido/:id`; integraciones HTTP del 2026-12-15.
- **Pendiente/obsoleto:** Dashboard sigue siendo placeholder; `/pedidos` no muestra contadores (PED-10); no hay tabla de clientes ni notas persistentes; sin recuperación de contraseña ni MFA.
- **Inconsistencias:** PED-13 (el cambio de estado de una línea reenvía todos los pagos como `update`), PED-14 (eliminar desde el listado no se deshabilita con pagos), PED-12 (el total del ticket desde el listado sigue cacheado) y UX-09 (texto del banner de solo lectura).

### 16.3 Estado de seguridad

**Autenticación:** sin cambios respecto al informe base. Supabase Auth con correo y contraseña, sesión persistida por `@supabase/supabase-js`, `AuthProvider` suscrito a `onAuthStateChange` y perfil/rol leído de `public.users`. `RequireAuth` bloquea sesiones sin perfil o con rol inválido. La ruta `/pedido/:id` está dentro de `RequireAuth` y `RequireRole` (`BUSINESS_ROLES`), por lo que un `user` o un anónimo son redirigidos; los QR impresos no exponen una ruta pública.

**Autorización y RPC:**

- No se añadieron tablas ni políticas RLS en `20261215000000`/`20261215000100`; la consulta local de solo lectura confirma RLS en las 10 tablas de `public` y 34 políticas.
- `set_pedido_entregado(uuid)` y `update_pedido_pagos(uuid, jsonb, uuid[])` son `SECURITY DEFINER` con `search_path = ''`, leen `current_app_role()` y exigen `admin` o `manager`; revocan EXECUTE a `PUBLIC`/`anon` y lo conceden solo a `authenticated`; bloquean la fila del pedido con `FOR UPDATE`.
- `update_pedido_pagos` valida con `pagos_payload(p_pagos, true)` (máximo 200 pagos por pedido), pertenencia de todos los pagos y de los UUID a eliminar, ausencia de duplicados y de solapamiento entre `update` y delete, cuenta activa para altas y cambios de cuenta, saldo no negativo y abonado ≤ total oficial; solo inserta/actualiza/elimina en `public.pagos`.
- `authenticated` conserva solo `SELECT` sobre `pedidos`, `pedido_items` y `pagos`; las escrituras siguen pasando por RPC. Las líneas de un pedido entregado siguen bloqueadas por triggers (`guard_pedido_items_entregado`) y `update_pedido_with_items` rechaza editar un entregado.
- `delete_pedido` sigue siendo solo Admin; la FK `ON DELETE RESTRICT` de `pagos.pedido_id` impide borrar pedidos con pagos.

**Datos y frontend:** la vista de detalle solo es accesible a Admin/Manager (ruta + RLS SELECT). El enlace de WhatsApp usa el teléfono E.164 validado, `wa.me` construido solo con dígitos, `encodeURIComponent` para el mensaje y `rel="noopener noreferrer"`. No se encontró `dangerouslySetInnerHTML`, `innerHTML`, `eval` ni `window.open` en el código revisado. El QR contiene solo la base URL y el UUID del pedido; no incluye cliente, teléfono, productos ni importes. Las notas del taller no se envían a la base de datos. Las validaciones de montos, cuentas y fechas permanecen en Zod, en la UI y en PostgreSQL.

**Credenciales y exposición:** no hay cambios en variables de entorno ni en el uso de claves. El frontend sigue usando solo la clave publicable; no se inspeccionó de nuevo el bundle en busca de secretos (revisión del 2026-12-14: sin claves). No se verificaron en remoto privilegios, políticas ni versión de `admin-users`.

**Riesgos y hallazgos:** no se identificó ninguna vulnerabilidad crítica ni alta nueva en local. Riesgos altos previos siguen abiertos y no verificados: SEC-01 (estado remoto de Supabase) y PED-01 (migraciones sin aplicar en remoto), ahora ampliados a `20261215000000` y `20261215000100`. Hallazgos nuevos: TEST-07 (Media, prueba rota), DB-15 (Media, migración sin aplicar y snippet inexistente), PED-13 (Baja, sobreescritura de pagos con datos obsoletos al cambiar estado de línea), PED-14 (Baja, UX de eliminación), PED-15 (Baja, dominio del QR fijo y ruta no pública), PED-16 (Baja, notas sin persistencia), PERF-10 (Baja/Informativa) y UX-09 (Informativa). Detalle con evidencia en §16.6.

### 16.4 Estado de rendimiento

**Acceso a datos (análisis estático, sin medición de producción):**

- Al abrir `/pedido/:id`, `fetchPedidoDetalle` lanza 2 consultas en paralelo (cabecera y líneas) y `fetchPagosPedido` una tercera; se reutilizan las cachés por usuario de empresas, tipos de prenda y cuentas bancarias (hasta 5-6 lecturas si están frías). No hay N+1: las líneas y los pagos se traen en una consulta cada uno.
- La impresión desde `/pedidos` monta `PedidoImpresionModal`, que ejecuta `usePedidoDetalleQuery` (2 lecturas) si el detalle no está en caché; desde `/pedido/:id` reutiliza la caché. La impresión no escribe en Supabase.
- Las mutaciones de pedidos invalidan `pedidosKeys.all(userId)`, lo que refresca listado, detalle (2 consultas) y pagos (PERF-07 vigente; en la vista de detalle implica relecturas adicionales tras guardar pagos o cambiar una línea).
- `update_pedido_pagos` y `set_pedido_entregado` bloquean la fila del pedido con `FOR UPDATE`, serializando operaciones concurrentes sobre pagos y entrega. `update_pedido_pagos` recalcula el total oficial (`SUM(precio × cantidad)`) y el abonado (`SUM(monto)`) en cada llamada; el coste es proporcional a las líneas/pagos del pedido (máximo 200 pagos).
- **PED-13:** cambiar el estado de una línea desde el detalle ejecuta `update_pedido_with_items` con todas las líneas y todos los pagos actuales como `update` (`PedidoDetallePage.tsx:330-338`); además de trabajo innecesario, actualiza `updated_by`/`updated_at` de los pagos y puede sobrescribir cambios concurrentes con la lista cargada en pantalla.
- No se ejecutó `EXPLAIN` nuevo ni mediciones de red; las observaciones son de código.

**Frontend y carga:**

- Build 2026-12-15: 3.529 módulos transformados; JS 1.100,84 kB (gzip 301,74 kB) y CSS 59,46 kB (gzip 10,28 kB), en un único chunk, sin sourcemaps; aviso de chunk > 500 kB. El aumento respecto al 2026-12-14 (1.069,37 kB / 47,82 kB) corresponde a la vista de detalle (`pedido-detalle.css`, 16,6 kB) y su lógica.
- `PedidoDetallePage` usa `useMemo` para la fecha de Santiago y delega búsquedas/filtros locales en `PedidoDetalleProductos` (sin paginación local; el pedido tiene un máximo razonable de líneas). No se identificaron suscripciones ni temporizadores sin limpieza en el código nuevo.
- Estados de carga y error propios (skeleton, reintento, bloqueo de acciones mientras hay mutaciones o carga); las acciones de pagos se deshabilitan mientras hay operación en curso. La página valida el UUID antes de consultar.

### 16.5 Resultados de pruebas (2026-12-15, solo local)

| Prueba | Comando / evidencia | Resultado | Observación |
|---|---|---|---|
| Lint | `npm run lint` | **PASS** (código 0) | Sin errores ni avisos |
| TypeScript | `npx tsc -b` | **PASS** (código 0) | Sin cambios en `tsconfig`; `strict` sigue deshabilitado |
| Build | `npm run build` | **PASS** | 3.529 módulos; JS 1.100,84 kB (gzip 301,74 kB); CSS 59,46 kB (gzip 10,28 kB); aviso de chunk > 500 kB; sin sourcemaps |
| Dependencias | `npm audit` | **0 vulnerabilidades** | Sin instalaciones nuevas |
| pgTAP | `npm run test:db` | **723/723 PASS en 12 archivos**; archivo 13 **FAIL** | `13_pedido_entregado_pagos.test.sql`: `ERROR: new row for relation "cuentas_bancarias" violates check constraint "cuentas_bancarias_normal_datos_check"` en la línea 28; 0/35 aserciones ejecutadas. `12_pedido_entregado_independiente.test.sql`: 17/17 PASS |
| SQL local (solo lectura) | `supabase_migrations.schema_migrations`, `pg_proc`, `pg_policies`, `pg_tables` | **Verificado** | Última migración aplicada `20261215000000`; `set_pedido_entregado` existe; `update_pedido_pagos` **no existe** (falta `20261215000100`); RLS en 10 tablas y 34 políticas |
| Integraciones HTTP locales | `npm run test:functions:local`, `test:catalogs:local`, `test:productos:local`, `test:pedidos:local`, `test:cuentas-pagos:local` | **No ejecutadas** | Requieren `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` locales; no estaban presentes en la sesión y no se leyó `.env`; el runtime de Edge estaba detenido. Última ejecución registrada: 2026-12-14 (41/42/37/72/62) |
| Prueba manual/de impresión | — | **No ejecutada** | No se probó la impresión física del QR ni su escaneo desde un dispositivo |
| Prueba visual / E2E | — | **No ejecutada** | La ruta `/pedido/:id` no se capturó y no existe framework E2E |
| Proyecto remoto Supabase / Cloudflare | — | **No verificado** | Sin credenciales ni autorización; ninguna operación remota |

**Diferencia entre tipos de verificación:** lint, `tsc -b`, build, `npm audit`, pgTAP y consultas SQL locales fueron **ejecutados** el 2026-12-15. La revisión funcional, de seguridad y rendimiento de la vista de detalle, el QR y los pagos en entregados es **análisis estático de código**; no se ejecutó el flujo completo en navegador ni contra un backend remoto.

### 16.6 Hallazgos y recomendaciones

| Identificador | Categoría | Descripción | Evidencia | Archivo / ubicación | Impacto | Prioridad | Recomendación | Estado |
|---|---|---|---|---|---|---|---|---|
| TEST-07 | Pruebas | El test pgTAP 13 falla en el montaje: inserta una cuenta bancaria solo con `nombre`, incumpliendo `cuentas_bancarias_normal_datos_check` | Salida `npm run test:db`: `23514` en `13_pedido_entregado_pagos.test.sql:28`; 0/35 ejecutadas | `supabase/tests/database/13_pedido_entregado_pagos.test.sql:28`; `supabase/migrations/20261214000000_create_cuentas_bancarias_pagos.sql:153-163` | La RPC `update_pedido_pagos` no tiene cobertura pgTAP efectiva y la suite local falla siempre | Media | Insertar una cuenta con banco, tipo, número, RUT y titular válidos; aplicar `20261215000100` en local y reejecutar | Confirmado |
| DB-15 | Base de datos / despliegue | `20261215000100` no está aplicada en local (`update_pedido_pagos` ausente en `pg_proc`; `schema_migrations` llega a `20261215000000`) ni en remoto. No hay snippet incremental para `20261215000000`; el snippet de instalación incluye `update_pedido_pagos` pero no `set_pedido_entregado` | Consultas de solo lectura a `schema_migrations` y `pg_proc`; `supabase/snippets/*` | `supabase/migrations/20261215000100_pedido_entregado_pagos.sql`; `supabase/snippets/20261214_cuentas_bancarias_pagos.sql` | La tarjeta Pagos del detalle falla en local/remoto con `PGRST202`; la entrega independiente no puede instalarse en una base existente sin la migración | Media | Aplicar migraciones con autorización; crear y validar el snippet incremental de `20261215000000`; verificar en modo lectura | Confirmado |
| PED-13 | Integridad / rendimiento | Cambiar el estado de una línea desde `/pedido/:id` envía todas las líneas y **todos los pagos actuales como `op: update`** mediante `update_pedido_with_items` | `construirPedidoInput(detalle, pagosToInput(pagos), { items })` | `src/features/pedidos/PedidoDetallePage.tsx:330-338`; `pedido-detalle-utils.ts:96-137`; `pedidos-api.ts:391-414` | Escrituras innecesarias sobre pagos, cambio de `updated_by`/`updated_at` y posible sobreescritura de cambios concurrentes | Baja | Enviar `pagos: []` (los pagos omitidos permanecen intactos) o crear una RPC acotada para el estado de una línea | Confirmado |
| PED-14 | UX / integridad funcional | En `/pedidos` la acción Eliminar no se deshabilita cuando el pedido tiene pagos; en `/pedido/:id` sí. El error `23503` se muestra como toast tras confirmar | `pagos_pedido_id_fkey` con `ON DELETE RESTRICT`; `pagos.length > 0` en el detalle | `src/features/pedidos/PedidoRow.tsx:76-84`; `PedidosPage.tsx:148-159`; `PedidoDetallePage.tsx:433` | Experiencia inconsistente; operación destinada a fallar tras la confirmación; sin riesgo de integridad | Baja | Consultar la existencia de pagos o exponer un indicador en `list_pedidos` y deshabilitar la acción con motivo | Confirmado |

| PED-15 | Seguridad / configuración | El dominio del QR está fijo en `TICKET_QR_BASE_URL = 'https://prismar-suite.jorqware.workers.dev'`; el destino `/pedido/:id` exige sesión y rol Admin/Manager | `crearUrlQrPedido`; `RequireRole` | `src/features/pedidos/impresion/ticket-model.ts:8-22`; `src/App.tsx:52-56` | Cambiar de dominio/entorno exige modificar código; un cliente que escanee sin sesión será redirigido al login | Baja | Parametrizar la base por entorno si hay más despliegues; documentar el uso interno del QR o decidir una vista pública | Confirmado |
| PED-16 | Funcional | «Notas del taller» solo viven en el estado local de `/pedido/:id`; no hay columna ni RPC y se pierden al recargar | `notasPorPedido` en estado local; textos de aviso en la tarjeta | `src/features/pedidos/PedidoDetallePage.tsx:191,471-475`; `PedidoDetalleNotas.tsx:76-78,110-112` | Funcionalidad parcial; la UI advierte de la no persistencia | Baja | Persistir en `pedidos` con RPC acotada si el negocio lo requiere, o retirar la tarjeta | Confirmado; parcial |
| PERF-10 | Rendimiento | El detalle dispara hasta 5 consultas al abrir si las cachés están frías; la impresión desde el listado añade 2 lecturas del detalle; el bundle único crece a 1.100,84 kB (CSS 59,46 kB) sin code splitting | Build 2026-12-15; `usePedidoDetalleQuery` en `PedidoImpresionModal` | `PedidoDetallePage.tsx:171-175`; `pedidos-api.ts:325-384`; `PedidoImpresionModal.tsx:65`; `src/styles/pedido-detalle.css` | Latencia inicial y red evitables en parte; sin medición real | Baja / Informativa | Medir en panel de red; diferir cuentas hasta abrir Pagos; valorar `React.lazy` por ruta | Confirmado (análisis estático) |
| UX-09 | UX / documentación en UI | El modal de solo lectura indica «solo puede desactivarse o reactivarse desde el listado», aunque la cabecera del detalle ofrece esas acciones; Editar sigue habilitado y abre un modal bloqueado | Banner del formulario y menú del detalle | `PedidoFormModal.tsx:647-654`; `PedidoDetalleHeader.tsx:39-67,97-107` | Texto impreciso y acción que abre una vista no editable | Informativa | Ajustar el texto o deshabilitar Editar en pedidos entregados | Confirmado |

**Observaciones preventivas (sin vulnerabilidad confirmada):**

- La ruta `/pedido/:id` y el QR dependen de la sesión; no se encontró exposición de datos sensibles en el QR. Si se decidiera abrir una vista pública para clientes, debería ser una ruta/RPC separada con datos mínimos y no reutilizar las consultas actuales de Admin/Manager.
- `update_pedido_pagos` y `set_pedido_entregado` siguen el patrón seguro de las RPC existentes; su aplicación en remoto y verificación efectiva siguen pendientes (SEC-01/PED-01).
- No se encontraron vulnerabilidades críticas ni altas nuevas en el código revisado; el riesgo principal continúa siendo la diferencia entre el repositorio y el estado real de Supabase/Cloudflare.

### 16.7 Conclusión técnica

La vista «Ver pedido», el QR real hacia `/pedido/:id` y los pagos en pedidos entregados están **implementados en código** y son coherentes con la arquitectura existente: ruta protegida por rol, consultas sujetas a RLS, RPC `SECURITY DEFINER` con `search_path = ''` y validación explícita de rol, bloqueo de fila y validación de saldos. La entrega global independiente y la eliminación física de pagos están bien delimitadas en SQL y no debilitan los controles previos.

Sin embargo, **el estado actual no está completamente verificado**: la migración `20261215000100` no está aplicada en la base local (ni consta en remoto), el test pgTAP 13 falla en su montaje y no cubre la RPC, y las integraciones HTTP, la prueba visual de la nueva vista, el escaneo del QR y la impresión física no se re-ejecutaron el 2026-12-15. El build, lint, TypeScript, `npm audit` y las 723 aserciones pgTAP de los 12 archivos restantes sí se ejecutaron y pasaron.

No se puede afirmar que el sistema sea «100 % seguro» ni que el rendimiento sea óptimo: no hay mediciones de producción, el proyecto remoto no se verificó y persisten los riesgos de endurecimiento y proceso del informe base. Antes de considerar estas funcionalidades operativas en producción deben corregirse TEST-07 y DB-15, aplicarse las migraciones con autorización, verificarse en remoto y completarse las pruebas visuales y funcionales pendientes descritas en `mejoras.md` §29.6. Ningún archivo de la aplicación, SQL funcional, configuración o dependencia fue modificado en esta auditoría.

*Auditoría realizada sin modificar código fuente, SQL funcional, configuración, dependencias ni entornos remotos. Documentos actualizados: `AUDITORIA_TECNICA.md`, `README.md`, `mejoras.md` (revisión original 2026-12-14 y actualización 2026-12-15 en §16).*

## 17. Actualización de auditoría — 2026-12-16 (Dashboard financiero y scripts demo)

### 17.1 Información general

| Dato | Valor |
|---|---|
| Fecha | 2026-12-16 |
| Rama / commits revisados | `development` · `955441b`; implementación y correcciones en `f475866`, `9d09f94` y `955441b` |
| Rama `main` | `848e82e` (2026-12-11), **48 commits por detrás**; sin workflow ni `wrangler.jsonc` |
| Árbol de trabajo | Limpio al inicio; en esta tarea solo se modificaron documentos (`README.md`, `mejoras.md`, `AUDITORIA_TECNICA.md`, `PRODUCT.md`, `DESIGN.md`) |
| Alcance | Cambios recientes del Dashboard (`src/features/dashboard/`, `src/styles/dashboard.css`, `App.tsx`, `main.tsx`), scripts `supabase/snippets/dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql`, eliminación de `supabase/schema/README.md` y coherencia documental |
| Acceso remoto | **No utilizado**. Sin operaciones en Supabase ni Cloudflare; no se ejecutaron los scripts demo ni migraciones |
| Verificación | `npm run lint`, `npx tsc -b`, `npm run build`; 11/11 comprobaciones Node/esbuild de cálculos; `impeccable detect`; fixture del CSS compilado a 1440/768/390/320 px |
| Limitaciones | Sin prueba con sesión autenticada/E2E; pgTAP, integraciones HTTP y `npm audit` no re-ejecutados en esta tarea; scripts demo no ejecutados; sin medición de rendimiento con volúmenes grandes |

### 17.2 Estado funcional actualizado

- **Dashboard (`/dashboard`):** implementado para Admin y Manager; deja de ser placeholder. La antigua `/cuentas` redirige a `/dashboard`. `ModulePlaceholder.tsx` queda en el repositorio sin uso. **Esta sección reemplaza las referencias históricas a Dashboard como placeholder de §1–§16.**
- **Selector y tarjetas:** mes actual de Santiago por defecto, últimos 12 meses o desde el mes con actividad más antiguo (pedidos, pagos de pedidos activos o gastos), sin meses futuros. Pagos recibidos y variación se calculan por `fecha_pago` y excluyen los pagos de pedidos inactivos; pedidos creados y valor de pedidos contabilizan exclusivamente pedidos activos (`pedidos.activo = true`) por `created_at` con `SUM(precio × cantidad)` (los entregados activos siguen contando); la variación compara pagos recibidos contra el mes calendario anterior y muestra «Sin base de comparación» si el mes anterior es `$0`. Estado vigente al 2026-12-18.
- **Actividad mensual:** gráfico CSS de seis meses terminando en el mes seleccionado con tooltip en portal sobre `.menu`/`--shadow-menu` (mes/año, pedidos, pagos recibidos, valor de pedidos).
- **Cuentas por cobrar:** suma de saldos positivos por pedido (`total oficial − todos sus pagos`) de pedidos creados hasta el último día del mes seleccionado, incluidos meses anteriores y excluidos los posteriores. El texto secundario muestra el saldo pendiente de pedidos de meses anteriores y el criterio indica la fecha límite del mes. Los pedidos inactivos conservan su deuda; no existe anulación; no se cuentan saldos negativos.
- **Pagos por cuenta:** pagos del mes agrupados por `cuenta_bancaria_id` según `fecha_pago`, con nombre real de la cuenta y orden descendente.
- **Últimos pedidos:** pedidos del mes seleccionado, orden más reciente → más antiguo, filtro **Con saldo pendiente** (predeterminado) / **Sin saldo pendiente** / **Todos**, cinco filas iniciales, botón **Cargar más pedidos** / **Mostrar menos** centrado bajo la tabla, saldo pendiente con tokens `warning` (> 0) y `success` (= 0), y `RowActionsMenu` → `/pedido/:id`.
- **Seguridad y datos:** el Dashboard solo lee `pedidos`, `pedido_items`, `pagos` y `cuentas_bancarias` mediante las RLS vigentes (Admin/Manager); no se crearon tablas, columnas, RPC, vistas, triggers, índices, políticas ni migraciones. Las consultas usan paginación de 1000 filas y bloques de 100 pedidos, con agregación en cliente por `America/Santiago` y claves TanStack Query bajo `['pedidos', userId, 'dashboard', ...]`.
- **Scripts demo manuales:** `dashboard_demo_seed.sql` (50 pedidos sep 11 / oct 14 / nov 10 / dic 15 de 2026, 101 líneas desde catálogo real, 65 pagos con escenarios completos/parciales/sin pago) y `dashboard_demo_cleanup.sql` (eliminación exclusiva por UUID reservados `d3a00000-`, `d3a00001-`, `d3a00002-`, transaccional e idempotente). No son migraciones, no modifican el esquema y **no se ejecutaron**; el seed avanza 50 números de `numero_pedido` y exige al menos 2 productos activos, 3 variantes con precio > 0 y una cuenta activa.
- **Esquema:** `supabase/schema/README.md` fue eliminado en `f475866`; permanecen los 12 archivos SQL consolidados y ahora hay 3 snippets manuales en `supabase/snippets/`.

### 17.3 Verificación y riesgos

- **Resultados registrados (2026-12-16):** lint correcto; `tsc -b` correcto; build correcto (3542 módulos; JS 1.131,03 kB / gzip 308,97 kB; CSS 71,29 kB / gzip 11,87 kB; aviso de chunk >500 kB; sin sourcemaps); 11/11 comprobaciones Node de pagos por fecha, variación, cuentas por cobrar con meses anteriores y exclusión de pedidos posteriores; `impeccable detect` sin hallazgos en los archivos tocados (solo reglas regex); fixture visual en 1440/768/390/320 px.
- **No verificado:** ejecución real contra Supabase con sesión autenticada, pruebas E2E, ejecución de los scripts demo en PostgreSQL/Supabase, pruebas pgTAP y de integración actualizadas para el Dashboard (no existen pruebas específicas de frontend), comportamiento con grandes volúmenes históricos y estado remoto de Supabase/Cloudflare.
- **Riesgos/limitaciones abiertos:** sin reportes adicionales, exportaciones, comprobantes ni vista pública por QR; los scripts demo requieren revisión manual antes de ejecutarse y consumen la secuencia de `numero_pedido`; la agregación en cliente de pedidos históricos y todos sus pagos para cuentas por cobrar es adecuada al volumen de una PYME pero debe medirse si el volumen crece; siguen pendientes TEST-07, la verificación remota y los hallazgos de endurecimiento de §10 y `mejoras.md` §31.
- **Documentación:** `README.md`, `mejoras.md` (§31), `PRODUCT.md` y `DESIGN.md` se actualizaron para eliminar las referencias obsoletas a Dashboard como placeholder y describir el estado real; esta revisión no modificó código, SQL, configuración, dependencias ni entornos.

### 17.4 Conclusión

El Dashboard financiero mensual está implementado en el repositorio con cálculos separados por criterio temporal, sin cambios de base de datos y reutilizando las RLS y patrones existentes. La verificación disponible cubre compilación, tipos, lint, lógica de cálculos, detector y revisión con fixture; quedan explícitamente pendientes la prueba autenticada/E2E, la ejecución de los scripts demo y la verificación remota. Este documento no re-audita el resto del proyecto ni modifica afirmaciones históricas anteriores más allá de la sustitución indicada en §17.2.

*Actualización documental del 2026-12-16 sin modificar código fuente, SQL funcional, configuración, dependencias ni entornos remotos.*
