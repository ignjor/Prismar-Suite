# mejoras.md — Auditoría de seguridad y mejoras pendientes de Prismar Suite

Documento de trabajo para priorizar correcciones. Registra hallazgos verificados, riesgos pendientes de comprobación, cambios de configuración y pruebas recomendadas. **No certifica que el sistema sea seguro ni que la auditoría esté completa.**

## 1. Metadatos de la auditoría

| Dato | Valor |
|---|---|
| Fecha de auditoría | 2026-12-12 |
| Rama auditada | `development` |
| Último commit | `ef275c3` — `fix: arregla bug de la db con el role de users mediante comandos en la db` |
| Estado inicial del árbol | `README.md` modificado localmente con una sección manual sobre permisos SQL. Se incorporó a esta revisión sin descartarla. |
| Entorno | Windows, Node.js v22.22.3, npm 10.9.8, Supabase CLI 3.6.0, Docker 29.10.1 |
| Stack verificado | Vite 8.4.2, React 19.3.1, TypeScript 6.0.3, TanStack Query 5.108.7, React Router 8.5.4, Supabase JS 2.120.0, Zod 4.6.7 |
| Alcance | `src/`, `supabase/`, configuración Vite/TS/ESLint, dependencias, `.gitignore`, documentación, migraciones, RLS, Edge Functions y pruebas |
| Acceso al proyecto remoto | **No disponible**. No se usaron credenciales remotas ni se ejecutó SQL remoto |
| Operaciones realizadas | Lecturas locales, `npm audit`, lint, typecheck, build, pgTAP, integración local y consultas de solo lectura al PostgreSQL local |
| Archivos modificados | Solo `README.md` y `mejoras.md` (renombrado desde `MEJORAS.md`) |

## 2. Alcance y metodología

La revisión combinó inspección estática y verificaciones locales:

1. Estado de Git, rama, commit y cambios locales.
2. Lectura de `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js` e `index.html`.
3. Lectura de todas las migraciones, políticas RLS, funciones, triggers y configuración de Supabase.
4. Lectura completa de la Edge Function `admin-users` y de sus módulos auxiliares.
5. Lectura del frontend de autenticación, RBAC, Tallas, usuarios y cliente Supabase.
6. `npm audit --json`, `npm run lint`, `npx tsc -b`, `npm run build`.
7. `npm run test:db` (90 aserciones pgTAP) y `npm run test:functions:local` (41 comprobaciones).
8. Consultas de solo lectura al PostgreSQL local: RLS, políticas, privilegios, funciones, triggers y roles.
9. Búsqueda de secretos en archivos versionados y en el historial de Git, sin imprimir valores.
10. Revisión de Storage y de la configuración remota: **no verificables** sin acceso administrativo.

La evidencia se obtuvo del código y del entorno local. Las afirmaciones sobre el proyecto remoto se marcan como pendientes cuando no pudieron comprobarse.

## 3. Limitaciones de la revisión

- No hubo acceso de lectura ni de escritura al proyecto remoto de Supabase.
- No se ejecutaron migraciones, `db push`, `migration list --linked`, despliegues de Edge Functions ni SQL remoto.
- No se verificaron las políticas RLS efectivas del remoto ni los privilegios SQL remotos.
- No se verificó la versión desplegada de `admin-users` ni su configuración `verify_jwt`.
- No se verificó la configuración remota de Auth (registro, confirmaciones, expiración de JWT, rate limits, MFA).
- No se verificaron buckets ni políticas de Storage.
- No se probó la interfaz en navegador con cuentas reales de los tres roles.
- No se hizo pentesting, fuzzing, pruebas de carga ni inyección de fallos en las compensaciones.
- No se analizó la cadena de suministro más allá de `npm audit`.
- No se auditó la infraestructura de Supabase, el hosting ni la red.
- No se modificó código, RLS, SQL, dependencias, `.env` ni configuraciones de autenticación.

## 4. Estado general de seguridad

**No se confirmó ninguna vulnerabilidad de severidad crítica o alta en el entorno local.** Los dos riesgos de severidad alta son condicionales al estado remoto, que no pudo verificarse.

Fortalezas verificadas:

- El rol se lee de `public.users`, no de `user_metadata`.
- `public.users` no permite escrituras a `authenticated`; solo `service_role` escribe desde la Edge Function.
- `public.tallas` aplica una matriz RLS por rol en local y las pruebas pgTAP la cubren.
- `current_app_role()` es `SECURITY DEFINER`, sin parámetros, con `search_path = ''` y EXECUTE restringido.
- La Edge Function valida el JWT, exige rol Admin y usa `service_role` solo en servidor.
- Las claves nuevas `sb_secret_*` se envían solo en `apikey`, no en `Authorization: Bearer`.
- No se encontraron claves reales en archivos versionados ni en el historial revisado.
- `npm audit` no reporta vulnerabilidades conocidas.
- El último Admin está protegido por la Edge Function y por un trigger transaccional.
- No se encontraron patrones de XSS peligrosos (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`).

Debilidades principales:

- Estado remoto no verificado: migraciones, RLS, Edge Function y Auth.
- Permisos SQL manuales no reproducibles en migraciones.
- CORS comodín en la función administrativa.
- Sin CSP ni cabeceras de seguridad en el repositorio.
- Sin manejo global de sesión expirada ni recuperación de contraseña.
- Sin auditoría de acciones administrativas.
- Posible acceso con JWT vigente tras deshabilitar o banear una cuenta.
- Sin pruebas de frontend, sin CI/CD y sin typecheck de las Edge Functions.
- `public.empresas` sin DDL base versionado.
- Modelo de datos del negocio inexistente: pedidos, clientes, productos, precios, cuentas y pagos.

## 5. Resumen de hallazgos

Distribución: **0 críticas, 2 altas (condicionales al remoto), 12 medias, 26 bajas, 10 informativas y 1 cambio de configuración**. No se marca ningún hallazgo de seguridad como resuelto si solo se documentó una recomendación.

| ID | Severidad | Estado | Hallazgo | Ubicación |
|---|---|---|---|---|
| ALTA-01 | Alta | Pendiente de validar | RLS de `tallas` depende de una migración correctiva no verificada en remoto | `supabase/migrations/20261211000000_create_tallas.sql`, `20261212000100_secure_tallas_rls.sql` |
| ALTA-02 | Alta | Pendiente de validar | Estado remoto de RBAC, `public.users` y `admin-users` no verificado | Migraciones, `supabase/functions/admin-users/*`, proyecto remoto |
| MED-01 | Media | Confirmado | CORS comodín en la función administrativa | `supabase/functions/admin-users/http.ts` |
| MED-02 | Media | Confirmado | Sin CSP ni cabeceras de seguridad en el repositorio | `index.html`; ausencia de configuración de hosting |
| MED-03 | Media | Confirmado | Carrera entre `getSession()` y `onAuthStateChange` | `src/features/auth/AuthProvider.tsx` |
| MED-04 | Media | Confirmado | Sin manejo global de sesión expirada ni recuperación de contraseña | `AuthProvider`, `profile-api`, `tallas-api`, `LoginPage` |
| MED-05 | Media | Pendiente de validar | Revocación de sesión o deshabilitación de cuenta no inmediata | Supabase Auth, RLS, Edge Function |
| MED-06 | Media | Confirmado | Sin auditoría de operaciones administrativas | `supabase/functions/admin-users/operations.ts` |
| MED-07 | Media | Confirmado | `empresas` sin DDL base y migración condicional no validada | `20261212000200_secure_empresas_rls.sql`, `src/types/database.ts` |
| MED-08 | Media | Confirmado | Validación de `tallas` desalineada y unicidad sensible a mayúsculas | `talla-schema.ts`, migración de Tallas |
| MED-09 | Media | Confirmado | Sin pruebas de frontend ni typecheck de Edge Functions | `package.json`, `tsconfig*.json`, `supabase/functions/*` |
| MED-10 | Media | Confirmado | El manejo de errores pierde códigos de PostgREST | `tallas-api.ts`, `profile-api.ts` |
| MED-11 | Media | Confirmado | Sin configuración de despliegue ni rewrite SPA | Repositorio; `BrowserRouter` en `main.tsx` |
| MED-12 | Media | Confirmado | Sin CI/CD | Ausencia de `.github/` y workflows |
| BAJA-01 | Baja | Confirmado | `public.users.email` puede desincronizarse de `auth.users.email` | Migración de `public.users`; Edge Function |
| BAJA-02 | Baja | Confirmado | Enumeración parcial de cuentas en mensajes de login | `AuthProvider.tsx` |
| BAJA-03 | Baja | Confirmado | EXECUTE por defecto en funciones trigger | Funciones `enforce_last_admin` y `set_users_updated_at` |
| BAJA-04 | Baja | Confirmado | `authenticated` conserva CRUD de tabla en `tallas`; RLS es la única barrera | `20261212000100_secure_tallas_rls.sql` |
| BAJA-05 | Baja | Confirmado | `.gitignore` no cubre `.env.*` genéricos | `.gitignore` |
| BAJA-06 | Baja | Confirmado | `listUsers` sin paginación y `max_rows = 1000` | `operations.ts`, `supabase/config.toml` |
| BAJA-07 | Baja | Confirmado | `tallas` sin `updated_at`, autor ni borrado lógico | Migración de Tallas |
| BAJA-08 | Baja | Confirmado | Respuestas de `admin-users` sin `Cache-Control: no-store` | `supabase/functions/admin-users/http.ts` |
| BAJA-09 | Baja | Confirmado | `mapProfileError` depende del texto del mensaje para el último Admin | `supabase/functions/admin-users/operations.ts` |
| BAJA-10 | Baja | Confirmado | Recursos estáticos sin uso | `src/assets/*`, `public/icons.svg` |
| BAJA-11 | Baja | Confirmado | `index.html` con `lang="en"` y sin metadatos descriptivos | `index.html` |
| BAJA-12 | Baja | Confirmado | Hojas de estilo globales duplicadas | `src/index.css`, `src/styles/base.css` |
| BAJA-13 | Baja | Confirmado | Comentario de `--content-gutter` incoherente con su valor | `src/styles/content-gutters.css` |
| BAJA-14 | Baja | Confirmado | Mensaje genérico cuando faltan variables de entorno | `src/lib/supabase.ts` |
| BAJA-15 | Baja | Confirmado | Tipo de icono derivado de `typeof Ruler` | `src/components/navigation.ts` |
| BAJA-16 | Baja | Confirmado | `date-fns` y `libphonenumber-js` declaradas sin uso | `package.json` |
| BAJA-17 | Baja | Confirmado | Sin `engines` ni `.nvmrc` que fijen Node.js | `package.json`, raíz del repositorio |
| BAJA-18 | Baja | Confirmado | Sin `.env.example` ni validación documentada del entorno | Raíz del repositorio |
| BAJA-19 | Baja | Confirmado | Memory Bank y `.clinerules` no versionados | `.gitignore`, `memory-bank/`, `.clinerules/` |
| BAJA-20 | Baja | Confirmado | Sin Error Boundary global | `src/main.tsx`; árbol de React |
| BAJA-21 | Baja | Confirmado | Adaptador Zod–React Hook Form propio con soporte limitado | `src/lib/zod-resolver.ts` |
| BAJA-22 | Baja | Confirmado | `strict` de TypeScript no habilitado | `tsconfig.app.json`, `tsconfig.node.json` |
| BAJA-23 | Baja | Confirmado | Bundle único superior a 500 kB sin code splitting | `src/App.tsx`; build de Vite |
| BAJA-24 | Baja | Confirmado | Tipos de base de datos escritos a mano, no generados | `src/types/database.ts` |
| BAJA-25 | Baja | Confirmado | `queryClient.clear()` global ante cierre de sesión o cambio de usuario | `src/features/auth/AuthProvider.tsx` |
| BAJA-26 | Baja | Confirmado | Detección de errores de red por expresión regular sobre el mensaje | `tallas-api.ts`, `profile-api.ts` |
| INFO-01 | Informativa | Pendiente de validar | MFA y política de contraseñas no verificadas | Configuración remota de Auth |
| INFO-02 | Informativa | Pendiente de validar | Storage remoto no verificado | Supabase Storage |
| INFO-03 | Informativa | Confirmado | Sesión persistida en `localStorage` sin CSP | `src/lib/supabase.ts`; ausencia de CSP |
| INFO-04 | Informativa | Pendiente de validar | Configuración remota de Auth no re-verificada | Proyecto remoto de Supabase |
| INFO-05 | Informativa | Confirmado | `service_role` tiene `BYPASSRLS`; la clave solo debe vivir en servidor | Rol `service_role`, Edge Function |
| INFO-06 | Informativa | Pendiente de validar | Sin rate limiting ni WAF verificados | Supabase y hosting |
| INFO-07 | Informativa | Confirmado | `public.users` no usa `FORCE ROW LEVEL SECURITY` | Migración de `public.users` |
| INFO-08 | Informativa | Confirmado | `createUser` usa `email_confirm: true` como decisión de aprovisionamiento | `operations.ts` |
| INFO-09 | Informativa | Confirmado | 269 dependencias y devtools experimentales para una SPA pequeña | `package.json`, `package-lock.json` |
| INFO-10 | Informativa | Confirmado | Modelo de datos del negocio inexistente (pedidos, clientes, productos, pagos) | Migraciones, `src/types/database.ts` |
| CFG-01 | Configuración | Aplicado manualmente; no verificado | Privilegios SQL de `service_role` sobre `public.users` no versionados | SQL Editor remoto; migraciones |

> `CFG-01` no es una vulnerabilidad. Es un cambio de configuración aplicado manualmente y se documenta en la sección 10.


## 6. Hallazgos de severidad alta

### ALTA-01 · RLS de `tallas` depende de una migración correctiva no verificada en remoto

| Campo | Contenido |
|---|---|
| ID | ALTA-01 |
| Severidad | Alta |
| Estado | Pendiente de validar |
| Ubicación | `supabase/migrations/20261211000000_create_tallas.sql`; `supabase/migrations/20261212000100_secure_tallas_rls.sql`; proyecto remoto |
| Evidencia | La migración base crea cuatro políticas para `authenticated` con `using (true)` y `with check (true)`. La migración `20261212000100_secure_tallas_rls.sql` elimina todas las políticas previas y crea la matriz Admin/Manager/User. En local, `pg_policies` muestra solo las cuatro políticas por rol y pgTAP pasa 17/17. No se consultó el remoto. |
| Riesgo | Si el proyecto remoto solo tiene aplicada la migración base, cualquier cuenta autenticada puede leer, crear, editar y borrar tallas, incluidas cuentas creadas fuera del flujo administrativo. |
| Recomendación | Verificar el estado remoto con una consulta de solo lectura a `pg_policies`; aplicar la migración correctiva con autorización explícita. Para entornos nuevos, evaluar si la migración base debe nacer con la matriz por rol en lugar de políticas permisivas. |
| Verificación | `select tablename, policyname, cmd, qual, with_check from pg_policies where schemaname='public' and tablename='tallas';` debe mostrar únicamente las políticas `tallas_*_roles`. Repetir SELECT/INSERT/UPDATE/DELETE con Admin, Manager, User y `anon`. |

### ALTA-02 · Estado remoto de RBAC, `public.users` y `admin-users` no verificado

| Campo | Contenido |
|---|---|
| ID | ALTA-02 |
| Severidad | Alta |
| Estado | Pendiente de validar |
| Ubicación | `supabase/migrations/20261212000000_create_users_rbac.sql`; `supabase/functions/admin-users/*`; proyecto remoto |
| Evidencia | Las migraciones y la Edge Function están validadas en local (90/90 pgTAP y 41/41 comprobaciones). El cambio manual de `GRANT` sobre `public.users` presupone que la tabla existe en remoto, pero no se verificaron el DDL, las políticas, `current_app_role()`, los triggers ni la versión desplegada de la función. La memoria del proyecto indica que las migraciones no se aplicaron por CLI y que el redespliegue de la función quedó pendiente. |
| Riesgo | Si el remoto no tiene `public.users`, RLS o la Edge Function actualizada: (a) las cuentas podrían quedar bloqueadas por falta de perfil, o (b) si RLS no está aplicada, una cuenta autenticada podría operar sin la matriz de roles. La función antigua podría seguir devolviendo `403` a un Admin válido o ejecutar una lógica distinta de la revisada. |
| Recomendación | Verificar en modo lectura el historial de migraciones, la existencia y columnas de `public.users`, las políticas RLS, los privilegios y la versión desplegada de `admin-users`. Aplicar las migraciones pendientes y redesplegar la función con autorización explícita. Ejecutar el bootstrap del primer Admin y probar los tres roles. |
| Verificación | `supabase migration list --linked`; consultas a `information_schema.columns`, `pg_policies`, `pg_proc` y `pg_trigger`; invocación de `admin-users` con Admin, Manager y User; prueba de `list/create/update/delete`; comprobación de `current_app_role()`. |


## 7. Hallazgos de severidad media

### MED-01 · CORS comodín en la función administrativa

| Campo | Contenido |
|---|---|
| ID | MED-01 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `supabase/functions/admin-users/http.ts` |
| Evidencia | `corsHeaders` define `Access-Control-Allow-Origin: *` y permite `authorization`, `x-client-info`, `apikey` y `content-type`. No hay lista de orígenes permitidos ni `Vary: Origin`. |
| Riesgo | Cualquier sitio web puede invocar la función si obtiene un JWT válido. No es un bypass de autenticación, pero amplía la superficie y facilita el abuso de un token robado o filtrado. |
| Recomendación | Restringir `Access-Control-Allow-Origin` a los orígenes de la aplicación (por entorno), añadir `Vary: Origin` y mantener solo `POST`/`OPTIONS`. |
| Verificación | Un preflight desde un origen no permitido no debe devolver `Access-Control-Allow-Origin` con ese origen. Probar el origen legítimo y uno ajeno. |

### MED-02 · Sin CSP ni cabeceras de seguridad en el repositorio

| Campo | Contenido |
|---|---|
| ID | MED-02 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `index.html`; ausencia de configuración de hosting |
| Evidencia | No hay `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy` ni `frame-ancestors` en el repositorio. No existen `vercel.json`, `netlify.toml`, `_headers` ni equivalente. |
| Riesgo | Si el hosting no las añade, la aplicación se sirve sin restricciones de origen. La sesión se guarda en `localStorage`; un XSS podría exfiltrar el token. |
| Recomendación | Definir una CSP estricta (sin `unsafe-inline` salvo necesidad comprobada), `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` y `frame-ancestors 'none'` en el hosting. Documentar la configuración por entorno. |
| Verificación | `curl -I` al entorno desplegado debe mostrar las cabeceras; una prueba de script inline debe ser bloqueada por la CSP. |

### MED-03 · Carrera entre `getSession()` y `onAuthStateChange`

| Campo | Contenido |
|---|---|
| ID | MED-03 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `src/features/auth/AuthProvider.tsx` |
| Evidencia | El efecto se suscribe a `onAuthStateChange` y, en paralelo, llama a `supabase.auth.getSession()`. Ambos caminos escriben `session` y `status`; el callback sin sesión ejecuta `queryClient.clear()`. |
| Riesgo | Parpadeo del login, redirecciones transitorias y limpieza innecesaria de caché durante el arranque o la renovación del token. Una respuesta tardía podría sobrescribir un estado más reciente. |
| Recomendación | Inicializar desde `onAuthStateChange` (`INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`) o esperar la primera emisión antes de consultar. Limpiar la caché solo en un cierre de sesión explícito. |
| Verificación | Recarga en frío y refresco de token sin parpadeo del login; prueba automatizada del provider con eventos simulados. |

### MED-04 · Sin manejo global de sesión expirada ni recuperación de contraseña

| Campo | Contenido |
|---|---|
| ID | MED-04 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `AuthProvider.tsx`; `profile-api.ts`; `tallas-api.ts`; `LoginPage.tsx` |
| Evidencia | La expiración se traduce a mensajes locales (`PGRST301`) pero no hay redirección automática ni `signOut` centralizado. `LoginPage` no ofrece recuperación de contraseña y `auth-context` solo expone `signIn` y `signOut`. |
| Riesgo | Una sesión invalidada deja la interfaz en estado autenticado hasta que una operación falla. Los usuarios dependen de un administrador para recuperar el acceso. |
| Recomendación | Centralizar el tratamiento de `401`/`PGRST301` en la capa de datos para emitir `signOut` y redirigir al login. Añadir `resetPasswordForEmail` y la pantalla de definición de contraseña. Escuchar `TOKEN_REFRESHED` y `SIGNED_OUT`. |
| Verificación | Revocar una sesión desde el panel y comprobar la redirección automática; probar recuperación con correo válido e inválido. |


### MED-05 · Revocación de sesión o deshabilitación de cuenta no inmediata

| Campo | Contenido |
|---|---|
| ID | MED-05 |
| Severidad | Media |
| Estado | Pendiente de validar |
| Ubicación | Supabase Auth; `public.current_app_role()`; `admin-users` |
| Evidencia | El rol se consulta en cada operación de RLS, por lo que un cambio de rol se aplica sin esperar a un JWT nuevo. Sin embargo, no hay código de revocación de sesiones y un JWT ya emitido puede seguir siendo aceptado por PostgREST hasta su expiración si la cuenta se deshabilita o se banea. |
| Riesgo | Un empleado deshabilitado podría conservar acceso a operaciones sujetas a RLS (por ejemplo, Tallas) hasta que expire el token. La Edge Function sí valida con `getUser()` y rechazaría la cuenta baneada, pero el acceso directo a PostgREST no consulta el estado de la cuenta. |
| Recomendación | Probar el comportamiento real. Documentar la expiración de JWT y el procedimiento de baja. Si se requiere corte inmediato, usar las APIs administrativas de Auth para revocar sesiones, acortar la vida del token o rotar la clave de firma. |
| Verificación | Banear o deshabilitar una cuenta con sesión activa y reutilizar su JWT contra `/rest/v1/tallas` y `admin-users`; medir el tiempo de acceso residual. Repetir con el perfil eliminado. |

### MED-06 · Sin auditoría de operaciones administrativas

| Campo | Contenido |
|---|---|
| ID | MED-06 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `supabase/functions/admin-users/operations.ts`; base de datos |
| Evidencia | No existe tabla de auditoría ni registro de actor, acción, objetivo y resultado. Solo hay `console.error` para fallos controlados. |
| Riesgo | No se puede investigar quién creó, editó, degradó, eliminó o restableció la contraseña de una cuenta. Un Admin podría restablecer la contraseña de otro Admin sin rastro en la aplicación. |
| Recomendación | Crear una tabla de auditoría inmutable con actor, acción, objetivo, fecha, resultado y metadatos mínimos; restringir su lectura a Admin y evitar secretos. Registrar también los rechazos relevantes. |
| Verificación | Ejecutar `create`, `update`, `delete` y un restablecimiento de contraseña; cada operación debe generar una fila con el actor correcto y sin contraseñas ni tokens. |

### MED-07 · `empresas` sin DDL base y migración condicional no validada

| Campo | Contenido |
|---|---|
| ID | MED-07 |
| Severidad | Media |
| Estado | Confirmado (drift); estructura remota pendiente |
| Ubicación | `supabase/migrations/20261212000200_secure_empresas_rls.sql`; `src/types/database.ts` |
| Evidencia | En local `public.empresas` no existe y la migración fue un no-op. No hay DDL base versionado. `src/types/database.ts` declara una estructura asumida (`id`, `nombre`, `created_at`) que no se puede contrastar con el remoto. La migración elimina todas las políticas previas de `empresas` si la tabla existe. |
| Riesgo | Un entorno nuevo no reproduce la tabla. En remoto, las políticas reales y el DDL son desconocidos; aplicar la migración podría eliminar políticas de otras aplicaciones o dejar la tabla sin la protección esperada. |
| Recomendación | Exportar el DDL real de `empresas`, añadirlo como migración base y revisar las políticas existentes antes de aplicar la migración condicional. Generar tipos desde el esquema real. |
| Verificación | `supabase db reset` en local debe reproducir la tabla y sus políticas; comparar `pg_policies` y `information_schema.columns` con el remoto. |

### MED-08 · Validación de `tallas` desalineada y unicidad sensible a mayúsculas

| Campo | Contenido |
|---|---|
| ID | MED-08 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `src/features/tallas/talla-schema.ts`; `supabase/migrations/20261211000000_create_tallas.sql` |
| Evidencia | La interfaz limita el nombre a 40 caracteres y aplica `trim`. La base de datos solo exige `length(btrim(nombre)) > 0` y una restricción `unique (nombre)` sensible a mayúsculas. No hay normalización en servidor ni índice único sobre `lower(btrim(nombre))`. |
| Riesgo | Por API se pueden insertar nombres de más de 40 caracteres, con espacios externos o duplicados lógicos (`S` y `s`, `M` y `M `). El catálogo puede quedar inconsistente. |
| Recomendación | Añadir `check (nombre = btrim(nombre) and char_length(nombre) between 1 and 40)` y un índice único sobre `lower(btrim(nombre))`. Mantener Zod como espejo. |
| Verificación | Inserciones por API con 41 caracteres, con espacios externos y con `s`/`S` deben fallar con `23514`/`23505`. |


### MED-09 · Sin pruebas de frontend ni typecheck de Edge Functions

| Campo | Contenido |
|---|---|
| ID | MED-09 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `package.json`; `tsconfig*.json`; `supabase/functions/*` |
| Evidencia | No hay Vitest, Jest, Testing Library ni Playwright. `tsconfig.app.json` incluye solo `src` y `tsconfig.node.json` solo `vite.config.ts`; las Edge Functions no se comprueban con `tsc -b`. ESLint sí recorre `**/*.{ts,tsx}`, pero no hace typecheck. |
| Riesgo | Una regresión en autenticación, caché, formularios o autorización puede pasar inadvertida. Un error de tipos en la Edge Function solo se descubre al ejecutarla. |
| Recomendación | Adoptar Vitest + React Testing Library para unidad/componentes y Playwright para flujos críticos. Añadir `deno check` o un `tsconfig` específico para las Edge Functions y ejecutarlo en CI. |
| Verificación | `npm test` y `npm run test:e2e` deben ejecutarse en local y CI; un error de tipos en `admin-users` debe romper el pipeline. |

### MED-10 · El manejo de errores pierde códigos de PostgREST

| Campo | Contenido |
|---|---|
| ID | MED-10 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | `src/features/tallas/tallas-api.ts`; `src/features/auth/profile-api.ts` |
| Evidencia | Las funciones `describeTallasError` y `describeProfileError` convierten códigos y mensajes en textos en español y lanzan `new Error(mensaje)`. La información estructurada (`code`, `hint`, `details`, estado HTTP) se pierde. |
| Riesgo | No se puede detectar programáticamente un error de permisos, sesión expirada o red para aplicar un tratamiento global. Los mensajes se duplican por módulo. |
| Recomendación | Definir un error de dominio con `code`, `kind` y `message`, conservar el código original y traducir en la capa de presentación o en un mapa compartido. Centralizar `401`/`PGRST301`. |
| Verificación | Prueba unitaria que compruebe que el error conserva el código y que el componente decide el mensaje. |

### MED-11 · Sin configuración de despliegue ni rewrite SPA

| Campo | Contenido |
|---|---|
| ID | MED-11 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | Repositorio; `src/main.tsx` |
| Evidencia | No hay `vercel.json`, `netlify.toml`, `_redirects`, `Dockerfile` ni workflow de despliegue. La aplicación usa `BrowserRouter` sin `basename` y no hay regla de rewrite a `index.html`. |
| Riesgo | Los enlaces profundos y las recargas pueden devolver 404 según el hosting. No hay separación verificable de entornos ni cabeceras de seguridad. |
| Recomendación | Incorporar la configuración del hosting elegido con rewrite a `/index.html`, variables por entorno y cabeceras (MED-02). Documentar el procedimiento. |
| Verificación | Acceder directamente a `/tallas`, `/login` y una ruta inexistente debe servir la SPA; `curl -I` debe mostrar las cabeceras. |

### MED-12 · Sin CI/CD

| Campo | Contenido |
|---|---|
| ID | MED-12 |
| Severidad | Media |
| Estado | Confirmado |
| Ubicación | Repositorio |
| Evidencia | No existe `.github/` ni workflows de GitLab/CircleCI. Lint, typecheck, build y pruebas se ejecutan manualmente. |
| Riesgo | Se puede integrar código que no compila, no pasa lint o rompe una prueba. Las comprobaciones de seguridad no son continuas. |
| Recomendación | Añadir un workflow que ejecute `npm ci`, `npm run lint`, `npx tsc -b`, `npm run build`, `npm audit`, pgTAP y la integración local en un entorno controlado. Bloquear el merge si falla. |
| Verificación | Un pull request con un error de tipos o una vulnerabilidad conocida debe fallar el workflow. |


## 8. Hallazgos de severidad baja

Todas las filas de esta sección tienen estado **Confirmado** salvo que se indique lo contrario.

| ID | Severidad / Estado | Ubicación | Evidencia | Riesgo | Recomendación | Verificación |
|---|---|---|---|---|---|---|
| BAJA-01 | Baja / Confirmado | Migración de `public.users`; Edge Function | No hay trigger que sincronice `auth.users.email` con `public.users.email`. La Edge Function actualiza ambos, pero un cambio desde el panel de Supabase o un flujo de Auth dejaría el perfil desactualizado. | El correo del listado puede no coincidir con el de acceso; aparecen cuentas lógicas duplicadas o confusas. | Sincronizar con trigger o documentar que el correo solo se cambia desde la Edge Function. Añadir consulta de reconciliación. | Cambiar el correo desde el panel de Auth y comparar `auth.users.email` con `public.users.email`. |
| BAJA-02 | Baja / Confirmado | `AuthProvider.tsx` | `describeAuthError` devuelve mensajes específicos para `email_not_confirmed` y `user_banned`, y uno genérico para credenciales inválidas. | Un atacante que ya conozca una contraseña puede distinguir estados de la cuenta. El riesgo es bajo porque requiere credenciales válidas. | Usar un mensaje genérico en el login y reservar el detalle para soporte o administración. | Probar cuentas confirmadas, no confirmadas, baneadas y credenciales inválidas. |
| BAJA-03 | Baja / Confirmado | Funciones `enforce_last_admin()` y `set_users_updated_at()` | En local, `proacl` incluye EXECUTE para `PUBLIC`, `anon` y `authenticated`. `enforce_last_admin` es `SECURITY DEFINER`. | Exposición innecesaria de funciones trigger; una llamada directa produce error, pero no debería estar disponible para roles de cliente. | `revoke execute on function ... from public, anon, authenticated;` y conservar solo los roles necesarios. | `select proname, proacl from pg_proc ...` y `has_function_privilege('anon', ...)`. |
| BAJA-04 | Baja / Confirmado | `20261212000100_secure_tallas_rls.sql` | `authenticated` conserva `SELECT, INSERT, UPDATE, DELETE` de tabla en `tallas`; la distinción real la aplica RLS. En `empresas` ocurre lo mismo si la tabla existe. | Si una política se vuelve permisiva por error, todos los usuarios autenticados recuperan CRUD. La barrera es única, no defensa en profundidad. | Mantener RLS estricta y pruebas pgTAP que detecten políticas `true`. Evaluar escrituras mediante RPC o privilegios mínimos por operación. | Consultar `pg_policies` y ejecutar pruebas de regresión tras cada migración. |
| BAJA-05 | Baja / Confirmado | `.gitignore` | Ignora `.env` y `*.local`, pero no `.env.production`, `.env.staging` ni variantes equivalentes. | Un archivo de entorno con secretos podría añadirse por error al repositorio. | Ignorar `.env*` con excepciones explícitas para `.env.example`. | `git check-ignore -v .env.production` debe devolver una regla. |
| BAJA-06 | Baja / Confirmado | `operations.ts`; `supabase/config.toml` | `listUsers` no pagina y PostgREST tiene `max_rows = 1000`. | Con más de 1000 perfiles, el listado se trunca sin aviso; la búsqueda es solo local. | Añadir paginación o búsqueda server-side y límites explícitos. | Crear más de 1000 perfiles de prueba y comprobar que el listado es completo o paginado. |
| BAJA-07 | Baja / Confirmado | Migración de Tallas | Solo existen `id`, `nombre` y `created_at`. No hay `updated_at`, `created_by`, `updated_by` ni `deleted_at`. | No se puede auditar quién creó o modificó una talla ni recuperar un borrado accidental. | Añadir `updated_at` con trigger y, si el catálogo se referencia en pedidos, evaluar borrado lógico y autor. | Crear, editar y borrar con dos usuarios; el historial debe reflejar autor y fecha. |
| BAJA-08 | Baja / Confirmado | `supabase/functions/admin-users/http.ts` | `jsonResponse` no añade `Cache-Control: no-store`. | Un intermediario o el navegador podría cachear respuestas con correos y perfiles. El riesgo es bajo porque las respuestas son autenticadas y normalmente no cacheables, pero conviene declararlo. | Añadir `Cache-Control: no-store` a las respuestas con datos de usuarios. | `curl -I` a la función debe mostrar `Cache-Control: no-store`. |
| BAJA-09 | Baja / Confirmado | `operations.ts` | `mapProfileError` detecta el último Admin con `error.message?.includes('último administrador')`. | Un cambio de idioma o de mensaje de la restricción hace que el error se clasifique como `invalid_profile` en lugar de `last_admin`. | Usar el nombre de la restricción (`users_enforce_last_admin`/`23514`) o un código propio en lugar del texto. | Forzar la degradación del último Admin y comprobar el código devuelto. |
| BAJA-10 | Baja / Confirmado | `src/assets/*`; `public/icons.svg` | `hero.png`, `react.svg`, `vite.svg` e `icons.svg` no se referencian en el código; se copian a `dist/`. | Ruido en el repositorio y peso innecesario en el artefacto. | Eliminar los recursos no usados en una tarea específica, verificando antes que no se referencian dinámicamente. | `npm run build` correcto y comparación de `dist/`. |


| ID | Severidad / Estado | Ubicación | Evidencia | Riesgo | Recomendación | Verificación |
|---|---|---|---|---|---|---|
| BAJA-11 | Baja / Confirmado | `index.html` | `<html lang="en">`; no hay `meta description`, `theme-color` ni `referrer`. La interfaz está en español. | Lectores de pantalla y traducción automática usan reglas del inglés; faltan metadatos. | Cambiar a `lang="es"` y añadir metadatos coherentes con la política de cabeceras. | Validación HTML y revisión con lector de pantalla. |
| BAJA-12 | Baja / Confirmado | `src/index.css`; `src/styles/base.css` | Ambos definen `box-sizing`, reset de márgenes, `body` con tipografía, fondo y color. `main.tsx` importa `index.css` y después `base.css`, que sobrescribe valores. | Cambios en `index.css` pueden no tener efecto; el orden de carga es implícito. | Consolidar el reset en un único archivo y eliminar duplicados. | Inspeccionar el CSS generado: una sola definición de `body` y `box-sizing`. |
| BAJA-13 | Baja / Confirmado | `src/styles/content-gutters.css` | El comentario documenta «≥2000px → 48px», pero el `clamp` tiene un máximo de 70px. | Un desarrollador puede calcular maquetas con una medida incorrecta. | Corregir el comentario o alinear el `clamp` con la intención. | Revisión en 320, 768, 1280, 1920 y 2560 px. |
| BAJA-14 | Baja / Confirmado | `src/lib/supabase.ts` | Si faltan `VITE_SUPABASE_URL` o `VITE_SUPABASE_PUBLISHABLE_KEY`, lanza `Error('Error al conectarse a la base de datos')` sin indicar qué variable falta. | El diagnóstico se confunde con un problema de red; la aplicación queda en blanco. | Validar las variables al arrancar y nombrar las ausentes sin exponer valores; mostrar una pantalla de configuración. | Arrancar sin `.env`, con una sola variable y con ambas; mensajes distintos y accionables. |
| BAJA-15 | Baja / Confirmado | `src/components/navigation.ts` | `type NavIcon = typeof Ruler`; el tipo se deduce de un icono concreto. | Si el icono de referencia cambia, el tipo deja de representar el contrato. | Importar `LucideIcon` o definir `ComponentType<LucideProps>`. | `tsc -b` correcto y asignación de varios iconos al campo `icon`. |


| ID | Severidad / Estado | Ubicación | Evidencia | Riesgo | Recomendación | Verificación |
|---|---|---|---|---|---|---|
| BAJA-16 | Baja / Confirmado | `package.json` | `date-fns@4.4.0` y `libphonenumber-js@1.13.18` están declaradas y no se importan en `src/`. | Superficie y tiempo de instalación innecesarios; confusión sobre las librerías usadas. | Retirarlas hasta que exista el módulo que las use o documentar su propósito. | `git grep 'date-fns\|libphonenumber-js' src/` sin resultados tras la retirada. |
| BAJA-17 | Baja / Confirmado | `package.json`; raíz | No hay `engines` ni `.nvmrc`/`.node-version`. | Un entorno con Node antiguo falla sin un mensaje claro; los resultados pueden diferir. | Añadir `"engines": { "node": ">=22.12.0" }` y `.nvmrc`. | `npm install` en una versión inferior debe avisar; el README debe indicar la versión. |
| BAJA-18 | Baja / Confirmado | Raíz del repositorio | No existe `.env.example`; las variables solo se declaran en `src/vite-env.d.ts` y en la Edge Function. | Cada entorno requiere adivinar la configuración; aumenta el riesgo de compartir valores por canales inseguros. | Añadir `.env.example` con nombres y descripciones, sin valores. | Clonar el repositorio y completar el entorno solo con el README y `.env.example`. |
| BAJA-19 | Baja / Confirmado | `.gitignore`; `memory-bank/`; `.clinerules/` | `.gitignore` ignora `memory-bank` y `.clinerules`; no están versionados. | La memoria y las reglas se pierden si cambia el equipo o el disco; otros desarrolladores no las reciben. | Decidir explícitamente si se versionan en un repositorio interno o se mantienen locales, y documentarlo. El README debe ser autosuficiente. | Un clon nuevo debe poder desarrollarse sin `.clinerules` ni `memory-bank`. |

| ID | Severidad / Estado | Ubicación | Evidencia | Riesgo | Recomendación | Verificación |
|---|---|---|---|---|---|---|
| BAJA-20 | Baja / Confirmado | `src/main.tsx`; árbol de React | No existe `ErrorBoundary`, `componentDidCatch` ni `Suspense`. `supabase.ts` lanza un error durante la importación si faltan variables. | Un error de render o de configuración deja la aplicación en blanco sin mensaje ni recuperación. | Añadir un Error Boundary de nivel superior y una pantalla de configuración para el fallo de Supabase. | Forzar una excepción en un componente y comprobar que se muestra la pantalla de error. |
| BAJA-21 | Baja / Confirmado | `src/lib/zod-resolver.ts` | El adaptador usa solo el primer segmento de `issue.path`, descarta errores cuyo primer segmento no sea `string` y devuelve `values: {}` cuando falla. | Los formularios futuros con estructuras anidadas o arrays mostrarán errores en el campo equivocado o ninguno. | Evaluar `@hookform/resolvers/zod` (con autorización) o ampliar el adaptador con rutas anidadas, errores raíz y valores originales. | Pruebas con esquemas planos, anidados, arrays y `refine` de objeto. |
| BAJA-22 | Baja / Confirmado | `tsconfig.app.json`; `tsconfig.node.json` | No se habilita `strict` ni `noUncheckedIndexedAccess`; solo hay `noUnusedLocals`, `noUnusedParameters` y comprobaciones de flujo. | Errores de `null`/`undefined` y contratos débiles pueden pasar el typecheck. | Habilitar `strict` y evaluar `noUncheckedIndexedAccess`; corregir los hallazgos que aparezcan. | `npx tsc -b` debe seguir en verde con la configuración estricta. |
| BAJA-23 | Baja / Confirmado | `src/App.tsx`; build de Vite | El build genera un único JS de 710,82 kB (gzip 206,61 kB) y Vite advierte que supera 500 kB. No hay `React.lazy` ni `import()` dinámico. | El tiempo de carga inicial crecerá con cada módulo y afecta a conexiones lentas. | Convertir páginas en `lazy()` con `Suspense` y separar vendors mediante `manualChunks`. | Comparar el tamaño del chunk inicial antes y después; debe quedar por debajo de 500 kB. |
| BAJA-24 | Baja / Confirmado | `src/types/database.ts` | El tipo `Database` se escribe a mano; no hay script `supabase gen types` ni regeneración tras migraciones. | Una columna nueva o renombrada no rompe la compilación; el tipado puede dar una falsa seguridad. | Generar los tipos desde el proyecto enlazado, añadir el comando a los scripts y regenerar tras cada migración. | Comparar el archivo generado con el esquema real y ejecutar `tsc -b`. |
| BAJA-25 | Baja / Confirmado | `src/features/auth/AuthProvider.tsx` | Se llama a `queryClient.clear()` cuando no hay sesión y al cambiar de usuario. | Se descarta caché que podría reutilizarse; no es un problema de seguridad, pero provoca refetch innecesario. | Limpiar solo las claves privadas del usuario anterior; conservar la limpieza total en el cierre de sesión explícito. | Probar cambio de usuario y cierre de sesión; no deben quedar datos del usuario anterior. |
| BAJA-26 | Baja / Confirmado | `src/features/tallas/tallas-api.ts`; `src/features/auth/profile-api.ts` | Los errores de red se detectan con `/failed to fetch|networkerror|fetch failed/i` sobre el mensaje. | La detección es frágil ante cambios de motor, idioma o mensaje; un error de red puede clasificarse como genérico. | Usar el tipo/estado del error de `fetch` o un error de dominio con `kind`. | Pruebas unitarias con errores de red simulados y mensajes distintos. |

## 9. Hallazgos informativos y decisiones de diseño

| ID | Severidad / Estado | Ubicación | Evidencia | Riesgo | Recomendación | Verificación |
|---|---|---|---|---|---|---|
| INFO-01 | Informativa / Pendiente de validar | Configuración remota de Auth | No hay MFA en la aplicación; la política de contraseñas depende del proyecto Supabase y no se verificó. | Si las credenciales se filtran, el acceso es inmediato. | Activar MFA por TOTP para roles administrativos y documentar la política de contraseñas. | Un usuario con MFA debe necesitar el segundo factor; las contraseñas débiles deben rechazarse. |
| INFO-02 | Informativa / Pendiente de validar | Supabase Storage | `storage.enabled = false` en local; el código no usa Storage; los buckets remotos no se verificaron. | Si en el futuro se habilitan buckets privados sin políticas, podrían exponerse archivos. | Revisar buckets y políticas antes de usar Storage; denegar por defecto. | Listar buckets y políticas con un rol administrativo. |
| INFO-03 | Informativa / Confirmado | `src/lib/supabase.ts`; ausencia de CSP | El cliente usa el almacenamiento por defecto de `supabase-js` (localStorage) y no hay CSP en el repositorio. | Un XSS podría exfiltrar la sesión. No se encontró un XSS explotable en el código actual. | Añadir CSP estricta, evitar HTML inseguro y revisar dependencias. | Prueba de CSP y auditoría de XSS en formularios y renderizado. |
| INFO-04 | Informativa / Pendiente de validar | Proyecto remoto de Supabase | La memoria indica `disable_signup: true` y `mailer_autoconfirm: false` verificados el 2026-12-12, pero esta revisión no volvió a consultar `/auth/v1/settings`. | Si el registro estuviera abierto, un tercero podría crear cuentas; sin perfil no tendrían RBAC, pero consumirían licencias y podrían intentar login. | Mantener el registro cerrado y verificar la configuración remota. | `GET /auth/v1/settings` y panel de Supabase. |
| INFO-05 | Informativa / Confirmado | Rol `service_role`; Edge Function | `service_role` tiene `BYPASSRLS` en local; la clave secreta solo se usa en el servidor. | Si la clave se filtrara, el impacto sería total. No se encontraron filtraciones en el repositorio ni en el historial. | Mantener la clave solo en el entorno del servidor, rotarla si se sospecha exposición y restringir el acceso al panel. | Búsqueda de secretos en el repositorio y en el bundle; revisión de variables del proyecto. |
| INFO-06 | Informativa / Pendiente de validar | Supabase y hosting | No hay rate limiting propio ni WAF verificados. | Ataques de fuerza bruta, enumeración o abuso de la Edge Function podrían no estar limitados. | Revisar los límites de Supabase Auth/PostgREST y añadir rate limiting en el hosting o en la función si es necesario. | Pruebas de carga controladas y revisión de la configuración. |
| INFO-07 | Informativa / Confirmado | `public.users` | RLS está habilitado, pero no `FORCE ROW LEVEL SECURITY`. El propietario de la tabla no queda sujeto a RLS. | Es una decisión necesaria para `current_app_role()`; un cambio accidental a `FORCE` rompería la función. | Mantener la advertencia documentada y no activar `FORCE` sin rediseñar la función. | Pruebas pgTAP tras cualquier cambio de RLS. |
| INFO-08 | Informativa / Confirmado | `operations.ts` | `createUser` usa `email_confirm: true`; el administrador define la contraseña inicial. | Un Admin comprometido podría crear cuentas confirmadas con correos ajenos. Es una capacidad administrativa deliberada. | Mantener la auditoría de altas y valorar un flujo de invitación con cambio de contraseña obligatorio. | Revisar las altas y exigir cambio de contraseña en el primer acceso si se implementa. |
| INFO-09 | Informativa / Confirmado | `package.json`; `package-lock.json` | Hay 269 dependencias (28 directas) y `@vitejs/devtools` 0.8.3 para una SPA pequeña. | Mayor superficie de cadena de suministro y tiempo de instalación; las devtools son experimentales. | Revisar qué dependencias aportan valor, retirar las no usadas y mantener el lockfile actualizado con revisión. | `npm ls --depth=0`, `npm audit` y revisión de imports en `src/` y `supabase/functions/`. |
| INFO-10 | Informativa / Confirmado | Migraciones; `src/types/database.ts` | El repositorio versiona `users` y `tallas`; `empresas` no tiene DDL base. No hay pedidos, clientes, productos, precios, pagos, cuentas ni comprobantes. | Bloquea la funcionalidad central y cualquier análisis financiero; los módulos actuales son placeholders. | Diseñar el modelo completo con claves, restricciones e índices antes de implementar los módulos; versionarlo y generar tipos. | `supabase db reset` debe reproducir el esquema; generar un ERD y pruebas de integridad. |


## 10. Cambio de configuración aplicado manualmente

### CFG-01 · Privilegios SQL de `service_role` sobre `public.users`

| Campo | Contenido |
|---|---|
| ID | CFG-01 |
| Clasificación | Cambio de configuración; **no es una vulnerabilidad** |
| Estado | Aplicado manualmente en el proyecto remoto según el operador; no verificado desde este entorno; no reproducible en migraciones |
| Ubicación | SQL Editor de Supabase; `public.users`; Edge Function `admin-users` |
| Evidencia | El 2026-12-12 se ejecutaron `GRANT SELECT ON TABLE public.users TO service_role;` y `GRANT INSERT, UPDATE ON TABLE public.users TO service_role;`. No se concedió `DELETE`. Las migraciones del repositorio no incluyen estos `GRANT`. En local, `service_role` conserva los privilegios por defecto de Supabase, incluido `DELETE`. |
| Justificación | La Edge Function necesita `SELECT` para leer el rol y listar perfiles, `INSERT` para crear el perfil y `UPDATE` para modificarlo. La eliminación se realiza con `auth.admin.deleteUser()` y la FK `ON DELETE CASCADE`; el código no ejecuta `DELETE` directo sobre `public.users`. |
| Riesgo operativo | El entorno local y el remoto no tienen el mismo conjunto de privilegios. Un `db reset` local no reproduce el remoto. Si en el futuro se añade un `DELETE` directo, fallará en remoto por falta de privilegio. Si se vuelve a crear el proyecto sin este paso manual, la Edge Function podría fallar con `42501`. |
| Recomendación | Registrar los privilegios exactos en una migración idempotente o en un procedimiento de bootstrap documentado y autorizado. Alinear local y remoto. Mantener la ausencia de `DELETE` mientras el código no lo necesite. No conceder `ALL PRIVILEGES`. |
| Verificación | Ejecutar en cada entorno: `select has_table_privilege('service_role','public.users','SELECT'), has_table_privilege('service_role','public.users','INSERT'), has_table_privilege('service_role','public.users','UPDATE'), has_table_privilege('service_role','public.users','DELETE');` y contrastar con `information_schema.role_table_grants`. |

### Privilegios SQL frente a RLS

- Los `GRANT` determinan si un rol puede ejecutar una operación sobre una tabla.
- RLS filtra las filas para los roles sujetos a políticas (`anon`, `authenticated`).
- `service_role` tiene `BYPASSRLS`; sus `GRANT` son el control efectivo.
- `authenticated` necesita privilegios de tabla para que PostgREST llegue a la tabla, pero RLS decide qué filas puede leer o modificar.
- Conceder permisos a `service_role` no expone datos al frontend: la clave secreta solo existe en el servidor.
- RLS no sustituye a los `GRANT` y los `GRANT` no sustituyen a RLS.

### Coherencia con el código

| Operación de `admin-users` | Privilegio requerido | Estado |
|---|---|---|
| Leer el rol del solicitante | `SELECT` | Aplicado manualmente; no verificado en remoto |
| Listar perfiles | `SELECT` | Aplicado manualmente; no verificado en remoto |
| Crear perfil | `INSERT` | Aplicado manualmente; no verificado en remoto |
| Actualizar perfil | `UPDATE` | Aplicado manualmente; no verificado en remoto |
| Eliminar cuenta | `auth.admin.deleteUser()` + cascada de FK | No requiere `DELETE` directo |

La comprobación se hizo sobre el código y el esquema local. **No se verificó el estado remoto**; por tanto, no se afirma que los permisos estén efectivamente aplicados en el proyecto remoto.

## 11. Controles verificados

Estos controles se comprobaron en código y/o en el entorno local. No constituyen una certificación de seguridad.

| Control | Evidencia | Resultado |
|---|---|---|
| Identidad en la Edge Function | `auth.getUser(accessToken)` y rol leído por el UUID validado | Correcto en local |
| Rol fuera de `user_metadata` | `public.users.role`; sin uso de metadatos para autorización | Correcto |
| Escrituras de perfiles | Sin políticas de INSERT/UPDATE/DELETE para `authenticated`; solo `service_role` | Correcto en local |
| RLS de Tallas | Cuatro políticas por rol; pgTAP 17/17 | Correcto en local |
| `current_app_role()` | `SECURITY DEFINER`, sin parámetros, `search_path = ''`, EXECUTE restringido | Correcto |
| Último Admin | Trigger `enforce_last_admin` y comprobación en la Edge Function | Correcto en local |
| Autodegradación y autoeliminación | `self_role_change` y `self_delete` en la Edge Function | Correcto en local |
| Claves nuevas | `sb_secret_*` solo en `apikey`; no en Bearer | Correcto en local |
| Validación de entrada | Zod `.strict()`; acciones permitidas; UUID; longitudes | Correcto |
| Errores controlados | Sin claves, tokens ni detalles internos en las respuestas | Correcto |
| Secretos | Sin claves reales en archivos versionados ni en el historial revisado | Correcto |
| Dependencias | `npm audit`: 0 vulnerabilidades | Correcto |
| XSS básico | Sin `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `window.open` ni enlaces externos | Correcto |
| Caché por usuario | Claves con `userId`; limpieza al cerrar sesión o cambiar de usuario | Correcto |
| Verificación de filas afectadas | `tallas-api.ts` usa `.select('id')` en update/delete | Correcto en Tallas; replicar en módulos futuros |
| Rutas explícitas | `App.tsx` declara las rutas; no se derivan de `NAV_ITEMS` | Correcto |


## 12. Riesgos potenciales pendientes de comprobación

Estos puntos **no se registran como vulnerabilidades confirmadas** porque no pudieron reproducirse o verificarse. Se incluyen para que la siguiente etapa no los ignore.

| Riesgo | Motivo por el que no se confirmó | Cómo comprobarlo |
|---|---|---|
| RLS remota distinta de la local | Sin acceso de lectura al proyecto remoto | `pg_policies`, `pg_class.relrowsecurity` y pruebas con cada rol |
| RBAC o `public.users` incompletos en remoto | Sin acceso remoto; la memoria indica migraciones no aplicadas por CLI | `supabase migration list --linked`, columnas, funciones y triggers |
| Versión desplegada de `admin-users` distinta | No se consultó el panel ni el endpoint remoto | Desplegar y probar con Admin/Manager/User; revisar logs |
| Acceso residual con JWT tras banear/deshabilitar | No se probó el ciclo de baneo | Banear una cuenta y reutilizar su token contra PostgREST |
| Configuración remota de Auth | Solo se conoce lo registrado en la memoria | `/auth/v1/settings` y panel de Supabase |
| Buckets y políticas de Storage | Storage deshabilitado en local; remoto no verificado | Listar buckets y políticas con rol administrativo |
| Cabeceras y CSP efectivas | No hay configuración de hosting en el repositorio | `curl -I` al entorno publicado |
| Rate limiting y WAF | Configuración de plataforma no verificada | Pruebas controladas y panel de Supabase/hosting |
| `empresas` remota | Sin DDL base ni acceso al esquema remoto | Exportar DDL, comparar tipos y políticas |
| Fallos parciales en compensaciones | No se inyectaron fallos | Simular fallo de perfil tras crear cuenta y fallo de perfil tras cambiar correo |
| XSS en futuros formularios | No hay entradas ricas ni HTML dinámico actual | Pruebas de CSP y revisión de nuevos campos |
| Inyección SQL | El cliente usa consultas parametrizadas de PostgREST | Pruebas de filtros y revisión de SQL dinámico |
| Cadena de suministro | `npm audit` no cubre todo el riesgo de dependencias | SBOM, revisión de lockfile y actualizaciones controladas |
| Backups y recuperación | No documentados | Revisar la política de backups de Supabase |
| Retención y privacidad | No definidas | Revisar requisitos legales y de negocio |

## 13. Mejoras recomendadas y orden de prioridad

1. **Verificar el estado remoto en modo lectura.** Historial de migraciones, `public.users`, `pg_policies`, privilegios, funciones, triggers, configuración de Auth y versión de `admin-users`.
2. **Aplicar lo pendiente con autorización explícita.** Migraciones, RLS, bootstrap del primer Admin y despliegue de la Edge Function. No asumir que el remoto coincide con el repositorio.
3. **Cerrar la superficie de la Edge Function.** Restringir CORS a orígenes conocidos y añadir `Cache-Control: no-store`.
4. **Definir cabeceras de seguridad en el hosting.** CSP, `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy` y `frame-ancestors`.
5. **Endurecer la autenticación.** Inicialización determinista de sesión, manejo global de `401`/`PGRST301`, recuperación de contraseña y evaluación de MFA para Admin/Manager.
6. **Añadir auditoría administrativa.** Tabla inmutable y registro de altas, ediciones, cambios de rol, bajas y restablecimientos de contraseña.
7. **Reproducir los privilegios SQL.** Migración o bootstrap documentado para los `GRANT` de `service_role`; alinear local y remoto.
8. **Corregir la integridad de `tallas`.** Límite de 40, `btrim`, unicidad insensible a mayúsculas y `updated_at`.
9. **Sincronizar el correo del perfil.** Trigger o procedimiento único para `auth.users.email` y `public.users.email`.
10. **Añadir pruebas y CI.** Vitest + React Testing Library, Playwright, `deno check` para Edge Functions, pgTAP, integración local y `npm audit` en el pipeline.
11. **Mejorar la calidad del frontend.** Error Boundary, `strict` de TypeScript, errores de dominio, resolver Zod mantenido y limpieza de recursos/dependencias.
12. **Optimizar el bundle.** `React.lazy`/`Suspense`, división por rutas y chunks de vendors.
13. **Configurar el despliegue.** Rewrite SPA, variables por entorno y documentación de infraestructura.
14. **Diseñar el modelo de datos del negocio.** Pedidos, clientes, productos, precios, cuentas y pagos; versionar el DDL y generar tipos.
15. **Revisar Storage y MFA.** Antes de incorporar archivos o datos financieros.
16. **Actualizar la memoria del proyecto.** La restricción de esta tarea impidió modificar `memory-bank/`; debe actualizarse después de aprobar los hallazgos.


## 14. Pruebas de seguridad pendientes

| Prueba | Objetivo | Método | Resultado esperado |
|---|---|---|---|
| RLS remota por rol | Confirmar la matriz Admin/Manager/User/anon | Tokens de cada rol contra PostgREST; `pg_policies` | Denegación o filas según la matriz |
| Edge Function remota | Confirmar JWT, rol y CRUD | `admin-users` con los tres roles; acciones válidas e inválidas | 200/201 para Admin; 403 para Manager/User; 400 para entradas inválidas |
| JWT expirado o manipulado | Confirmar rechazo | Token alterado, expirado o con firma inválida | 401/403 |
| Rol degradado con JWT vigente | Confirmar que el rol de BD manda | Degradar un Admin y reutilizar su token | 403 en la Edge Function y denegación RLS |
| Cuenta baneada/deshabilitada | Medir acceso residual | Banear y reutilizar el JWT contra PostgREST | Denegación inmediata o documentar la ventana hasta expiración |
| Perfil eliminado | Confirmar denegación por defecto | Eliminar solo `public.users` y reutilizar el JWT | 403 / `current_app_role()` nulo |
| CORS | Confirmar allowlist | Preflight desde origen legítimo y ajeno | Solo el origen permitido recibe cabecera |
| CSP y cabeceras | Confirmar endurecimiento | `curl -I` y script inline de prueba | Cabeceras presentes; script bloqueado |
| XSS | Confirmar ausencia de ejecución | Campos con `<script>`, `javascript:` y HTML | Renderizado como texto; sin ejecución |
| Inyección SQL | Confirmar parametrización | Filtros y valores con comillas, `;` y operadores | Sin ejecución; error controlado |
| Rate limiting | Confirmar límites | Ráfagas de login y de `admin-users` | 429 o bloqueo según política |
| Fallos parciales | Confirmar compensaciones | Fallo simulado de perfil tras crear cuenta y tras cambiar correo | Reversión o estado parcial informado |
| Storage | Confirmar aislamiento | Acceso a buckets privados con anon/authenticated | Denegación |
| Dependencias | Confirmar ausencia de vulnerabilidades | `npm audit` y revisión de lockfile en CI | 0 vulnerabilidades conocidas |
| Secretos | Confirmar ausencia de filtraciones | Escaneo de repositorio, historial y bundle | Sin claves reales |
| E2E de interfaz | Confirmar flujos y permisos | Playwright con los tres roles | Login, menú, Tallas y usuarios según la matriz |

## 15. Verificaciones ejecutadas

| Comprobación | Comando o método | Resultado |
|---|---|---|
| Estado de Git | `git branch`, `git log -1`, `git status` | Rama `development`; commit `ef275c3`; `README.md` y `mejoras.md` modificados; `MEJORAS.md` renombrado |
| Dependencias instaladas | `npm ls --depth=0 --json` | 28 dependencias directas resueltas |
| Vulnerabilidades | `npm audit --json` | 0 low, 0 moderate, 0 high, 0 critical; 269 dependencias |
| Lint | `npm run lint` | Correcto |
| Typecheck | `npx tsc -b` | Correcto |
| Build | `npm run build` | Correcto; 2510 módulos; JS 710,82 kB (gzip 206,61 kB); CSS 18,34 kB; aviso de chunk >500 kB |
| pgTAP | `npm run test:db` | `Files=4, Tests=90`, **90/90 PASS** |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** |
| RLS local | Consultas a `pg_policies` | 5 políticas: 1 en `users`, 4 en `tallas` |
| RLS habilitado | `pg_class.relrowsecurity` | `users` y `tallas`: `true`; `FORCE`: `false` |
| Funciones | `pg_proc` | `current_app_role` y `enforce_last_admin` con `SECURITY DEFINER` y `search_path=""` |
| Privilegios locales | `information_schema.role_table_grants` | `authenticated`: SELECT en `users`, CRUD en `tallas`; `service_role`: privilegios por defecto |
| EXECUTE de funciones | `has_function_privilege` | `anon`/`authenticated` pueden ejecutar `enforce_last_admin`; `anon` no puede ejecutar `current_app_role` |
| Secretos en archivos | `git grep` de patrones de claves y JWT | Sin claves reales; solo referencias documentales/código |
| Secretos en historial | `git log --all -p` con patrones de clave/JWT | 0 coincidencias con formato real |
| `.env` versionado | `git check-ignore`, `git ls-files` | Ignorado y no versionado |
| Proyecto remoto | — | **No verificado** |
| Interfaz visual | — | **No realizada** |
| Storage remoto | — | **No verificado** |


## 16. Archivos y áreas revisadas

- `README.md`, `mejoras.md`, `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `.gitignore`.
- `src/App.tsx`, `src/main.tsx`, `src/lib/*`, `src/types/database.ts`, `src/vite-env.d.ts`.
- `src/features/auth/*`, `src/features/tallas/*`, `src/features/users/*`, `src/components/*`.
- `src/styles/*` (revisión de duplicación y comentarios).
- `supabase/config.toml`.
- `supabase/migrations/20261211000000_create_tallas.sql`.
- `supabase/migrations/20261212000000_create_users_rbac.sql`.
- `supabase/migrations/20261212000100_secure_tallas_rls.sql`.
- `supabase/migrations/20261212000200_secure_empresas_rls.sql`.
- `supabase/functions/admin-users/index.ts`, `http.ts`, `operations.ts`, `validation.ts`.
- `supabase/tests/database/*`, `supabase/tests/edge/admin-users.local.mjs`.
- PostgreSQL local: `pg_policies`, `pg_class`, `pg_proc`, `pg_trigger`, `pg_roles`, `information_schema.role_table_grants`.
- Historial de Git y búsqueda de secretos.

No se revisaron `node_modules/`, archivos `.env` ni secretos. No se modificaron archivos de la aplicación.

## 17. Conclusión

El estado local es razonablemente sólido para el alcance actual: RBAC, RLS, Edge Function y pruebas de base de datos están implementados y verificados en local. **No se confirmó ninguna vulnerabilidad crítica o alta en local.** Sin embargo, el sistema no puede considerarse auditado en su totalidad porque el proyecto remoto no se verificó y porque persisten debilidades de endurecimiento, sesión, auditoría, CORS, cabeceras y CI.

La siguiente etapa debe empezar por **verificar el estado remoto en modo lectura**, no por asumir que las migraciones, los privilegios manuales y la Edge Function desplegada coinciden con el repositorio. Después deben abordarse CORS, cabeceras, manejo de sesión, auditoría y pruebas automatizadas, en ese orden.

*Fin del documento.*
