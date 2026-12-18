# mejoras.md — Registro técnico de mejoras, riesgos y hallazgos de Prismar Suite

Documento de trabajo para priorizar correcciones. Registra hallazgos verificados, riesgos pendientes de comprobación y recomendaciones concretas. **No certifica que el sistema sea seguro ni que la auditoría esté completa.**

## 1. Metadatos de la auditoría

| Dato | Valor |
|---|---|
| Fecha | 2026-12-12 (auditoría integral de seguridad, arquitectura, calidad y despliegue) |
| Última actualización | 2026-12-16 (Dashboard financiero mensual, correcciones de pagos/cuentas por cobrar/historial, scripts demo y limpieza SQL consolidada; estado actual en §29, §30 y §31) |
| Rama | `development` (HEAD `602de92` en la auditoría original; `955441b` al 2026-12-16). `main` = `848e82e` (2026-12-11), **48 commits por detrás** al 2026-12-16 |
| Remoto | `origin` → `https://github.com/ignjor/Prismar-Org..git`; ramas `main` y `development` |
| Árbol de trabajo | Limpio (`git status` sin cambios) |
| Entorno | Windows, Node.js v22.22.3, npm 10.9.8, Supabase CLI 3.6.0, stack local en Docker activo (`127.0.0.1:54321/54322`) |
| Stack verificado | Vite 8.4.2, React 19.3.1, TypeScript 6.0.3, TanStack Query 5.108.7, React Router 8.5.4, Supabase JS 2.120.0, Zod 4.6.7, Wrangler 4.173.1 |
| Alcance | `src/`, `supabase/` (migraciones, snippets, Edge Function, pruebas), dependencias y lockfile, `.gitignore`, `index.html`, `vite.config.ts`, `wrangler.jsonc`, `.github/workflows/`, historial Git (35 commits), bundle de `dist/`, documentación |
| Acceso al proyecto remoto | **No disponible**. No se usaron credenciales remotas, no se ejecutó SQL remoto y no se accedió al panel de Cloudflare |
| Operaciones realizadas | `git status/log/ls-tree/diff`, `npm run lint`, `npx tsc -b`, `npm run typecheck --if-present`, `npm run build`, `npm audit`, `npm audit --omit=dev`, `npm ls --depth=0`, `npm outdated`, `npm run test:db`, `npm run test:functions:local`, `npm run test:catalogs:local`, `npm run test:productos:local`, consultas **de solo lectura** a PostgreSQL local, `EXPLAIN` local, escaneo del historial Git y del bundle |
| Archivos funcionales modificados | **Ninguno** (auditoría documental) |
| Documentación modificada | `README.md` y `mejoras.md` |
| Operaciones remotas o destructivas | **Ninguna**. Sin `db push`, `migration up --linked`, `functions deploy`, `wrangler deploy`, `db reset` ni cambios de datos remotos |
| Auditorías previas | 2026-12-12 (primera y segunda revisión, base `8c0f6dd`/`5b2090c`). Ver sección 26 |
| Adición posterior | **Módulo Productos** (solo local) y **hosting + workflow de despliegue** (en repositorio, no verificados en producción) |

## 2. Cómo leer este documento

Prioridades:

- **Crítica:** permite comprometer datos, privilegios o el funcionamiento esencial.
- **Alta:** riesgo importante o falla funcional relevante.
- **Media:** debilidad que conviene resolver para mejorar seguridad, estabilidad o mantenimiento.
- **Baja:** mejora preventiva, de calidad o de experiencia de usuario.
- **Informativa:** decisión de diseño, contexto o riesgo no confirmado.

Estados:

- **Pendiente:** no se ha corregido.
- **Corregido:** implementado y comprobado en el repositorio y, cuando se indica, en local.
- **Por verificar:** requiere acceso al proyecto remoto, una prueba visual o una prueba de seguridad específica.
- **Descartado:** se evaluó y no se considera un problema real.

## 3. Resumen ejecutivo

> Las cifras y la distribución de este resumen corresponden a la auditoría del 2026-12-12. Los cambios posteriores (Cuentas/Pagos, impresión, pagos en entregados, vista «Ver pedido», limpieza SQL y Dashboard financiero) se documentan en §27, §28, §29, §30 y §31; en particular, §29 contiene los 8 hallazgos nuevos del 2026-12-15 y la actualización de estado de PED-06, PED-11 y PED-12, y §31 registra el Dashboard y cierra UX-06.

Esta revisión conserva los hallazgos de las auditorías anteriores y añade **11 hallazgos nuevos**: **4 de prioridad media** (CI-02, CI-03, CI-07 y CF-01), **5 de prioridad baja** (CI-01, CI-04, CI-06, CF-02 y FE-01) y **2 informativos** (CI-05 y CF-03). No se identificó ninguna vulnerabilidad crítica ni alta nueva.

Distribución de hallazgos abiertos: **0 críticas, 1 alta (SEC-01, condicionada al proyecto remoto), 18 medias, 52 bajas, 20 informativas y 1 cambio de configuración**. Se mantienen los **9 elementos resueltos** y se actualizan los estados de TEST-02, TEST-04, EVO-03 y SEC-03.

El estado local es razonablemente sólido para el alcance actual: RBAC, RLS, Edge Function y pruebas de base de datos están implementados y verificados en local. **No se confirmó ninguna vulnerabilidad crítica ni alta explotable en local.** La única severidad alta sigue siendo condicional al proyecto remoto, que no pudo verificarse.

Novedades de esta auditoría:

- El repositorio ya incluye `wrangler.jsonc` y un workflow de despliegue a Cloudflare Workers. La configuración de assets es coherente con Vite y el fallback SPA está resuelto.
- **El workflow no está en `main`**, por lo que el despliegue automático no se ejecuta todavía. Además, su paso de TypeScript es un no-op y no ejecuta pruebas ni `npm audit`.
- Se verificó con consultas de solo lectura que las 21 políticas RLS, los privilegios de tabla y el estado de `pg_proc` coinciden con lo documentado en local. Se confirmó que `PUBLIC`/`anon` conservan EXECUTE en tres funciones (SEC-07/SEC-08).
- El bundle de producción no contiene credenciales y el historial completo (35 commits) no contiene patrones de claves.

Resumen de riesgos principales:

1. El estado remoto de migraciones, RLS, privilegios, Auth y Edge Function no está verificado.
2. Los privilegios de `service_role` sobre `public.users` son manuales y no reproducibles.
3. CORS comodín y ausencia de cabeceras de seguridad (no existe `public/_headers`).
4. Sin manejo global de sesión expirada ni recuperación de contraseña.
5. Sin auditoría de acciones administrativas.
6. Sin pruebas de frontend, sin E2E y sin validaciones de seguridad en el pipeline.
7. El pipeline no está activo en `main`, no valida pull requests y referencia acciones por etiqueta mutable.
8. Posible acceso residual con un JWT vigente tras banear una cuenta.

## 4. Elementos resueltos desde la auditoría anterior

| ID | Hallazgo anterior | Estado actual | Evidencia |
|---|---|---|---|
| RES-01 | RLS permisiva en `tallas` que dependía de una migración correctiva | **Corregido en repositorio y local.** La migración consolidada crea directamente las cuatro políticas por rol; no existen políticas `using (true)` | `supabase/migrations/20261213000000_create_tallas_secure.sql`; `supabase/tests/database/03_rls_tallas.test.sql` (33 aserciones) |
| RES-02 | Validación de `tallas` desalineada y unicidad sensible a mayúsculas | **Corregido.** Normalización `upper(btrim())`, longitud 1–40, checks canónicos y unicidad sobre el valor normalizado | Migración de Tallas, triggers y checks; pruebas pgTAP y `catalogs-rls.local.mjs` |
| RES-03 | `empresas` sin DDL base versionado ni interfaz | **Corregido en repositorio y local.** Existe migración completa, RLS, RPC, página, tabla, modales y hooks | `20261213000100_create_empresas_secure.sql`, `src/features/empresas/*`, `05_rls_empresas.test.sql` |
| RES-04 | Catálogos sin orden persistente | **Corregido.** `"order"` bigint, asignación `MAX("order") + 1`, RPC de reordenamiento y pruebas | Migraciones de catálogos, `reorder_*` y `06_reorder_catalogs.test.sql` |
| RES-05 | Tipos de prenda era un placeholder | **Corregido.** Catálogo maestro con nombre normalizado, `medidas` JSONB, orden, RLS y permisos | `20261213000200_create_tipos_prenda_secure.sql`, `src/features/tipos-prenda/*`, `07_tipos_prenda.test.sql` |
| RES-06 | No había control para mostrar u ocultar contraseñas | **Corregido en repositorio.** `PasswordInput` en login y administración de usuarios; pendiente prueba visual | `src/components/PasswordInput.tsx`, `LoginPage.tsx`, `UserFormModal.tsx`, `styles/base.css` |
| RES-07 | README describía migraciones eliminadas y módulos inexistentes | **Corregido.** README actualizado al estado real (Tallas, Empresas, Tipos de prenda, pruebas de 238/41/37) | `README.md` |
| RES-08 | El mensaje de `TipoPrendaFormModal` y el foco de medidas reportado | **Corregido por inspección del patrón** (no se reemplaza el array, `key={field.id}`); **falta prueba visual** | `src/features/tipos-prenda/TipoPrendaFormModal.tsx` (UX-02) |
| RES-09 | Cobertura de pruebas insuficiente en catálogos | **Ampliada en local**: 238 aserciones pgTAP, 41 comprobaciones de `admin-users`, 37 de Tallas/Empresas; sigue sin CI | `supabase/tests/*`, `package.json` (TEST-01/TEST-02) |
| RES-10 | Notas del taller sin persistencia (PED-16) | **Resuelto en repositorio y esquema final**: `public.notas` con RPC `create_nota_pedido`, `update_nota_pedido` y `delete_nota_pedido`, máximo 10 notas por pedido, RLS y `ON DELETE CASCADE`; la interfaz carga, crea y edita notas persistidas | `supabase/migrations/20261215000200_create_notas_pedido.sql`, `supabase/schema/11_notas.sql`, `src/features/pedidos/notas-api.ts`, `14_notas_pedido.test.sql` |

> `RES-01`, `RES-02` y `RES-03` están corregidos en el repositorio y validados en local, pero **su aplicación remota no está verificada**. No se declaran resueltos en producción.

## 5. Seguridad y vulnerabilidades

### SEC-01 · Estado remoto de Supabase no verificado

| Campo | Contenido |
|---|---|
| ID | SEC-01 |
| Prioridad | **Alta** |
| Estado | Por verificar |
| Descripción | Las migraciones, políticas RLS, privilegios, configuración de Auth y versión desplegada de `admin-users` no se comprobaron en el proyecto remoto. |
| Evidencia | El repositorio contiene 6 migraciones y 2 snippets; la memoria local registra que se validaron en local y que **no se aplicaron en remoto**. No hubo acceso remoto en esta auditoría. Las migraciones crean tablas desde cero y advierten de que, si ya existen, debe revisarse el estado antes de aplicarlas. |
| Impacto | Si el remoto solo tiene parte del esquema o una versión antigua de la función: (a) usuarios con perfil podrían quedar bloqueados; (b) políticas más permisivas de lo esperado podrían permitir escrituras no autorizadas; (c) la función podría devolver `403` a un Admin válido o ejecutar lógica distinta de la revisada. |
| Recomendación | Verificar en modo lectura: historial de migraciones, columnas de `public.users`, `pg_policies`, `pg_class.relrowsecurity`, `pg_proc`, `pg_trigger`, privilegios y versión desplegada de `admin-users`. Después, aplicar lo pendiente y redesplegar con autorización explícita. |
| Verificación | `supabase migration list --linked`; consultas a `information_schema`, `pg_policies`, `pg_proc` y `pg_trigger`; invocación de `admin-users` con Admin, Manager y User; comprobar `current_app_role()` con los tres roles. |

### SEC-02 · CORS comodín en la función administrativa

| Campo | Contenido |
|---|---|
| ID | SEC-02 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | `admin-users` responde con `Access-Control-Allow-Origin: *` y no usa una lista de orígenes permitidos ni `Vary: Origin`. |
| Evidencia | `supabase/functions/admin-users/http.ts`, constante `corsHeaders`. |
| Impacto | Cualquier sitio puede invocar la función si obtiene un JWT válido. No es un bypass de autenticación, pero amplía la superficie y facilita el abuso de un token robado. |
| Recomendación | Restringir el origen por entorno, añadir `Vary: Origin` y mantener solo `POST`/`OPTIONS`. |
| Verificación | Un preflight desde un origen ajeno no debe recibir `Access-Control-Allow-Origin` con ese origen; el origen legítimo sí. |

### SEC-03 · Sin CSP ni cabeceras de seguridad en el repositorio

| Campo | Contenido |
|---|---|
| ID | SEC-03 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | No hay `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy` ni `frame-ancestors` en el repositorio. |
| Evidencia | `index.html` no incluye cabeceras ni meta de CSP; no existe `public/_headers` ni un Worker con código que las añada. El hosting real es de assets estáticos en Cloudflare Workers (`wrangler.jsonc`). |
| Impacto | Si el hosting no las añade, la aplicación se sirve sin restricciones de origen. La sesión se guarda en el almacenamiento del navegador (por defecto, `localStorage`), por lo que un XSS podría exfiltrar el token. No se encontró un XSS explotable en el código actual. |
| Recomendación | Añadir `public/_headers` (Cloudflare procesa ese archivo desde el directorio de assets y no lo sirve) con CSP, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` y `frame-ancestors 'none'`. Empezar en `Content-Security-Policy-Report-Only` para detectar orígenes necesarios (Supabase) antes de aplicar la política. |
| Verificación | `curl -I` al entorno desplegado; una prueba de script inline debe ser bloqueada por la CSP. |

### SEC-04 · Sin manejo global de sesión expirada

| Campo | Contenido |
|---|---|
| ID | SEC-04 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | La expiración se traduce a mensajes locales (`PGRST301`, 401) en cada módulo, pero no hay un `signOut` centralizado ni una redirección automática al login. |
| Evidencia | `src/features/auth/AuthProvider.tsx` solo expone `signIn`/`signOut`; `profile-api.ts`, `tallas-api.ts`, `empresas-api.ts` y `tipos-prenda-api.ts` traducen el error por separado. |
| Impacto | Una sesión invalidada deja la interfaz en estado autenticado hasta que una operación falla; el usuario puede ver pantallas con errores repetidos en lugar de volver al login. |
| Recomendación | Centralizar el tratamiento de `401`/`PGRST301` en una capa de datos compartida para emitir `signOut` y redirigir. Escuchar `TOKEN_REFRESHED` y `SIGNED_OUT`. |
| Verificación | Revocar una sesión desde el panel y comprobar la redirección automática en los cuatro módulos. |

### SEC-05 · Sin auditoría de operaciones administrativas

| Campo | Contenido |
|---|---|
| ID | SEC-05 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | No existe tabla ni historial de altas, ediciones, cambios de rol, bajas o restablecimientos de contraseña. |
| Evidencia | `supabase/functions/admin-users/operations.ts` no registra actor, acción, objetivo ni resultado; solo hay `console.error` para fallos controlados. |
| Impacto | No se puede investigar quién creó, editó, degradó, eliminó o restableció la contraseña de una cuenta. Un Admin podría restablecer la contraseña de otro Admin sin rastro en la aplicación. |
| Recomendación | Crear una tabla de auditoría inmutable con actor, acción, objetivo, fecha, resultado y metadatos mínimos; restringir su lectura a Admin y no almacenar secretos. Registrar también los rechazos relevantes. |
| Verificación | Cada operación de `admin-users` debe generar una fila con el actor correcto y sin contraseñas ni tokens. |

### SEC-06 · Posible acceso residual con JWT vigente tras banear o deshabilitar una cuenta

| Campo | Contenido |
|---|---|
| ID | SEC-06 |
| Prioridad | Media |
| Estado | Por verificar |
| Descripción | El rol se consulta en cada operación de RLS, pero no hay código de revocación de sesiones. Un JWT ya emitido podría seguir siendo aceptado por PostgREST hasta su expiración si la cuenta se deshabilita o se banea. |
| Evidencia | `AuthProvider.tsx` no revoca sesiones; `admin-users` valida con `auth.getUser()`, pero el acceso directo a PostgREST no consulta el estado de la cuenta. `jwt_expiry = 3600` en local. |
| Impacto | Un empleado deshabilitado podría conservar acceso a operaciones sujetas a RLS hasta que expire el token. La Edge Function sí lo rechazaría. |
| Recomendación | Probar el comportamiento real y documentar la expiración. Si se requiere corte inmediato, usar las APIs administrativas de Auth para revocar sesiones, acortar la vida del token o rotar la clave de firma. |
| Verificación | Banear una cuenta con sesión activa y reutilizar su JWT contra `/rest/v1/tallas` y `admin-users`; medir el acceso residual. Repetir con el perfil eliminado. |

### SEC-07 a SEC-10 · Hallazgos de seguridad de prioridad baja

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| SEC-07 | Baja | Pendiente | La función de validación de medidas conserva EXECUTE por defecto para `PUBLIC`/`anon` | `20261213000200_create_tipos_prenda_secure.sql`: concede a `authenticated` pero no revoca `PUBLIC` | `anon` puede invocar una función pura que solo evalúa el JSON recibido; no accede a datos, pero rompe la coherencia | `revoke all on function public.tipo_prenda_medidas_canonical(jsonb) from public, anon;` conservando `authenticated` |
| SEC-08 | Baja | Pendiente | Las funciones trigger conservan EXECUTE por defecto para roles de API | `set_users_updated_at()` y `enforce_last_admin()` no tienen `revoke execute` | Exposición innecesaria; una llamada directa produce error, pero no debería estar disponible | Revocar EXECUTE de `public`, `anon` y `authenticated`; el trigger sigue funcionando |
| SEC-09 | Baja | Pendiente | El login distingue estados de cuenta | `describeAuthError` devuelve mensajes específicos para `email_not_confirmed` y `user_banned` | Enumeración parcial de cuentas si el atacante ya conoce la contraseña | Usar un mensaje genérico en el login y reservar el detalle para soporte |
| SEC-10 | Baja | Pendiente | Respuestas de `admin-users` sin `Cache-Control: no-store` ni `Vary: Origin` | `jsonResponse` en `http.ts` solo añade `Content-Type` y CORS | Un intermediario podría cachear respuestas con correos y perfiles | Añadir `Cache-Control: no-store` y `Vary: Origin` a las respuestas con datos de usuarios |
| SEC-11 | Baja | Pendiente | `.gitignore` ignora `.env` y `*.local`, pero no `.env.production`, `.env.staging` ni variantes equivalentes | `.gitignore` | Un archivo de entorno con secretos podría añadirse por error | Ignorar `.env*` con excepciones explícitas para `.env.example` |

## 6. Base de datos y Supabase

### DB-01 · Privilegios de `service_role` aplicados manualmente y no reproducibles

| Campo | Contenido |
|---|---|
| ID | DB-01 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | Los `GRANT SELECT, INSERT, UPDATE` de `service_role` sobre `public.users` se aplicaron manualmente y no están en una migración. |
| Evidencia | Registro documental del 2026-12-12; las migraciones no incluyen esos `GRANT`. En local, `service_role` conserva privilegios por defecto, incluido `DELETE`. |
| Impacto | Un `db reset` local no reproduce el remoto. Si se recrea el proyecto sin el paso manual, `admin-users` puede fallar con `42501`. Si se añade un `DELETE` directo en el futuro, fallará en remoto. |
| Recomendación | Registrar los privilegios exactos en una migración idempotente o en un procedimiento de bootstrap documentado y autorizado. Alinear local y remoto. Mantener la ausencia de `DELETE` mientras el código no lo necesite. |
| Verificación | `has_table_privilege('service_role','public.users','SELECT/INSERT/UPDATE/DELETE')` en cada entorno y contraste con `information_schema.role_table_grants`. |

### DB-02 · `public.users.email` puede desincronizarse de `auth.users.email`

| Campo | Contenido |
|---|---|
| ID | DB-02 |
| Prioridad | Baja |
| Estado | Pendiente |
| Descripción | No hay trigger que sincronice cambios de correo hechos fuera de la Edge Function. |
| Evidencia | La migración de `public.users` no incluye sincronización de correo; `admin-users` actualiza ambos, pero el panel de Supabase o un flujo de Auth podrían cambiar solo `auth.users`. |
| Impacto | El listado puede mostrar un correo distinto del de acceso; aparecen cuentas lógicas duplicadas o confusas. |
| Recomendación | Sincronizar con trigger o documentar que el correo solo se cambia desde la Edge Function. Añadir una consulta de reconciliación. |
| Verificación | Cambiar el correo desde el panel de Auth y comparar `auth.users.email` con `public.users.email`. |

### DB-03 a DB-09 · Otros hallazgos de base de datos

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| DB-03 | Baja | Pendiente | Los catálogos no tienen `updated_at`, autor de creación ni borrado lógico | Migraciones de Tallas, Empresas y Tipos de prenda | No se puede auditar quién modificó un catálogo ni recuperar un borrado accidental | Añadir `updated_at` con trigger y, si se referencian en pedidos, evaluar borrado lógico y autor |
| DB-04 | Baja | Pendiente | El listado de usuarios no pagina y PostgREST limita a 1000 filas | `listUsers` en `operations.ts`; `max_rows = 1000` en `config.toml` | Con más de 1000 perfiles el listado se trunca sin aviso; la búsqueda es local | Añadir paginación o búsqueda server-side y límites explícitos |
| DB-05 | Baja | Pendiente | Los tipos de la base de datos están escritos a mano | `src/types/database.ts`; no hay script `supabase gen types` | Una columna nueva o renombrada no rompe la compilación; el tipado puede dar falsa seguridad | Generar tipos desde el proyecto enlazado y regenerarlos tras cada migración |
| DB-06 | Informativa | Descartado como fallo | El `"order"` puede dejar huecos tras eliminar filas; los catálogos no tienen FK salientes | RPC y triggers de catálogos; migraciones | Los huecos no afectan al orden relativo. Productos, Pedidos, Pagos y Notas ya declaran FKs con política explícita (`RESTRICT` o `CASCADE`) y los catálogos no requieren FK inversa | No añadir FK inversas; mantener las políticas de borrado existentes (`pedidos.empresa_id`, `productos.*`, `pagos.*`, `notas.pedido_id`) |
| DB-07 | Informativa | Descartado como fallo | `public.users` no usa `FORCE ROW LEVEL SECURITY` | Migración de `users` | Es necesario para que `current_app_role()` (`SECURITY DEFINER`) pueda leer la tabla sin recursión | Mantener la advertencia documentada y no activar `FORCE` sin rediseñar la función |
| DB-08 | Baja | Mitigado | Las migraciones crean tablas desde cero y no son idempotentes sobre bases existentes | Historial en `supabase/migrations/`; esquema final consolidado en `supabase/schema/` | Aplicar una migración histórica sobre una tabla existente falla y obliga a intervención manual | Usar `supabase db reset` para reconstrucción local y `supabase/schema/` como referencia final; no reejecutar migraciones históricas sobre bases ya creadas |
| DB-09 | Baja | Pendiente | Las políticas RLS invocan `current_app_role()` en el filtro de filas | Políticas de `tallas`, `empresas` y `tipo_prenda`; `EXPLAIN` local con `role = authenticated` muestra `Filter: current_app_role() = ANY (...)` | Con catálogos pequeños no es un problema; con volumen añade una evaluación por fila | Medir con volumen; si es necesario, evaluar caché por consulta o políticas con subconsultas `INITPLAN` sin cambiar la semántica |
| DB-10 | Baja | Pendiente | `"order"` puede actualizarse directamente por API; el trigger de asignación solo cubre INSERT | Migraciones de catálogos (`assign_*_order` es `BEFORE INSERT`); `tallas_update_roles`/`empresas_update_roles`/`tipo_prenda_update_roles` permiten UPDATE | Un Admin/Manager autorizado puede saltarse la RPC y dejar el orden inconsistente o provocar conflictos de unicidad. No hay escalamiento de privilegios | Proteger la columna con un trigger `BEFORE UPDATE` que rechace cambios de `"order"` salvo desde la RPC (por ejemplo, con un flag transaccional) o con privilegios de columna; ajustar los comentarios que afirman que solo cambia por RPC |
| DB-11 | Baja | Pendiente | `authenticated` conserva CRUD de tabla en los catálogos; RLS es la única barrera por operación | Migraciones de catálogos | Si una política se vuelve permisiva por error, todos los usuarios autenticados recuperan CRUD; no hay defensa en profundidad por privilegios | Mantener RLS estricta y las pruebas pgTAP que detectan políticas `true`; evaluar privilegios mínimos por operación o escrituras mediante RPC |

## 7. Autenticación y autorización

### AUTH-01 · Carrera entre `getSession()` y `onAuthStateChange`

| Campo | Contenido |
|---|---|
| ID | AUTH-01 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | El provider se suscribe a `onAuthStateChange` y, en paralelo, llama a `getSession()`. Ambos caminos escriben `session` y `status`. |
| Evidencia | `src/features/auth/AuthProvider.tsx`, efecto de inicialización. |
| Impacto | Parpadeo del login, redirecciones transitorias y limpieza innecesaria de caché durante el arranque o la renovación del token. Una respuesta tardía podría sobrescribir un estado más reciente. |
| Recomendación | Inicializar desde `onAuthStateChange` (`INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`) o esperar la primera emisión antes de consultar. Limpiar la caché solo en un cierre de sesión explícito. |
| Verificación | Recarga en frío y refresco de token sin parpadeo del login; prueba automatizada del provider con eventos simulados. |

### AUTH-02 · Sin recuperación de contraseña ni cambio por el propio usuario

| Campo | Contenido |
|---|---|
| ID | AUTH-02 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | La aplicación no ofrece `resetPasswordForEmail` ni una pantalla de definición de contraseña. Solo un Admin puede asignar o restablecer la contraseña. |
| Evidencia | `LoginPage.tsx` solo tiene correo y contraseña; `auth-context.ts` expone únicamente `signIn` y `signOut`; `admin-users` permite `password` en `create`/`update`. |
| Impacto | Los usuarios dependen de un administrador para recuperar el acceso. Aumenta la carga operativa y el riesgo de contraseñas temporales compartidas por canales inseguros. |
| Recomendación | Implementar `resetPasswordForEmail`, la pantalla de nueva contraseña y, opcionalmente, cambio de contraseña autenticado. Exigir cambio en el primer acceso. |
| Verificación | Recuperación con correo válido e inválido; enlace de un solo uso; rechazo de contraseñas débiles. |

### AUTH-03 a AUTH-06 · Otros hallazgos de autenticación

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| AUTH-03 | Baja | Pendiente | `queryClient.clear()` global al no haber sesión y al cambiar de usuario | `AuthProvider.tsx` | Se descarta caché reutilizable y se provoca refetch; no es un problema de seguridad | Limpiar solo claves privadas del usuario anterior; conservar la limpieza total en el cierre explícito |
| AUTH-04 | Baja | Pendiente | Si faltan `GRANT` de `service_role`, `admin-users` responde `403 profile_unavailable` en lugar de un error de configuración | `index.ts`, bloque `profileError` | Diagnóstico engañoso: parece un problema de permisos del usuario y no de infraestructura | Distinguir `42501` por configuración y devolver 500 `misconfigured` sin exponer detalles |
| AUTH-05 | Informativa | Por verificar | No hay MFA ni política de contraseñas en la aplicación | `LoginPage`, Supabase Auth | Si las credenciales se filtran, el acceso es inmediato | Activar MFA TOTP para Admin/Manager y documentar la política de contraseñas del proyecto |
| AUTH-06 | Informativa | Por verificar | La configuración remota de Auth no se re-verificó | Memoria local: `disable_signup: true`, `mailer_autoconfirm: false` | Si el registro estuviera abierto, un tercero podría crear cuentas sin perfil | Mantener el registro cerrado y verificar `/auth/v1/settings` y el panel |

## 8. Edge Functions

### EDGE-01 · Sin rate limiting ni protección de abuso verificada

| Campo | Contenido |
|---|---|
| ID | EDGE-01 |
| Prioridad | Media |
| Estado | Por verificar |
| Descripción | No hay límites propios en `admin-users` ni se verificó el rate limiting de la plataforma. |
| Evidencia | `index.ts` no aplica contadores; no hay configuración de límites en el repositorio. |
| Impacto | Un atacante con un JWT de Admin podría automatizar altas, ediciones o borrados; sin JWT, los intentos solo consumen recursos. |
| Recomendación | Revisar los límites de Supabase; añadir límites por actor/IP o una cola si el volumen lo justifica. Mantener la auditoría de operaciones (SEC-05). |
| Verificación | Ráfagas controladas contra `admin-users` y login; comprobar 429/bloqueo según la política. |

### EDGE-02 y EDGE-03 · Otros hallazgos de Edge Functions

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| EDGE-02 | Baja | Pendiente | `mapProfileError` detecta el último Admin por el texto del mensaje | `operations.ts`, `error.message?.includes('último administrador')` | Un cambio de idioma o de mensaje clasifica el error como `invalid_profile` en lugar de `last_admin` | Usar el nombre de la restricción o un código propio |
| EDGE-03 | Informativa | Descartado como fallo | `createUser` usa `email_confirm: true` | `operations.ts` | Un Admin comprometido podría crear cuentas confirmadas con correos ajenos; es una capacidad administrativa deliberada | Mantener la auditoría de altas y valorar invitación con cambio obligatorio |

## 9. Arquitectura y mantenibilidad

### ARCH-01 · Duplicación de la capa de API y de las páginas de catálogo

| Campo | Contenido |
|---|---|
| ID | ARCH-01 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | Tallas, Empresas y Tipos de prenda repiten la misma estructura de API, página, tabla, modales y mensajes de error. |
| Evidencia | `tallas-api.ts`, `empresas-api.ts` y `tipos-prenda-api.ts` contienen bloques casi idénticos de `describe*Error`, fetch/create/update/delete/reorder. `TallasPage`, `EmpresasPage` y `TiposPrendaPage` repiten skeleton, error y estados vacíos. |
| Impacto | Cada corrección de mensajes, manejo de sesión o verificación de filas debe aplicarse en tres lugares; aumenta el riesgo de divergencia. |
| Recomendación | Extraer primero el mapeo de errores a un módulo compartido y, si se confirma que reduce complejidad, un hook genérico de catálogo. No crear una abstracción genérica que oculte las diferencias de `medidas` o de las columnas. |
| Verificación | Una sola definición de mensajes por código PostgreSQL; los tres módulos siguen pasando lint, tipos y pruebas. |

### ARCH-02 a ARCH-11 · Otros hallazgos de arquitectura y calidad

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| ARCH-02 | Baja | Pendiente | El adaptador Zod–RHF solo interpreta el primer segmento de la ruta de error | `src/lib/zod-resolver.ts` | Los errores de arrays anidados se manejan de forma específica; un formulario futuro puede mostrar el error en el campo equivocado | Evaluar `@hookform/resolvers/zod` con autorización o ampliar el adaptador con rutas anidadas |
| ARCH-03 | Baja | Pendiente | `index.css` y `base.css` duplican reset y estilos de `body` | `src/index.css`, `src/styles/base.css`, orden de importación en `main.tsx` | Cambios en `index.css` pueden no tener efecto | Consolidar el reset en un único archivo |
| ARCH-04 | Baja | Pendiente (alcance reducido) | Recurso estático sin uso | `public/icons.svg` se copia a `dist/` sin referencia en `src/` ni `index.html`; `date-fns` y `libphonenumber-js` sí se usan en Pedidos y los antiguos `src/assets/*` se eliminaron el 2026-12-15 | Artefacto ligeramente más grande; confusión menor sobre el stack | Retirar `public/icons.svg` en una tarea específica tras comprobar que no se referencia |
| ARCH-05 | Baja | Pendiente | Bundle único sin code splitting | Build del 2026-12-15: JS 1.100,84 kB (gzip 301,74 kB) y CSS 59,46 kB (gzip 10,28 kB), 3.529 módulos | El tiempo de carga inicial crece con cada módulo | Convertir páginas en `lazy()` con `Suspense` y separar vendors |
| ARCH-06 | Baja | Pendiente | No hay Error Boundary global | `src/main.tsx` | Un error de render deja la aplicación en blanco | Añadir un Error Boundary superior con pantalla de recuperación |
| ARCH-07 | Baja | Pendiente | TypeScript no habilita `strict` ni `noUncheckedIndexedAccess` | `tsconfig.app.json`, `tsconfig.node.json` | Errores de `null`/`undefined` pueden pasar el typecheck | Habilitar `strict` y corregir los hallazgos |
| ARCH-08 | Baja | Pendiente | No hay `engines` ni `.nvmrc` | `package.json`, raíz | Un entorno con Node incompatible falla sin mensaje claro | Añadir `"engines": { "node": ">=22.12.0" }` y `.nvmrc` |
| ARCH-09 | Baja | Pendiente | `memory-bank/` y `.clinerules/` no se versionan | `.gitignore` | La memoria y las reglas se pierden al cambiar de equipo o disco | Decidir explícitamente si se versionan o se mantienen locales; el README debe ser autosuficiente |
| ARCH-10 | Informativa | Descartado como fallo | La tabla se llama `tipo_prenda` en singular, mientras el resto de catálogos usa plural | Migración de Tipos de prenda | Inconsistencia de nomenclatura, sin impacto funcional | No renombrar sin una migración planificada; documentar la excepción |
| ARCH-11 | Informativa | Pendiente | 269 dependencias y devtools experimentales para una SPA pequeña | `package.json`, `package-lock.json` | Mayor superficie de cadena de suministro y tiempo de instalación | Revisar qué dependencias aportan valor y retirar las no usadas |
| ARCH-12 | Baja | Pendiente | Si faltan variables de entorno, `supabase.ts` lanza un error genérico y la aplicación queda en blanco | `src/lib/supabase.ts` | El diagnóstico se confunde con un problema de red; no se indica qué variable falta | Validar las variables al arrancar, nombrar las ausentes sin exponer valores y mostrar una pantalla de configuración |
| ARCH-13 | Baja | Pendiente | No existe `.env.example` | Raíz del repositorio | Cada entorno requiere adivinar la configuración; aumenta el riesgo de compartir valores por canales inseguros | Añadir `.env.example` con nombres y descripciones, sin valores |
| ARCH-14 | Baja | Pendiente | El tipo de icono se deriva de `typeof Ruler` | `src/components/navigation.ts` | Si el icono de referencia cambia, el tipo deja de representar el contrato | Importar `LucideIcon` o definir `ComponentType<LucideProps>` |
| ARCH-15 | Baja | Pendiente | El comentario de `--content-gutter` no coincide con el máximo del `clamp` | `src/styles/content-gutters.css`: comentario «≥2000px → 48px», valor máximo 70px | Un desarrollador puede maquetar con una medida incorrecta | Corregir el comentario o alinear el `clamp` con la intención |
| FE-01 | Baja | Pendiente | La caché de administración de usuarios no está aislada por usuario | `src/features/users/use-users.ts`: `usersKeys.all = ['admin-users']` sin `userId`, a diferencia de catálogos y Productos | Si en el futuro se elimina el `queryClient.clear()` global, los datos de usuarios podrían reutilizarse entre cuentas. Hoy está mitigado por la limpieza en `signOut` y al cambiar de usuario | Incluir el `userId` en la clave, como en `tallasKeys`, `empresasKeys` y `productosKeys` |

## 10. Validaciones e integridad de datos

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| VAL-01 | Baja | Pendiente | El límite de contraseña es 72 caracteres por la longitud de bcrypt, pero Supabase Auth no impone ese máximo en todos los flujos | `users-schema.ts`, `validation.ts` | Una contraseña más larga podría truncarse o comportarse de forma distinta según el backend | Alinear la política con Supabase Auth y documentar el máximo; no subir el límite sin verificar el algoritmo |
| VAL-02 | Baja | Pendiente | La normalización de medidas ocurre en el evento del input y en `setValueAs` | `TipoPrendaFormModal.tsx` | En composición IME o autocompletado, el valor visible y el estado podrían diferir momentáneamente | Probar con IME/autocompletado; considerar normalizar en el esquema y en el blur sin tocar el array |
| VAL-03 | Informativa | Descartado como fallo | El array vacío de medidas es válido | `tipo-prenda-schema.ts`, migración | Un tipo de prenda puede no requerir medidas; es una decisión funcional | Mantener; documentar en el módulo |
| VAL-04 | Informativa | Verificado | Los límites de UI y PostgreSQL coinciden para tallas (40), empresas (120), tipos (80), medidas (60) y usuarios (80/254) | Esquemas Zod y migraciones | Reduce la posibilidad de datos válidos en UI pero rechazados en la base, o viceversa | Mantener los tests de regresión |
| VAL-05 | Baja | Pendiente | La detección de errores de red depende de una expresión regular sobre el mensaje | `tallas-api.ts`, `empresas-api.ts`, `tipos-prenda-api.ts`, `profile-api.ts` | La clasificación es frágil ante cambios de motor, idioma o mensaje | Usar un error de dominio con `kind` o el estado del error de `fetch` |
| VAL-06 | Media | Pendiente | Las APIs convierten los errores de PostgREST en `Error(message)` y pierden `code`, `details`, `hint` y el estado HTTP | `describeTallasError`, `describeEmpresasError`, `describeTiposPrendaError`, `describeProfileError` | No se puede detectar programáticamente un error de permisos, sesión expirada o red para aplicar un tratamiento global; los mensajes se duplican por módulo | Definir un error de dominio con `code`, `kind` y `message`, conservar el código original y centralizar `401`/`PGRST301` |

## 11. Rendimiento y costos

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| PERF-01 | Baja | Pendiente | `useWatch` observa todo el array de medidas y re-renderiza el modal en cada pulsación | `TipoPrendaFormModal.tsx` | No remonta las filas ni pierde el foco, pero genera renders innecesarios en listas largas | Observar solo lo necesario para los índices inválidos o calcular los errores con `useFieldArray`/`formState` |
| PERF-02 | Baja | Pendiente | `orderedIds.indexOf` se ejecuta por fila | `TallasTable`, `EmpresasTable`, `TiposPrendaTable` | O(n²) con catálogos grandes; irrelevante con decenas de filas | Usar un `Map<id, posición>` memoizado si el catálogo crece |
| PERF-03 | Baja | Pendiente | Catálogos y usuarios se cargan completos y la búsqueda es local | APIs de catálogos, `UsersPage` | Más lecturas y transferencia al crecer el volumen | Añadir paginación/búsqueda server-side cuando el volumen lo justifique |
| PERF-04 | Baja | Pendiente | El perfil se refresca al recuperar el foco y cada 30 s de `staleTime` | `use-profile.ts` | Consultas repetidas al cambiar de pestaña; es intencional para detectar cambios de rol | Mantener si el coste es bajo; medir con usuarios reales |
| PERF-05 | Baja | Pendiente | Cada mutación invalida toda la consulta del catálogo | `use-tallas.ts`, `use-empresas.ts`, `use-tipos-prenda.ts` | Refetch completo tras crear, editar, borrar o reordenar | Optimizar la caché local si el catálogo crece; no introducir complejidad antes de medir |
| PERF-06 | Informativa | Verificado en local | `current_app_role()` se evalúa dentro del filtro de la política | `EXPLAIN` con `role = authenticated` (2026-12-12); en consulta directa sin RLS aparece como `One-Time Filter` | Coste adicional solo con tablas grandes | Medir con volumen antes de cambiar el diseño |

## 12. Interfaz y experiencia de usuario

### UX-01 · Visibilidad de contraseñas (corregido)

| Campo | Contenido |
|---|---|
| ID | UX-01 |
| Prioridad | Baja |
| Estado | **Corregido en repositorio; prueba visual pendiente** |
| Descripción | Se añadió un botón de ojo dentro de los campos de contraseña del login y del formulario de usuarios. |
| Evidencia | `src/components/PasswordInput.tsx`, `LoginPage.tsx`, `UserFormModal.tsx`, `styles/base.css`. |
| Impacto | Mejora la usabilidad y reduce errores de tecleo sin cambiar la autenticación ni la transmisión. |
| Recomendación | Probar en navegador de escritorio y móvil, con teclado y con contraseñas largas. |
| Verificación | Contraseña oculta al abrir; mostrar/ocultar; conservar caracteres, foco y cursor; no enviar el formulario; cada campo independiente si se añade confirmación. |

### UX-02 · Pérdida de foco al escribir medidas en Tipos de prenda

| Campo | Contenido |
|---|---|
| ID | UX-02 |
| Prioridad | Media |
| Estado | **Por verificar** (el patrón parece corregido por inspección) |
| Descripción | El reporte original indicaba pérdida de foco al escribir una medida. |
| Evidencia | `TipoPrendaFormModal.tsx` usa `useFieldArray`, `key={field.id}`, `setValueAs` por campo y no reemplaza el array ni llama `reset`/`replace` mientras se escribe; el comentario del código documenta la decisión. |
| Impacto | Si reapareciera, haría inutilizable el formulario de medidas. |
| Recomendación | No modificar el flujo sin reproducir el fallo. Ejecutar una prueba manual: crear un tipo, agregar 10 medidas y escribir rápido; comprobar foco, cursor y valores. |
| Verificación | Prueba visual en escritorio y móvil; si falla, capturar el evento que dispara el remontaje antes de cambiar código. |

### UX-03 a UX-06 · Otras mejoras de interfaz

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| UX-03 | Baja | Pendiente | El login no ofrece enlace de recuperación de contraseña | `LoginPage.tsx` | El usuario no puede autogestionar el acceso | Implementar con AUTH-02 |
| UX-04 | Baja | Pendiente | La búsqueda de usuarios y catálogos es local | `UsersPage`, páginas de catálogo | Con muchos registros, el filtrado no escala | Paginación/búsqueda server-side (DB-04/PERF-03) |
| UX-05 | Baja | Pendiente | El formulario de usuario no tiene confirmación de contraseña | `UserFormModal.tsx` | Un error de tecleo en la contraseña inicial solo se detecta al iniciar sesión | Valorar un campo de confirmación con su propio `PasswordInput`; no es obligatorio |
| UX-06 | Baja | **Resuelto** | Pedidos, Cuentas Bancarias, Pagos, Productos, Notas y Dashboard están implementados | `App.tsx`, `PedidosPage.tsx`, `CuentasBancariasPage.tsx`, `PedidoDetallePage.tsx`, `src/features/dashboard/` | No quedan placeholders informativos en rutas de negocio; `ModulePlaceholder.tsx` permanece en el repositorio sin uso | — |
| UX-07 | Baja | Pendiente | Los inputs de Talla y Empresa no tienen `maxLength`, a diferencia de Tipos de prenda | `TallaFormModal.tsx`, `EmpresaFormModal.tsx` | El usuario puede escribir de más y solo descubre el límite al enviar | Añadir `maxLength` con las constantes `TALLA_NOMBRE_MAX_LENGTH` y `EMPRESA_NOMBRE_MAX_LENGTH` |

## 13. Accesibilidad

### A11Y-01 · Control de visibilidad de contraseña accesible (corregido)

| Campo | Contenido |
|---|---|
| ID | A11Y-01 |
| Prioridad | Baja |
| Estado | **Corregido en repositorio** |
| Descripción | El botón de visibilidad está integrado en el campo y usa atributos accesibles. |
| Evidencia | `PasswordInput.tsx`: `type="button"`, `aria-label` dinámico, `aria-pressed`, `aria-controls`, `title`, iconos `aria-hidden`, foco visible. |
| Impacto | Mejora el uso con teclado y lectores de pantalla. |
| Recomendación | Validar con lector de pantalla y en móvil. |
| Verificación | Tab hasta el botón, Enter/Espacio alternan; el nombre accesible cambia; el foco no se pierde al alternar con ratón. |

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| A11Y-02 | Baja | Pendiente | `index.html` declara `lang="en"` y no incluye metadatos descriptivos | `index.html` | Lectores de pantalla y traducción automática usan reglas del inglés | Cambiar a `lang="es"` y añadir `meta description`/`theme-color` |
| A11Y-03 | Baja | Pendiente | El botón de visibilidad mide 32×32 px | `styles/base.css`, `.password-field__toggle` | Queda por debajo del objetivo táctil recomendado de 44×44 px | Aumentar el área táctil en `(pointer: coarse)` sin agrandar el icono |
| A11Y-04 | Informativa | Verificado por código | Modal y menú de acciones implementan foco, Escape y navegación por teclado | `Modal.tsx`, `RowActionsMenu.tsx` | Buena base de accesibilidad | Revisar con lector de pantalla y teclado real |
| A11Y-05 | Baja | Por verificar | No se verificó un enlace «saltar al contenido» ni el contraste de todos los estados | `AppShell.tsx`, estilos | Puede afectar a usuarios de teclado o baja visión | Auditoría de contraste y navegación completa por teclado |

## 14. Pruebas y calidad

### TEST-01 · Sin pruebas de frontend ni E2E

| Campo | Contenido |
|---|---|
| ID | TEST-01 |
| Prioridad | Media |
| Estado | Pendiente |
| Descripción | No hay Vitest, Jest, Testing Library ni Playwright. |
| Evidencia | `package.json` solo declara scripts de lint, build y pruebas SQL/HTTP; no hay archivos de prueba en `src/`. |
| Impacto | Una regresión en autenticación, caché, formularios o el nuevo control de contraseña puede pasar inadvertida. |
| Recomendación | Adoptar Vitest + React Testing Library para componentes/hooks y Playwright para los flujos críticos (login, visibilidad de contraseña, menú por rol, catálogos). |
| Verificación | `npm test` y un flujo E2E deben ejecutarse en local y CI; un fallo en el formulario de medidas o en la visibilidad de contraseña debe romper el pipeline. |

### TEST-02 · CI/CD incompleto: solo despliegue, sin validaciones

| Campo | Contenido |
|---|---|
| ID | TEST-02 |
| Prioridad | Media |
| Estado | **Parcialmente resuelto** (2026-12-12) |
| Descripción | Existe un workflow de despliegue (`.github/workflows/deploy-cloudflare.yml`), pero no un CI de validación: no hay workflow para pull requests, no se ejecutan pruebas ni `npm audit` y el paso de TypeScript no tiene efecto. |
| Evidencia | Workflow con `push` a `main` y `workflow_dispatch`; pasos `npm ci`, `npm run lint`, `npm run typecheck --if-present`, build y `wrangler deploy`. `package.json` no define `typecheck`, por lo que `--if-present` lo omiten sin error. No hay pasos de pgTAP, integraciones HTTP, `npm audit`, Dependabot ni CodeQL. El workflow no existe en `main` (`git ls-tree main .github/workflows/` vacío). |
| Impacto | Lint y compilación bloquean el despliegue, pero una regresión funcional cubierta por pgTAP o por las integraciones locales, o una dependencia vulnerable, no. Al no existir validación en PR, el error se descubre al fusionar a `main`. |
| Recomendación | (1) Añadir un workflow `ci.yml` para `pull_request` y `push` a `development` con `npm ci`, `npm run lint`, `npx tsc -b`, `npm run build`, `npm audit --omit=dev` y, con Supabase local en el runner, `supabase test db` e integraciones. (2) Definir `"typecheck": "tsc -b"` o eliminar el paso del workflow. (3) Separar el despliegue en un job posterior con `needs` y GitHub Environment. Ver CI-01 a CI-07. |
| Verificación | Un PR con un error de tipos, un test pgTAP roto o una dependencia vulnerable debe fallar el workflow; un PR correcto debe pasar sin desplegar. |

### TEST-03 a TEST-06 · Otras mejoras de pruebas

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| TEST-03 | Baja | Pendiente | Las Edge Functions no se comprueban con `tsc -b` | `tsconfig.app.json` incluye solo `src`; `tsconfig.node.json` solo `vite.config.ts` | Un error de tipos en `admin-users` solo se descubre al ejecutarla | Añadir `deno check` o un `tsconfig` específico para las funciones |
| TEST-04 | Baja | Pendiente | No hay prueba HTTP con tokens por rol para Tipos de prenda | `supabase/tests/edge/` cubre `admin-users`, Tallas/Empresas y Productos. Verificado el 2026-12-12: `catalogs-rls.local.mjs` usa `tipo_prenda` solo para el límite de 10 medidas, no para la matriz Admin/Manager/User | La matriz de permisos de Tipos de prenda depende de pgTAP y de una prueba de humo `anon` | Ampliar `catalogs-rls.local.mjs` para incluir el ciclo CRUD de `tipo_prenda` y su RPC |
| TEST-05 | Baja | Pendiente | No se probó la interfaz visualmente ni con los tres roles | — | Riesgos de usabilidad, foco y accesibilidad no detectados | Ejecutar una sesión manual guiada o Playwright |
| TEST-06 | Informativa | Pendiente | No se hicieron pruebas de carga, fuzzing ni inyección de fallos | — | Se desconocen límites y comportamientos bajo estrés | Planificar pruebas controladas antes de producción |

## 15. Escalabilidad y evolución futura

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación |
|---|---|---|---|---|---|---|
| EVO-01 | Informativa | **Parcialmente resuelto** | El modelo de datos cubre catálogos, Productos, Pedidos, Pagos, Cuentas y Notas; faltan clientes como entidad, inventario/movimientos, comprobantes y reportes | Migraciones; `supabase/schema/`; `src/types/database.ts` | El análisis financiero y el inventario transaccional siguen pendientes | Diseñar y versionar los módulos restantes (clientes, inventario, reportes) con claves, restricciones e índices; generar tipos |
| EVO-02 | Informativa | **Resuelto en lo implementado** | Relaciones entre módulos | `productos` referencia `tipo_prenda`, `empresas` y `tallas`; `pedidos` referencia `empresas` (`RESTRICT`) y guarda copias históricas; `pagos` referencia `pedidos` y `cuentas_bancarias` (`RESTRICT`); `notas` referencia `pedidos` (`CASCADE`) | Los catálogos siguen sin FK inversa por diseño | Mantener las políticas de borrado y las pruebas de integridad; evaluar FKs nuevas solo si se añaden módulos relacionados |
| EVO-03 | Informativa | **Resuelto en repositorio; verificación en producción pendiente** | Hosting y despliegue configurados, pero no verificados | `wrangler.jsonc` y `.github/workflows/deploy-cloudflare.yml`; el workflow no está en `main` | El despliegue no se ha ejecutado nunca desde el pipeline | Fusionar a `main` con autorización, ejecutar el workflow y validar URL, rutas y cabeceras |
| EVO-04 | Informativa | Por verificar | Storage no se usa y sus buckets remotos no se verificaron | `config.toml` (`storage.enabled = false`), código | Si se habilitan buckets privados sin políticas, podrían exponerse archivos | Revisar buckets y políticas antes de usar Storage; denegar por defecto |
| EVO-05 | Informativa | Pendiente | No hay política de backups, retención o recuperación documentada | Repositorio | Riesgo operativo ante pérdida de datos | Documentar la política de Supabase y probar una restauración |
| EVO-06 | Informativa | Pendiente | No hay separación formal de entornos | Repositorio | Cambios de prueba podrían afectar producción | Definir proyectos/variables por entorno y un procedimiento de promoción |

## 16. Cambio de configuración aplicado manualmente

### CFG-01 · Privilegios SQL de `service_role` sobre `public.users`

| Campo | Contenido |
|---|---|
| ID | CFG-01 |
| Clasificación | Cambio de configuración; **no es una vulnerabilidad** |
| Estado | Aplicado manualmente en el proyecto remoto según el registro del operador; **no verificado desde este entorno**; no reproducible en migraciones |
| Ubicación | SQL Editor de Supabase; `public.users`; Edge Function `admin-users` |
| Evidencia | Registro documental: `GRANT SELECT ON TABLE public.users TO service_role;` y `GRANT INSERT, UPDATE ON TABLE public.users TO service_role;`. No se concedió `DELETE`. Las migraciones no incluyen estos `GRANT`. En local, `service_role` conserva privilegios por defecto, incluido `DELETE`. |
| Justificación | La Edge Function necesita `SELECT` para leer el rol y listar perfiles, `INSERT` para crear el perfil y `UPDATE` para modificarlo. La eliminación se realiza con `auth.admin.deleteUser()` y la FK `ON DELETE CASCADE`; el código no ejecuta `DELETE` directo. |
| Riesgo operativo | Local y remoto no tienen el mismo conjunto de privilegios. Un `db reset` local no reproduce el remoto. Si se vuelve a crear el proyecto sin este paso, la Edge Function podría fallar con `42501`. |
| Recomendación | Registrar los privilegios exactos en una migración idempotente o en un procedimiento de bootstrap autorizado. Alinear local y remoto. Mantener la ausencia de `DELETE` mientras el código no lo necesite. No conceder `ALL PRIVILEGES`. |
| Verificación | `select has_table_privilege('service_role','public.users','SELECT'), has_table_privilege('service_role','public.users','INSERT'), has_table_privilege('service_role','public.users','UPDATE'), has_table_privilege('service_role','public.users','DELETE');` y contraste con `information_schema.role_table_grants`. |

### Privilegios SQL frente a RLS

- Los `GRANT` determinan si un rol puede ejecutar una operación sobre la tabla.
- RLS filtra las filas para los roles sujetos a políticas (`anon`, `authenticated`).
- `service_role` tiene `BYPASSRLS`; sus `GRANT` son el control efectivo.
- `authenticated` necesita privilegios de tabla para que PostgREST llegue a la tabla, pero RLS decide qué filas puede leer o modificar.
- Conceder permisos a `service_role` no expone datos al frontend: la clave secreta solo existe en el servidor.
- RLS no sustituye a los `GRANT` y los `GRANT` no sustituyen a RLS.

## 17. Controles verificados

Estos controles se comprobaron en código y/o en el entorno local. No constituyen una certificación de seguridad.

| Control | Evidencia | Resultado |
|---|---|---|
| Identidad en la Edge Function | `auth.getUser(accessToken)` y rol leído por el UUID validado | Correcto en local |
| Rol fuera de `user_metadata` | `public.users.role`; sin uso de metadatos para autorización | Correcto |
| Escrituras de perfiles | Sin políticas de INSERT/UPDATE/DELETE para `authenticated`; solo `service_role` | Correcto en local |
| RLS de catálogos | Cuatro políticas por tabla; pgTAP e integraciones HTTP | Correcto en local |
| `current_app_role()` | `SECURITY DEFINER`, sin parámetros, `search_path = ''`, EXECUTE restringido | Correcto |
| Último Admin | Trigger `enforce_last_admin` y comprobación en la Edge Function | Correcto en local |
| Autodegradación y autoeliminación | `self_role_change` y `self_delete` en la Edge Function | Correcto en local |
| Rol degradado con JWT vigente | Prueba local: el JWT pierde permisos tras el cambio de rol | Correcto en local |
| Cuenta Auth eliminada o perfil eliminado | Pruebas locales: 401/403 | Correcto en local |
| Claves nuevas | `sb_secret_*` solo en `apikey`; no en `Bearer` | Correcto en local |
| Validación de entrada | Zod `.strict()`; acciones permitidas; UUID; longitudes | Correcto |
| Errores controlados | Sin claves, tokens ni detalles internos en las respuestas | Correcto |
| Secretos | No hay `.env` versionado; `.env` está ignorado y no se reprodujo el escaneo completo del historial | Correcto en la revisión local |
| Dependencias | `npm audit`: 0 vulnerabilidades | Correcto 2026-12-12 |
| XSS básico | Sin `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `window.open` | Correcto |
| Caché por usuario | Claves con `userId`; limpieza al cerrar sesión o cambiar de usuario | Correcto |
| Verificación de filas afectadas | `.select('id')` en update/delete de los tres catálogos | Correcto |
| Rutas explícitas | `App.tsx` declara las rutas; no se derivan de `NAV_ITEMS` | Correcto |
| Normalización de catálogos | `upper(btrim())` en UI, API, trigger y checks; unicidad canónica | Correcto en local |
| Orden de catálogos | `"order"` + `MAX+1` + RPC atómica; `order` del cliente ignorado | Correcto en local |
| Medidas de Tipos de prenda | JSONB validado y normalizado; `[]` permitido; sin duplicados | Correcto en local |
| Visibilidad de contraseña | Input estable, `type` alternado, estado local, `type="button"`, ARIA | Correcto por inspección; falta prueba visual |
| Políticas RLS efectivas | `pg_policies` en local (2026-12-12) | 21 políticas, todas para `authenticated`; ninguna `USING (true)`/`WITH CHECK (true)` |
| Privilegios de tabla | `information_schema.role_table_grants` en local | `anon` sin privilegios; `authenticated` solo `SELECT` en `users`; `service_role` con CRUD local |
| RLS habilitado | `pg_class.relrowsecurity` | `true` en las 6 tablas; `relforcerowsecurity = false` en todas |
| EXECUTE de funciones | `pg_proc.proacl` | `current_app_role` restringido; 3 funciones con `PUBLIC`/`anon` (SEC-07/SEC-08) |
| Bundle sin secretos | búsqueda de `service_role`, `SUPABASE_SECRET`, JWT en `dist/assets/*.js` | Sin coincidencias; `sb_secret_` solo como literal de 10 caracteres |
| Historial Git sin secretos | `git log --all` con patrones de JWT, `sb_secret_*`, `sbp_*` | Sin coincidencias en 35 commits |
| Archivos de entorno | `.gitignore` y `git log --all -- .env` | `.env` ignorado y nunca versionado; `supabase/.temp` excluido |
| Contenido publicado | `dist/` tras build | Solo `index.html`, JS, CSS y SVG; sin sourcemaps, `.env` ni `supabase/` |
| Permisos del workflow | `permissions: contents: read`; `concurrency` | Correctos para el propósito; sin `write-all` |
| Configuración del Worker | `wrangler.jsonc` | Solo assets y fallback SPA; sin bindings ni secretos |

## 18. Verificaciones ejecutadas

| Comprobación | Comando o método | Resultado |
|---|---|---|
| Estado de Git | `git status`, `git log`, `git ls-tree`, `git rev-list --left-right` | Rama `development` (HEAD `602de92`), árbol limpio; `main` = `848e82e`, 15 commits por detrás y sin workflow |
| Dependencias instaladas | `npm ls --depth=0` | 28 dependencias directas resueltas; 2 paquetes `extraneous` (`@emnapi/runtime`, `@img/sharp-wasm32`) |
| Dependencias desactualizadas | `npm outdated` | `@vitejs/devtools*` 0.8.3 → 0.9.2; `lucide-react` 1.90.0 → 1.91.0; `typescript` 6.0.3 (7.0.2 disponible). Sin acción urgente |
| Vulnerabilidades | `npm audit`, `npm audit --omit=dev` | 0 vulnerabilidades; 269 dependencias |
| Lint | `npm run lint` | Correcto (código 0) |
| Typecheck | `npx tsc -b` | Correcto (código 0) |
| Script inexistente | `npm run typecheck --if-present` | Código 0 **sin ejecutar nada** (no existe el script) |
| Build | `npm run build` | Correcto; 2541 módulos; JS 779,60 kB (gzip 220,21 kB); CSS 30,96 kB (gzip 6,37 kB); aviso de chunk >500 kB; `dist/` = 5 archivos, 806,2 kB; sin sourcemaps |
| pgTAP | `npm run test:db` | `Files=9, Tests=328`, **328/328 PASS** |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** |
| Integración catálogos | `npm run test:catalogs:local` | **42/42 PASS** |
| Integración Productos | `npm run test:productos:local` | **37/37 PASS** |
| RLS y privilegios | `pg_policies`, `role_table_grants`, `pg_proc`, `pg_class` (solo lectura) | 21 políticas; `anon` sin privilegios; 3 funciones con EXECUTE para `PUBLIC`/`anon` |
| Plan de RLS | `EXPLAIN` con `role = authenticated` | La política aparece como `Filter` de la tabla |
| Secretos en el bundle | búsqueda en `dist/assets/*.js` | Sin claves; solo el literal `sb_secret_` de `supabase-js` |
| Secretos en historial | `git log --all` con patrones | Sin coincidencias (35 commits) |
| Supabase local | `npx supabase status` | Stack activo; «Not linked» a remoto |
| Proyecto remoto de Supabase | — | **No verificado** |
| Cuenta de Cloudflare | — | **No verificada** |
| Despliegue | — | **No ejecutado** |
| Interfaz visual | — | **No realizada** |
| Storage remoto | — | **No verificado** |

## 19. Pruebas pendientes

| Prueba | Objetivo | Método | Resultado esperado |
|---|---|---|---|
| Visibilidad de contraseña en login | Oculto → visible → oculto sin perder valor ni foco | Prueba manual en navegador de escritorio y móvil | El input conserva el valor, el foco y el cursor; no se envía el formulario |
| Visibilidad de contraseña en usuarios | Mismo comportamiento en alta y edición | Abrir modal, escribir, alternar, guardar | Sin pérdida de caracteres ni reinicio; validaciones intactas |
| Campos de contraseña independientes | Si se añade confirmación, cada uno alterna por separado | Prueba manual/componente | Un campo no cambia el estado del otro |
| Foco en medidas de Tipos de prenda | Confirmar que no se pierde el foco | Crear tipo, agregar 10 medidas, escribir rápido | El cursor permanece en la fila editada |
| RLS remota por rol | Confirmar la matriz Admin/Manager/User/anon | Tokens de cada rol contra PostgREST; `pg_policies` | Denegación o filas según la matriz |
| Edge Function remota | Confirmar JWT, rol y CRUD | `admin-users` con los tres roles y acciones válidas/inválidas | 200/201 para Admin; 403 para Manager/User; 400 para entradas inválidas |
| JWT expirado o manipulado | Confirmar rechazo | Token alterado, expirado o con firma inválida | 401/403 |
| Cuenta baneada/deshabilitada | Medir acceso residual | Banear y reutilizar el JWT contra PostgREST | Denegación inmediata o documentar la ventana hasta expiración |
| Perfil eliminado | Confirmar denegación por defecto | Eliminar solo `public.users` y reutilizar el JWT | 403 / `current_app_role()` nulo |
| CORS | Confirmar allowlist | Preflight desde origen legítimo y ajeno | Solo el origen permitido recibe cabecera |
| CSP y cabeceras | Confirmar endurecimiento | `curl -I` y script inline de prueba | Cabeceras presentes; script bloqueado |
| XSS | Confirmar ausencia de ejecución | Campos con `<script>`, `javascript:` y HTML | Renderizado como texto; sin ejecución |
| Inyección SQL | Confirmar parametrización | Filtros y valores con comillas, `;` y operadores | Sin ejecución; error controlado |
| Rate limiting | Confirmar límites | Ráfagas de login y de `admin-users` | 429 o bloqueo según política |
| Fallos parciales | Confirmar compensaciones | Fallo simulado de perfil tras crear cuenta y tras cambiar correo | Reversión o estado parcial informado |
| E2E de interfaz | Confirmar flujos y permisos | Playwright o sesión manual con los tres roles | Login, menú, catálogos y usuarios según la matriz |
| Pipeline en pull request | Confirmar que un PR no puede fusionarse roto | Abrir un PR con un error de tipos y con un test pgTAP roto | Ambos deben fallar un check obligatorio |
| Paso `typecheck` | Confirmar que valida tipos | Añadir el script y ejecutarlo; introducir un error de tipos | El paso debe fallar (hoy es un no-op) |
| Despliegue real | Confirmar el flujo completo | `workflow_dispatch` en `main` tras la fusión | Worker publicado; URL accesible; logs sin secretos |
| Fallback SPA | Confirmar recarga de rutas internas | Abrir `/tallas` por URL directa y recargar | Sirve `index.html` y la sesión continúa |
| Cabeceras de seguridad | Confirmar CSP y cabeceras | `curl -I` a `/` y a `/tallas` tras crear `public/_headers` | Cabeceras presentes también en el fallback |
| Cache de assets | Confirmar la política de caché | `curl -I` a `/assets/index-*.js` | `Cache-Control` de larga duración solo en `/assets/*` |
| Rollback del Worker | Confirmar la recuperación | Desplegar una versión y volver a la anterior según el procedimiento | Versión anterior activa sin cambios manuales improvisados |
| Permisos del token de Cloudflare | Confirmar el alcance mínimo | Panel de Cloudflare → API Tokens | Token limitado a la cuenta y al Worker necesarios |
| Protección de rama y environment | Confirmar la revisión obligatoria | Intentar push directo a `main` y observar el workflow | Push rechazado; despliegue pendiente de aprobación |

## 20. CI/CD, Cloudflare Workers y despliegue

Esta sección es nueva en la auditoría del 2026-12-12. Se revisaron `wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml`, el contenido de `dist/` tras un build real y el estado de las ramas.

### CI-01 · El paso de TypeScript del workflow no verifica nada

| Campo | Contenido |
|---|---|
| ID | CI-01 |
| Prioridad | Baja |
| Categoría | CI/CD |
| Estado | Confirmado |
| Archivo | `.github/workflows/deploy-cloudflare.yml` (línea 41); `package.json` |
| Evidencia | El workflow ejecuta `npm run typecheck --if-present`, pero `package.json` solo define `dev`, `build`, `lint`, `preview` y los `test:*`. Ejecutado en local, el comando termina con código 0 sin ejecutar nada. |
| Descripción | `--if-present` convierte el paso en un no-op silencioso. |
| Riesgo | Falsa sensación de que el pipeline valida tipos de forma independiente. El typecheck real ocurre en `npm run build` (`tsc -b && vite build`), que sí bloquea el despliegue. |
| Impacto | Bajo: no hay hueco de compilación, pero el workflow es engañoso y no cubre las Edge Functions. |
| Recomendación | Añadir `"typecheck": "tsc -b"` a `package.json` y quitar `--if-present`, o eliminar el paso y documentar que `build` ya lo cubre. |
| Verificación | `npm run typecheck` debe existir y fallar con un error de tipos introducido a propósito. |
| Dependencias | Ninguna. Complementa TEST-03 (Edge Functions fuera de `tsc -b`). |

### CI-02 · Sin CI de validación para pull requests ni para `development`

| Campo | Contenido |
|---|---|
| ID | CI-02 |
| Prioridad | Media |
| Categoría | CI/CD |
| Estado | Confirmado |
| Archivo | `.github/workflows/` (único workflow) |
| Evidencia | El único workflow se dispara con `push` a `main` y `workflow_dispatch`. No hay eventos `pull_request` ni `push` a `development`. No se ejecutan pgTAP, integraciones HTTP ni `npm audit`. |
| Descripción | Solo existe el pipeline de despliegue; no hay pipeline de validación. |
| Riesgo | Una regresión funcional cubierta por las 328 aserciones pgTAP o por las 120 comprobaciones HTTP locales puede llegar a `main` sin ser detectada. Una dependencia vulnerable tampoco bloquea el despliegue. |
| Impacto | Medio: la calidad se apoya en verificaciones manuales antes de fusionar, sin garantía. |
| Recomendación | Crear un workflow `ci.yml` para `pull_request` y `push` a `development` con `npm ci`, lint, `tsc -b`, `npm run build` y `npm audit --omit=dev`. Evaluar un job opcional con Supabase local (Docker disponible en `ubuntu-latest`) para pgTAP e integraciones. |
| Verificación | Un PR con un test roto o un `audit` con severidad alta debe fallar el check obligatorio. |
| Dependencias | Protección de rama (CI-04) para que el check sea exigible. |

### CI-03 · Acciones por etiqueta mayor mutable, incluida la que recibe el token de Cloudflare

| Campo | Contenido |
|---|---|
| ID | CI-03 |
| Prioridad | Media |
| Categoría | Cadena de suministro |
| Estado | Confirmado (riesgo de configuración; no hay indicio de compromiso) |
| Archivo | `.github/workflows/deploy-cloudflare.yml`: `actions/checkout@v6`, `actions/setup-node@v7`, `cloudflare/wrangler-action@v4` |
| Evidencia | Las tres referencias usan etiquetas mayores. `wrangler-action` recibe `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`. `permissions: contents: read` limita el `GITHUB_TOKEN`. |
| Descripción | Una etiqueta mayor puede moverse a un commit distinto sin cambios en el repositorio. |
| Riesgo | Si la acción de terceros se compromete o publica una versión maliciosa, el workflow ejecutaría código con el token de despliegue de Cloudflare. No se ha verificado que `@v6`, `@v7` y `@v4` correspondan a versiones publicadas por los mantenedores. |
| Impacto | Alto en caso de compromiso (control del Worker), con probabilidad baja. Se clasifica Media por no existir evidencia de incidente. |
| Recomendación | Fijar las tres acciones a SHA completo (con comentario de versión), activar Dependabot para actualizarlas y restringir el token de Cloudflare al mínimo necesario (permiso de despliegue del Worker concreto). Verificar los permisos reales del token en el panel de Cloudflare. |
| Verificación | El workflow debe mostrar SHA fijos; Dependabot debe abrir PR al cambiar de versión. |
| Dependencias | Acceso al panel de Cloudflare para revisar el alcance del token (no verificable desde el repositorio). |

### CI-04 · Despliegue sin entorno protegido, sin aprobación y sin validación previa en PR

| Campo | Contenido |
|---|---|
| ID | CI-04 |
| Prioridad | Baja |
| Categoría | CI/CD |
| Estado | Confirmado en el repositorio; la configuración de protección de rama y de environments **no es verificable desde el repositorio** |
| Archivo | `.github/workflows/deploy-cloudflare.yml` |
| Evidencia | No se declara `environment:`. El evento es `push` a `main` y `workflow_dispatch`. `concurrency` evita despliegues simultáneos, pero no exige revisión. |
| Descripción | Cualquier push a `main` (directo o por fusión) despliega a producción. |
| Riesgo | Un cambio no revisado o accidental en `main` se publica automáticamente. No hay ventana de aprobación ni registro de quién autorizó el despliegue. |
| Impacto | Operativo: disponibilidad y exposición de una versión no validada. |
| Recomendación | Declarar `environment: production` con revisores obligatorios y proteger `main` (PR obligatorio, checks requeridos, sin push directo). Documentar el procedimiento de fusión `development` → `main`. |
| Verificación | Un push directo a `main` debe ser rechazado; el workflow debe quedar pendiente de aprobación. |
| Dependencias | Configuración en GitHub (rama y environment), fuera del repositorio. |

### CI-05 · Variables publicables gestionadas como secretos y mensaje incoherente

| Campo | Contenido |
|---|---|
| ID | CI-05 |
| Prioridad | Informativa |
| Categoría | CI/CD |
| Estado | Confirmado |
| Archivo | `.github/workflows/deploy-cloudflare.yml` (líneas 43-63) |
| Evidencia | `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` se leen de `secrets`, pero los mensajes de error dicen «repository variable». Ambas acaban incrustadas en el bundle público. |
| Descripción | No hay fuga: usar `secrets` es más restrictivo y oculta los valores en los logs. El problema es de coherencia y de diagnóstico. |
| Recomendación | Decidir un criterio: `vars` para valores publicables de build (visibles en logs, fáciles de auditar) o mantener `secrets` y corregir los mensajes. Documentar la elección. No mover `CLOUDFLARE_API_TOKEN` ni `CLOUDFLARE_ACCOUNT_ID` a `vars`. |
| Verificación | Los nombres, el tipo de almacenamiento y los mensajes coinciden con la documentación. |

### CI-06 · Sin Dependabot, CodeQL ni secret scanning en el repositorio

| Campo | Contenido |
|---|---|
| ID | CI-06 |
| Prioridad | Baja |
| Categoría | CI/CD y cadena de suministro |
| Estado | Confirmado en el repositorio; la configuración de seguridad de la cuenta **no es verificable** |
| Archivo | `.github/` |
| Evidencia | No existe `.github/dependabot.yml` ni workflow de CodeQL. `npm audit` solo se ejecuta manualmente. |
| Descripción | No hay detección continua de dependencias vulnerables ni de patrones de secretos en el código. |
| Riesgo | Una dependencia vulnerable o un secreto añadido por error puede pasar desapercibido hasta una revisión manual. |
| Impacto | Bajo con el volumen actual (28 dependencias directas, 0 vulnerabilidades), creciente con el tiempo. |
| Recomendación | Activar Dependabot (npm y GitHub Actions), CodeQL para JavaScript/TypeScript y secret scanning con push protection. Verificar antes si la cuenta ya los tiene activados a nivel de organización. |
| Verificación | Dependabot debe abrir PR de actualización; un secreto de prueba debe ser bloqueado por push protection. |
| Dependencias | Plan y configuración de la cuenta de GitHub. |

### CI-07 · El workflow no está en la rama que dispara el despliegue

| Campo | Contenido |
|---|---|
| ID | CI-07 |
| Prioridad | Media |
| Categoría | CI/CD y operación |
| Estado | Confirmado |
| Archivo | `.github/workflows/deploy-cloudflare.yml`; ramas `main` y `development` |
| Evidencia | `git ls-tree main .github/workflows/` no devuelve archivos. `git rev-list --left-right --count main...development` = `0 15`. En `main` tampoco existe `wrangler.jsonc`. |
| Descripción | El pipeline y la configuración de Cloudflare viven solo en `development`. |
| Riesgo | El despliegue automático no se ejecuta; cualquier expectativa de publicación al fusionar es incorrecta. Si se publica manualmente desde otro entorno, la versión desplegada no queda vinculada al repositorio. |
| Impacto | Medio: entrega y trazabilidad, no seguridad de datos. |
| Recomendación | Fusionar `development` en `main` con autorización explícita, revisar el diff completo (15 commits) y solo entonces validar el primer despliegue. Mientras tanto, no asumir que el Worker publicado corresponde a `development`. |
| Verificación | Tras la fusión, el workflow aparece en `main` y un `workflow_dispatch` completa el paso `wrangler deploy`. |
| Dependencias | Conviene resolver CI-03 y CI-04 antes del primer despliegue automático. |

### CF-01 · Sin cabeceras de seguridad en el hosting

| Campo | Contenido |
|---|---|
| ID | CF-01 |
| Prioridad | Media |
| Categoría | Infraestructura y seguridad del navegador |
| Estado | Confirmado en el repositorio; el comportamiento del dominio desplegado **no se verificó** |
| Archivo | `wrangler.jsonc`, `public/` |
| Evidencia | No existe `public/_headers`. `wrangler.jsonc` solo declara `assets` y `compatibility_date`. |
| Descripción | Complementa SEC-03 desde el lado del hosting: Cloudflare permite definir cabeceras con `_headers` en el directorio de assets (documentación oficial verificada el 2026-12-12). |
| Riesgo | Sin CSP ni `X-Content-Type-Options`/`frame-ancestors`, un XSS o un framing de terceros no encuentran mitigación en el navegador. |
| Impacto | Medio, condicionado a la existencia de una inyección; no se encontró XSS explotable. |
| Recomendación | Crear `public/_headers` con CSP (`default-src 'self'`, `connect-src` e `img-src` limitados a Supabase, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy`. Validar primero en modo reporte. |
| Verificación | `curl -I` a la URL publicada y a una ruta interna: las cabeceras deben aparecer también en el fallback SPA. |
| Dependencias | Requiere un despliegue real; no verificable solo con el repositorio. |

### CF-02 · Sin versiones, entornos ni rollback documentado en el Worker

| Campo | Contenido |
|---|---|
| ID | CF-02 |
| Prioridad | Baja |
| Categoría | Operación |
| Estado | Confirmado en el repositorio |
| Archivo | `wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml` |
| Evidencia | Un único Worker (`prismar-suite`) sin `env.*`, sin `observability`, sin versión registrada en el workflow y sin procedimiento de rollback. |
| Descripción | El despliegue sobrescribe la versión activa sin dejar una referencia en el repositorio. |
| Riesgo | Recuperar una versión anterior depende del panel de Cloudflare y de la memoria del operador. |
| Impacto | Operativo. |
| Recomendación | Documentar el uso de versiones/rollback de Workers, valorar `wrangler versions upload` + `wrangler versions deploy` y registrar el SHA desplegado en el resumen del run. Evaluar un entorno de staging con otro nombre de Worker. |
| Verificación | Un despliegue debe poder revertirse siguiendo la documentación, sin improvisación. |
| Dependencias | Acceso al panel de Cloudflare. |

### CF-03 · Los assets con hash se sirven con revalidación obligatoria

| Campo | Contenido |
|---|---|
| ID | CF-03 |
| Prioridad | Informativa |
| Categoría | Rendimiento y costos |
| Estado | Confirmado según la documentación de Cloudflare |
| Archivo | `wrangler.jsonc`, `public/` |
| Evidencia | Cloudflare aplica por defecto `Cache-Control: public, max-age=0, must-revalidate` y `ETag` a los assets. Los nombres de `dist/assets/` incluyen hash de contenido. |
| Descripción | Cada visita revalida el JS y el CSS aunque su contenido no cambie. |
| Recomendación | Con `public/_headers`, aplicar `Cache-Control: public, max-age=31536000, immutable` a `/assets/*` y mantener `index.html` con revalidación. No cachear respuestas de Supabase desde el Worker (no pasan por él). |
| Verificación | `curl -I` al JS publicado: `Cache-Control` de larga duración solo en `/assets/*`. |
| Impacto | Reduce solicitudes condicionales y latencia percibida; no altera la lógica ni la seguridad. |

### Resumen de la configuración verificada

| Elemento | Resultado |
|---|---|
| `wrangler.jsonc` | `name: prismar-suite`; `compatibility_date: 2026-12-12`; `assets.directory: ./dist/`; `not_found_handling: single-page-application` |
| Correspondencia con Vite | Correcta: Vite genera `dist/` con `index.html` y assets hasheados |
| Contenido de `dist/` | 5 archivos (806,2 kB): `index.html`, JS, CSS, `favicon.svg`, `icons.svg`; sin sourcemaps ni archivos del repositorio |
| Secretos en `wrangler.jsonc` | Ninguno |
| Bindings o lógica de Worker | Ninguno (solo assets) |
| Workflow | `push` a `main` + `workflow_dispatch`; `permissions: contents: read`; `concurrency` por grupo; Node 22 con caché npm; `wranglerVersion` fijado a 4.173.1 |
| Validaciones del workflow | Lint y build sí; typecheck no-op; pruebas y `npm audit` no |
| Estado del pipeline | No activo en `main` (CI-07) |
| Despliegue realizado en la auditoría | **Ninguno** |

## 21. Prioridades recomendadas

1. **Verificar el estado remoto en modo lectura.** Historial de migraciones, `public.users` y tablas de Productos, `pg_policies`, privilegios, funciones, triggers, configuración de Auth y versión de `admin-users`. No asumir que el remoto coincide con el repositorio.
2. **Poner el pipeline en condiciones antes del primer despliegue.** Resolver CI-03 (acciones a SHA), CI-04 (environment y protección de rama), CI-01 (`typecheck` real) y CI-07 (fusión a `main`), en ese orden.
3. **Añadir un CI de validación.** Workflow para PR y `development` con lint, `tsc -b`, build, `npm audit --omit=dev` y, si es viable, pgTAP e integraciones con Supabase local (CI-02, TEST-02).
4. **Endurecer el hosting.** `public/_headers` con CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` y `frame-ancestors`; cache larga para `/assets/*` (SEC-03, CF-01, CF-03).
5. **Cerrar la superficie de `admin-users`.** CORS por origen, `Cache-Control: no-store`, `Vary: Origin` y revisión del rate limiting (SEC-02, SEC-10, EDGE-01).
6. **Reproducir los privilegios SQL.** Migración o bootstrap documentado para los `GRANT` de `service_role`; alinear local y remoto (DB-01, CFG-01).
7. **Aplicar lo pendiente en Supabase con autorización explícita.** Migraciones o snippets, bootstrap del primer Admin y redespliegue de la Edge Function.
8. **Endurecer la autenticación.** Manejo global de `401`/`PGRST301`, recuperación de contraseña, evaluación de MFA para Admin/Manager y política de contraseñas (SEC-04, AUTH-02, AUTH-05).
9. **Añadir auditoría administrativa.** Tabla inmutable con actor, acción, objetivo, fecha y resultado (SEC-05).
10. **Revocar EXECUTE innecesario.** `tipo_prenda_medidas_canonical`, `enforce_last_admin` y `set_users_updated_at` (SEC-07, SEC-08).
11. **Completar la verificación visual.** Visibilidad de contraseña, foco en medidas, flujos con los tres roles y Productos en escritorio, tablet y móvil (TEST-05, UX-01, UX-02).
12. **Añadir pruebas de frontend y E2E.** Vitest + React Testing Library, Playwright y `deno check` para las Edge Functions (TEST-01, TEST-03).
13. **Activar controles de cadena de suministro.** Dependabot, CodeQL y secret scanning con push protection (CI-06).
14. **Mejorar la calidad del frontend.** Error Boundary, `strict`, tipos generados, `usersKeys` con `userId`, retiro de `public/icons.svg` (ARCH-06, ARCH-07, DB-05, FE-01, ARCH-04).
15. **Optimizar consultas y bundle.** `React.lazy`/`Suspense`, separación de vendors y paginación cuando el volumen lo justifique (ARCH-05, PERF-03).
16. **Completar el modelo de negocio pendiente.** Clientes como entidad, inventario/movimientos, comprobantes y reportes; versionar el DDL y generar tipos (EVO-01).
17. **Revisar Storage, backups, retención y respuesta a incidentes.** Antes de incorporar archivos o datos financieros (EVO-04, EVO-05).
18. **Actualizar la memoria del proyecto.** `memory-bank/active-context.md` y `progress.md` deben reflejar esta auditoría y el estado del despliegue.

## 22. Archivos y áreas revisadas

- `README.md`, `mejoras.md`, `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `.gitignore`.
- `src/App.tsx`, `src/main.tsx`, `src/lib/*`, `src/types/database.ts`, `src/vite-env.d.ts`.
- `src/components/*` (incluido el nuevo `PasswordInput.tsx`).
- `src/features/auth/*`, `src/features/tallas/*`, `src/features/empresas/*`, `src/features/tipos-prenda/*`, `src/features/users/*`.
- `src/styles/*` (incluidos los estilos del campo de contraseña).
- `supabase/config.toml`.
- `supabase/migrations/20261212000000_create_users_rbac.sql`.
- `supabase/migrations/20261213000000_create_tallas_secure.sql`.
- `supabase/migrations/20261213000100_create_empresas_secure.sql`.
- `supabase/migrations/20261213000200_create_tipos_prenda_secure.sql`.
- `supabase/schema/` (esquema consolidado) y `supabase/snippets/` (scripts manuales; estado actual en §31).
- `supabase/functions/admin-users/index.ts`, `http.ts`, `operations.ts`, `validation.ts`.
- `supabase/tests/database/*` y `supabase/tests/edge/*`.
- `.github/workflows/deploy-cloudflare.yml`, `wrangler.jsonc`, `public/` y `dist/` (artefacto real del build).
- Historial Git completo (35 commits) mediante `git log --all` con patrones de credenciales; `.gitignore` y `git check-ignore`.
- PostgreSQL local mediante consultas de solo lectura a `pg_policies`, `information_schema.role_table_grants`, `pg_proc` y `pg_class`, más `EXPLAIN` con `role = authenticated`.

No se leyó el contenido de `.env` ni de `supabase/.temp/**` (estado local con claves del stack local), ni se inspeccionó el código de `node_modules/`; las dependencias se evaluaron con `npm ls`, `npm outdated` y `npm audit`. No se modificaron políticas, migraciones, Edge Functions, configuración de Cloudflare ni datos remotos.

## 23. Conclusión

El estado local es razonablemente sólido para el alcance actual: RBAC, RLS, catálogos normalizados, Productos, Edge Function y pruebas de base de datos están implementados y verificados en local. **No se confirmó ninguna vulnerabilidad crítica o alta explotable en local.** Las políticas RLS, los privilegios de tabla y el estado de las funciones se verificaron directamente contra el PostgreSQL local, y el bundle y el historial Git no contienen credenciales.

Sin embargo, el sistema **no puede considerarse auditado en su totalidad** ni desplegado con garantías:

1. El proyecto remoto de Supabase no se verificó: migraciones aplicadas, políticas efectivas, privilegios manuales y versión desplegada de `admin-users` siguen siendo desconocidos.
2. El pipeline de despliegue no está en `main`, su paso de TypeScript no valida nada, no ejecuta pruebas ni `npm audit` y no hay validación en pull requests.
3. El hosting no aplica cabeceras de seguridad y no hay estrategia de versiones o rollback documentada.
4. Persisten debilidades de endurecimiento, sesión, auditoría y CORS.

El orden recomendado es: verificar el estado remoto en modo lectura, poner el pipeline en condiciones (acciones a SHA, environment, CI de validación), endurecer el hosting y después abordar sesión y auditoría administrativa.

## 24. Módulo Productos (implementación local, 2026-12-12)

Sección anexa a la auditoría. Documenta lo implementado, lo comprobado y lo que queda pendiente. **No sustituye una auditoría de seguridad independiente.**

### 24.1 Implementación

| Área | Archivos |
|---|---|
| Base de datos | `supabase/migrations/20261213000300_create_productos_secure.sql` (tablas, FKs, checks, índices, triggers, constraint triggers diferidos, RPC, RLS y privilegios) |
| Tipos | `src/types/database.ts` (`productos`, `producto_variantes`, relaciones y RPC) |
| API y hooks | `src/features/productos/productos-api.ts`, `productos-schema.ts`, `use-productos.ts` |
| Interfaz | `ProductosPage.tsx`, `ProductoRow.tsx`, `ProductoVariantesDetail.tsx`, `ProductoFormModal.tsx`, `ProductoSelectModal.tsx`, `TallasSelectModal.tsx`, `ProductoEstadoModal.tsx`, `ProductoDeleteModal.tsx` |
| Estilos | `src/styles/productos.css`; modificadores en `overlays.css` (`modal--wide`) |
| Integración | `src/App.tsx` (ruta protegida), `src/main.tsx` (import de estilos), `src/lib/currency.ts` (CLP) |
| Pruebas | `supabase/tests/database/08_productos.test.sql`, `supabase/tests/edge/productos-rls.local.mjs`, script `test:productos:local` |

### 24.2 Modelo y garantías comprobadas

- `public.productos`: nombre único y canónico, tipo de prenda y empresa opcionales con `ON DELETE RESTRICT`, `activo` para desactivar/reactivar.
- `public.producto_variantes`: `UNIQUE (producto_id, talla_id)`, `ON DELETE CASCADE` desde el producto y `ON DELETE RESTRICT` desde la talla, precio `numeric(12,0) >= 0` y stock `NULL` o `>= 0`.
- Constraint triggers `DEFERRABLE INITIALLY DEFERRED`: un producto existente no puede quedar sin variantes (probado con `SET CONSTRAINTS ALL IMMEDIATE`) y el borrado en cascada no los bloquea.
- `updated_at` automático en ambas tablas; modificar precio o stock refresca también el producto (`clock_timestamp()`).
- RPC `create_producto_with_variantes` y `update_producto_with_variantes`: `SECURITY INVOKER`, `search_path = ''`, validación de rol, payload validado y sin SQL dinámico.
- RLS: SELECT/INSERT/UPDATE para Admin y Manager; DELETE solo Admin. Manager no puede eliminar variantes ni por RPC ni por REST.

### 24.3 Hallazgos nuevos

| ID | Prioridad | Estado | Descripción |
|---|---|---|---|
| PROD-01 | Informativa | Abierto por diseño | `authenticated` conserva el privilegio SQL `DELETE` sobre productos y variantes; el control efectivo es la política RLS exclusiva de Admin. Documentado en README. |
| PROD-02 | Baja | Corregido en la implementación | Los modales de selección se apilan sobre el formulario y comparten el listener de Escape global del componente `Modal`; el formulario ignora su propio cierre mientras hay un selector abierto. |
| PROD-03 | Baja | Corregido en la implementación | El clic exterior del detalle expandido ignora los portales (`role="menu"`, `role="dialog"`) para no cerrar el detalle al usar el menú de tres puntos o un modal. |
| PROD-04 | Media | Pendiente | Sin pruebas de frontend (Vitest/RTL) ni E2E; la verificación visual en navegador del módulo Productos no se realizó. |
| PROD-05 | Baja | Abierto | El listado carga todos los productos y variantes sin paginación, igual que los catálogos actuales. Revisar cuando el volumen crezca. |
| PROD-06 | Baja | Abierto | El bundle creció a 779,45 kB (gzip 220,06 kB) por el nuevo módulo; sigue sin code splitting. |
| PROD-07 | Informativa | Abierto por diseño | El stock es informativo por talla: no hay movimientos, reservas ni descuentos automáticos. |
| PROD-08 | Informativa | Abierto por diseño | Los constraint triggers usan funciones `SECURITY INVOKER`; el invariante se evalúa con la RLS del solicitante. Cubierto por pruebas pgTAP con los tres roles. |
| PROD-09 | Alta | **Aplicado según contexto; verificación remota pendiente** | Según el contexto del proyecto, todas las migraciones y funciones están aplicadas en la base de datos; no se inspeccionó ni modificó el proyecto remoto desde este entorno. El esquema final está en `supabase/schema/`. |
| PROD-10 | Baja | Abierto | No existe papelera ni deshacer para la eliminación definitiva de Admin; la confirmación advierte el borrado en cascada. |

### 24.4 Pruebas realizadas (local)

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (2540 módulos; JS 779,45 kB; CSS 30,86 kB) |
| `npm run test:db` | 316/316 PASS (incluye 78 nuevas de Productos) |
| `npm run test:functions:local` | 41/41 PASS |
| `npm run test:catalogs:local` | 37/37 PASS |
| `npm run test:productos:local` | 37/37 PASS |
| `npm audit` | 0 vulnerabilidades (269 dependencias) |
| Revisión visual en navegador | **No realizada** |

Notas de ejecución:

- Las integraciones HTTP comparten la cuenta local `rbac-local-admin@prismar.test` y cada script le asigna una contraseña temporal; deben ejecutarse **en secuencia**, no en paralelo.
- Para ejecutar las integraciones se exportan `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` del stack local. No se imprimieron claves.
- El runtime de Edge Functions estaba detenido; se inició el contenedor local para ejecutar `test:functions:local`.

### 24.5 Pendientes

1. Revisión visual del módulo (escritorio, tablet y móvil) con cuentas Admin y Manager.
2. Aplicar la migración en el proyecto remoto con autorización explícita y verificar políticas y privilegios efectivos.
3. Añadir pruebas de frontend/E2E y un pipeline de CI que ejecute las comprobaciones.
4. Evaluar paginación o búsqueda server-side cuando el catálogo de productos crezca.

## 25. Correcciones de responsive, modales y límite de medidas (2026-12-12)

Intervención focalizada sobre Productos, Tipos de prenda y el componente compartido de modales. No se rediseñaron módulos, no se alteraron permisos, relaciones ni datos.

### 25.1 Cambios aplicados

| Área | Cambio | Archivos |
|---|---|---|
| Listado de Productos | Se retiró la empresa repetida en cada fila (sigue como encabezado de cada agrupación) y se compactaron las medidas a 10,5 px con ajuste de línea; la grilla pasa de 4 a 3 columnas en escritorio y a 2 áreas en móvil | `ProductoRow.tsx`, `ProductosPage.tsx`, `styles/productos.css` |
| Modales | Se corrigió el recorrido vertical real de los formularios largos | `styles/overlays.css` |
| Tipos de prenda | Máximo de 10 medidas en interfaz, Zod y PostgreSQL | `TipoPrendaFormModal.tsx`, `tipo-prenda-schema.ts`, `tipos-prenda-api.ts`, `styles/tipos-prenda.css`, `20261213000400_limit_tipo_prenda_medidas.sql` |
| Pruebas | 12 aserciones pgTAP y 5 comprobaciones HTTP nuevas del límite | `09_tipo_prenda_medidas_limit.test.sql`, `catalogs-rls.local.mjs` |

### 25.2 Causa real del scroll y solución

- **Causa:** `.overlay` centraba el modal con `align-items: center` y el `.modal` no tenía altura máxima. Cuando el contenido superaba el viewport, el modal crecía fuera del contenedor; la parte superior quedaba por encima del origen del scroll y era inaccesible. El `overflow-y: auto` del overlay no podía recuperar esa zona.
- **Solución:** el modal ahora es una columna flexible limitada a `calc(100dvh - 2 × gap)` (con `100vh` como respaldo), con `margin-block: auto` para centrarse cuando cabe. Solo `.modal__body` desplaza (`overflow-y: auto`, `min-height: 0`, `overscroll-behavior: contain`); encabezado y pie permanecen visibles. No se modificó `Modal.tsx` ni el JS de foco, Escape, portales o bloqueo del scroll de fondo.
- **Alcance:** afecta a todos los modales que usan el componente compartido; los modales cortos y las confirmaciones conservan su apariencia.

### 25.3 Límite de 10 medidas

- Interfaz: al alcanzar 10 se deshabilita «Agregar medida», se muestra `10/10` y un aviso con `aria-live`; no se recorta el array.
- Zod: `TIPO_PRENDA_MEDIDAS_MAX = 10` y `.max(10, …)` manteniendo normalización y detección de duplicados.
- PostgreSQL: `tipo_prenda_medidas_max_check` (`jsonb_array_length(medidas) <= 10`) y `normalize_tipo_prenda_medidas()` reforzada para devolver `23514` con mensaje claro. La restricción se cumple aunque el trigger no se ejecute.
- Migración `20261213000400_limit_tipo_prenda_medidas.sql`: verifica antes de aplicar que ningún registro supere el límite y aborta sin truncar si lo hubiera. **Aplicada solo en local**, con 0 registros en `public.tipo_prenda` al momento de aplicarla.

| Cantidad | Resultado |
|---|---|
| 0 | Permitido (`[]`) |
| 1 | Permitido |
| 9 | Permitido |
| 10 | Permitido y normalizado |
| 11 | Rechazado con `23514` (trigger y CHECK) |

### 25.4 Pruebas

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (2540 módulos; JS 779,49 kB; CSS 31,10 kB) |
| `npm run test:db` | **328/328 PASS** (9 archivos) |
| `npm run test:catalogs:local` | **42/42 PASS** |
| `npm run test:productos:local` | 37/37 PASS |
| `npm run test:functions:local` | 41/41 PASS |
| Revisión visual en navegador | **No realizada** (sin navegador disponible) |

### 25.5 Hallazgos y pendientes

| ID | Prioridad | Estado | Descripción |
|---|---|---|---|
| MODAL-01 | Media | Corregido en repositorio | Scroll del modal con recorrido menor al contenido por centrado flex sin límite de altura. Solución verificada por CSS/estructura; falta prueba visual real. |
| RESP-01 | Baja | Corregido en repositorio | Superposición de filas de Productos en resoluciones intermedias por la columna de empresa y las medidas. |
| LIM-01 | Baja | Corregido en repositorio y local | Límite de 10 medidas solo en frontend; ahora también en Zod y PostgreSQL. |
| LIM-02 | Alta | **Aplicado según contexto; verificación remota pendiente** | La migración del límite está aplicada según el contexto del proyecto (incluida en `supabase/schema/04_tipo_prenda.sql`). El preflight abortará sin cambios si existen tipos de prenda con más de 10 medidas. |

1. Revisar visualmente los modales largos (Tipos de prenda con 10 medidas y Productos con muchas variantes) en escritorio, tablet y móvil.
2. Revisar y aplicar `20261213000400_limit_tipo_prenda_medidas.sql` en el SQL Editor remoto con autorización explícita, después de comprobar los datos existentes.

## 26.5 Modulo Pedidos (implementacion local, 2026-12-13)

### 26.5.1 Alcance implementado

- Tablas `public.pedidos` y `public.pedido_items` en `supabase/migrations/20261213000500_create_pedidos_secure.sql`, aplicadas **solo en local**.
- `numero_pedido bigint GENERATED ALWAYS AS IDENTITY (START 100001, INCREMENT 1, MINVALUE 100001, NO CYCLE)`, unico, no nulo e inmutable. Sin `MAX()+1`, sin `setval` y sin reinicios.
- Copias historicas independientes del catalogo (sin FK a productos, variantes, tallas, tipo de prenda ni empresas) y `ON DELETE CASCADE` desde el pedido.
- RPC `create_pedido_with_items`, `update_pedido_with_items`, `set_pedido_activo` y `delete_pedido` (`SECURITY DEFINER`, `search_path = ''`, rol explicito). `authenticated` solo conserva `SELECT`; las escrituras directas devuelven `42501`.
- RPC de lectura `list_pedidos` (busqueda, categoria, orden, paginacion y `SUM` agregado) y `pedidos_resumen`.
- Triggers de normalizacion, fechas, proteccion del numero, bloqueo de pedidos entregados e invariantes diferidos.
- UI `/pedidos`: listado responsive, busqueda con debounce, cuatro filtros con contadores, paginacion de 25, modal de alta/edicion, selector de productos/variantes, medidas dinamicas, total, entrega, desactivar/reactivar y eliminar solo Admin. «Ver pedido» aparece deshabilitado.
- Fecha de Santiago con `Intl.DateTimeFormat` + `date-fns`; telefono E.164 con `libphonenumber-js`.

### 26.5.2 Hallazgos y pendientes

| ID | Prioridad | Estado | Descripcion |
|---|---|---|---|
| PED-01 | Alta | **Aplicado según contexto; verificación remota pendiente** | Las migraciones de Pedidos están aplicadas en la base de datos según el contexto del proyecto; no se re-verificó el remoto desde este entorno. El estado final está consolidado en `supabase/schema/07_pedidos.sql`, `08_pedido_items.sql`, `10_pagos.sql`, `11_notas.sql` y `12_rpc_pedidos_pagos.sql`. |
| PED-02 | Media | Por verificar | El listado `/pedidos` se reviso visualmente en 1440, 768 y 390 px con una sesion local temporal. El modal de alta/edicion no se capturo y no hay pruebas E2E ni de frontend. |
| PED-03 | Media | Implementado, con coste | El bundle paso de 779,60 kB a 997,75 kB (gzip 220,21 a 272,56 kB), principalmente por `libphonenumber-js`. No hay code splitting. Tras los ajustes de 26.6 quedó en 998,20 kB (gzip 272,62 kB). |
| PED-04 | Baja | Implementado | La busqueda textual usa `ILIKE` con comodines escapados y sin indice trigram. Es aceptable para el volumen actual; medir antes de anadir `pg_trgm`. |
| PED-05 | Informativa | Esperado | La secuencia avanza aunque una transaccion falle o un pedido se elimine. Los huecos son intencionales y no se corrigen. |
| PED-06 | Media | **Implementado** (2026-12-15) | Existe la vista de detalle `/pedido/:id` con «Ver pedido» habilitado en el listado; ver §29. |
| PED-07 | Informativa | Implementado | `SECURITY DEFINER` se uso unicamente para que las lineas se gestionen por operaciones controladas; las funciones validan rol, usan `search_path = ''` y no conceden EXECUTE a `anon` ni a `PUBLIC`. |
| PED-08 | Baja | Fuera del alcance | No hay tabla de clientes independiente ni historial de clientes; el nombre y el telefono viven en el pedido. |
| PED-09 | Informativa | Implementado | No se descuenta stock ni se generan movimientos de inventario: el total es `SUM(precio × cantidad)` desde la migración `20261213000700`. |

### 26.5.3 Verificaciones ejecutadas (2026-12-13)

Las cifras de esta tabla corresponden a la implementación inicial de Pedidos. Tras los ajustes de la sección 26.6, la suite quedó en **494/494 pgTAP** y **67/67** comprobaciones HTTP (ver 26.6.3).

| Verificacion | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (3492 modulos; JS 997,75 kB; CSS 39,80 kB) |
| `npm run test:db` | **479/479 PASS** (10 archivos) |
| `npm run test:pedidos:local` | **62/62 PASS** |
| `npm run test:productos:local` | 37/37 PASS |
| `npm run test:catalogs:local` | 42/42 PASS |
| `npm run test:functions:local` | 41/41 PASS |
| `npm audit` | 0 vulnerabilidades (398 dependencias) |
| `supabase db reset --local` | Aplico las 7 migraciones; solo local |
| Revision visual | Login y listado `/pedidos` en 1440, 768 y 390 px; modal no capturado |
| Operaciones remotas | **Ninguna** |

### 26.5.4 Pruebas recomendadas antes de produccion

1. Aplicar la migracion en el proyecto remoto con autorizacion y verificar RLS/privilegios con cuentas Admin, Manager y User reales.
2. Probar el modal de alta/edicion en escritorio y movil, incluida la captura del telefono, las medidas y la entrega.
3. Validar la busqueda y la paginacion con un volumen realista de pedidos.
4. Medir el impacto del bundle antes de decidir code splitting.

## 26.6 Ajustes de Pedidos: skeleton, filtros, medidas y nombre (2026-12-13)

### 26.6.1 Cambios aplicados

- El skeleton del listado de Pedidos replica el patrón de Productos (grupos con título de 26% × 12 px y filas de 34 px, `gap` y `padding` de `var(--sp-4)`). El skeleton interno del modal no se tocó.
- El selector de filtros segmentado se sustituyó por el mismo patrón de Productos: `label` + `select.select.toolbar__filter`, con las cuatro categorías y sus contadores en la etiqueta. Cambiar de categoría reinicia la página; la búsqueda mantiene el debounce de 300 ms.
- Se eliminó el control «Prenda completa» de los modales Nuevo Pedido y Editar Pedido. «Pedido entregado» permanece habilitado y, al guardar con la casilla marcada, el formulario transforma todas las líneas a `completo: true` antes del payload. La RPC no cambia y sigue rechazando entregas con líneas incompletas.
- La sección de medidas personalizadas de cada línea es desplegable: empieza contraída, usa un botón `type="button"` con `aria-expanded`/`aria-controls`, funciona con teclado y conserva los valores porque los inputs permanecen montados.
- Se permiten valores vacíos en medidas (`{}` y `{"LARGO":"","CADERAS":""}`) en Zod, en el payload y en PostgreSQL, manteniendo claves UPPERCASE, unicidad, máximo 10 y límites de longitud.
- El nombre del cliente se normaliza a MAYÚSCULAS en la interfaz mientras se escribe, en Zod, en la API y en PostgreSQL. La migración también rellena los históricos en minúsculas.
- Migración nueva: `supabase/migrations/20261213000600_pedidos_medidas_vacias_nombre_uppercase.sql`. Su equivalente histórico se consolidó en `supabase/schema/07_pedidos.sql` y `08_pedido_items.sql`; el snippet manual se eliminó el 2026-12-16.

### 26.6.2 Decisiones

- La transformación de líneas a `completo: true` vive exclusivamente en el envío de los formularios; no se añadió a las RPC ni a PostgreSQL para no alterar otras operaciones y dejar la futura vista «Ver pedido» con su propia lógica.
- La normalización del nombre usa una única función compartida en `pedido-utils.ts` y se aplica también en la capa API, además del trigger y el `CHECK` de PostgreSQL.
- No se modificó `/productos`, ni RLS, ni privilegios, ni numeración, ni la zona `America/Santiago`, ni las reglas de desactivación/eliminación.

### 26.6.3 Verificaciones ejecutadas (2026-12-13, solo local)

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (JS 998,20 kB, gzip 272,62 kB; CSS 38,94 kB, gzip 7,42 kB) |
| `npm run test:db` | **494/494 PASS** (10 archivos); `10_pedidos.test.sql`: 166 aserciones |
| `npm run test:pedidos:local` | **67/67 PASS** |
| `npx supabase migration up` | Aplicó `20261213000600` en local |
| Snippet manual | Ejecutado **dos veces** con `ON_ERROR_STOP=1`: OK e idempotente |
| `supabase db reset --local` | **No ejecutado**: el seed está deshabilitado y el reset borraría los usuarios locales de prueba |
| Revisión visual | Fixture con el CSS real capturado a 1440, 768 y 390 px (skeleton, selector, medidas y resumen); app autenticada pendiente |
| Operaciones remotas | **Ninguna** |

### 26.6.4 Pendientes

1. Capturar la app autenticada en navegador en 1440, 768 y 390 px; el fixture ya validó el CSS de skeleton, selector y contenido del modal, incluidas las medidas contraídas/desplegadas y el nombre en mayúsculas.
2. Revisar y aplicar la migración `20261213000600` o el snippet en el proyecto remoto con autorización expresa.
3. Volver a ejecutar `npx supabase db reset --local` en un entorno desechable para validar el arranque desde cero sin perder las cuentas locales actuales.
4. ~~Implementar la futura vista «Ver pedido» con su propia gestión de estados por línea.~~ **Implementado el 2026-12-15** (ver §29).
## 26.7 Cantidad por línea y orden del selector de productos (2026-12-13)

### 26.7.1 Alcance implementado

- Columna `public.pedido_items.cantidad INTEGER NOT NULL DEFAULT 1` con `CHECK (pedido_items_cantidad_check: cantidad >= 1)`. Los registros históricos se rellenan con `1`, por lo que sus importes no cambian.
- Migración incremental `supabase/migrations/20261213000700_pedido_items_cantidad.sql`, consolidada junto con su equivalente histórico en `supabase/schema/08_pedido_items.sql` y `supabase/schema/12_rpc_pedidos_pagos.sql`. No modifica identificadores, precios, medidas, fechas ni estados.
- `pedido_items_payload(jsonb, boolean)` acepta `cantidad` opcional: si falta, la creación usa `1` y la edición conserva el valor actual. Si se envía, debe ser un número JSON entero entre `1` y `2147483647`; se rechazan `0`, negativos, decimales, texto y `null`.
- `create_pedido_with_items` y `update_pedido_with_items` insertan y actualizan `cantidad` por línea. Cada línea repetida del mismo producto se guarda como un registro independiente; no hay `upsert` ni deduplicación por `producto_id`.
- `list_pedidos` devuelve `total = SUM(precio × cantidad)`. La tabla `/pedidos` no cambió su diseño, columnas, filtros, búsqueda, paginación ni acciones: solo muestra el total recalculado.
- Formulario: `cantidad` en Zod (entero entre 1 y el máximo de `INTEGER`), en React Hook Form como texto y en el payload como número. Campo `CANTIDAD` inmediatamente a la derecha de `Precio de la línea`, con `type="number"`, `min="1"`, `step="1"`; en móvil ambos campos permanecen en la misma fila.
- Aviso de duplicados: mensaje pequeño en rojo junto al listado cuando hay dos líneas con el mismo `producto_id`. Es informativo, no bloquea el guardado, no incrementa cantidades y desaparece al eliminar las repeticiones.
- Selector «Agregar producto al pedido»: se reutiliza el orden de `/productos` (catálogo de Empresas ordenado por `"order"`, luego la posición del producto en el listado y, dentro del grupo, el orden de las tallas). Los productos sin empresa quedan al final. No se añadieron consultas por producto ni se alteró la presentación del modal.

### 26.7.2 Decisiones

- El precio guardado sigue siendo el precio unitario de la línea; el subtotal no se persiste y se calcula como `precio × cantidad` en el formulario y en `list_pedidos`.
- `cantidad` es una copia histórica de la línea, igual que el precio y las medidas. No se agregó una FK ni una restricción `UNIQUE (pedido_id, producto_id)`.
- Los clientes antiguos que omitan `cantidad` siguen funcionando: las altas usan `1` y las líneas existentes conservan su cantidad al editarse.
- No se modificaron RLS, privilegios, autenticación, secuencias ni el catálogo de Productos.

### 26.7.3 Verificaciones

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (JS 1.002,24 kB, gzip 273,99 kB; CSS 41,52 kB, gzip 7,81 kB) |
| `npm run test:db` | **513/513 PASS** (10 archivos); `10_pedidos.test.sql`: 185 aserciones |
| `npm run test:pedidos:local` | **72/72 PASS** (incluye cantidad inicial, líneas repetidas, edición y totales) |
| `npx supabase migration up` | Aplicó `20261213000700` en local |
| Snippet manual | Ejecutado **dos veces** contra el stack local con `ON_ERROR_STOP=1`: OK e idempotente |
| Revisión visual | Pendiente de captura autenticada en 1440/768/390 px |
| Operaciones remotas | **Ninguna** |



## 26.8 Impresión térmica de pedidos MPT-II (2026-12-14)

### 26.8.1 Alcance implementado

- Opción «Imprimir pedido» en el menú de acciones de `/pedidos` y modal `PedidoImpresionModal`. No se modificó el resto del listado ni sus consultas, filtros, orden, paginación o acciones.
- Modelo único del ticket (`src/features/pedidos/impresion/ticket-model.ts`) consumido por la vista previa (`PedidoTicketPreview.tsx`) y por la serialización ESC/POS (`escpos.ts`). El encabezado gráfico (`encabezado.ts`) genera el canvas de 384 × 84 y su raster monocromo una sola vez por apertura.
- Transportes separados en `transporte.ts`: Web Serial (SPP, 9600 baudios, bloques de 256 bytes con 30 ms) en Windows y Web Bluetooth (BLE, servicio `000018f0-0000-1000-8000-00805f9b34fb`, bloques de 20 bytes con 25 ms) en Android. La característica de escritura se descubre con `getCharacteristics()` sin UUID fija.
- CP850 con mapa explícito (`cp850.ts`), comandos QR nativos, total oficial del listado y exclusión de medidas, abonos y saldos. Los pedidos históricos sin `cantidad` se muestran como 1 unidad.
- Desconexión en `finally` después de imprimir, al cerrar el modal y ante errores; bloqueo de operaciones simultáneas y mensaje explícito de que la API no garantiza la salida física del papel.
- Dependencia nueva: `qrcode-generator@1.5.2` (MIT, sin dependencias) solo para el QR de la vista previa.

### 26.8.2 Decisiones

- Windows usa Web Serial/SPP y Android usa Web Bluetooth/BLE por las pruebas físicas del informe; no se intenta el transporte alternativo en cada plataforma.
- No se agregó backend, tabla, RPC, cola de impresión, persistencia de permisos ni registro de impresiones.
- La vista previa no es una maqueta: usa el mismo modelo que el flujo ESC/POS. El tamaño de módulo del QR (6) y el nivel de corrección M son parámetros únicos para ambos.

### 26.8.3 Verificaciones

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (JS 1.038,68 kB, gzip 288,02 kB; CSS 43,94 kB, gzip 8,21 kB) |
| Modelo y ESC/POS (Node con esbuild, archivos temporales) | Líneas ≤ 32 columnas; CP850 `É=0x90`, `Ñ=0xA5`, `Ó=0xE0`, `Ü=0x9A`; inicio `1B 40 1B 74 02`; QR con la URL exacta; fin `1B 64 04` |
| Vista previa | Fixture con el CSS compilado a 1440, 768, 500, 390 y 320 px; sin desbordes y separadores en una sola línea |
| Prueba física | No ejecutada durante la implementación; **realizada después (2026-12-14)**: Google Chrome funcionando en laptop Windows, laptop Windows 10 (tras actualizar Chrome), tablet Android y teléfono Android; entorno Apple probado (Chrome, Safari y Brave) incompatible; Edge, Firefox y otros dispositivos no probados |
| Pruebas pgTAP / HTTP | No aplica: no se modificó base de datos ni backend |

### 26.8.4 Pendientes y limitaciones

- Hardware: confirmar en la MPT-II real los caracteres españoles, el QR, el encabezado, las alineaciones y el cierre de puerto/GATT; verificar que el otro host pueda conectarse después de imprimir.
- El informe de pruebas no incluía el HTML de referencia ni el tamaño de módulo exacto; se fijó 6 (198 de 384 puntos) porque cabe en el ancho y coincide con la vista previa. Validar en hardware.
- La impresora admite un host activo a la vez; no hay reconexión automática ni almacenamiento de dispositivos.
- El QR agrega ~14 kB gzip al bundle, que no tiene code splitting.

## 26. Historial de auditorías y cambios

### 26.1 Registro

| Fecha | Revisión | Base revisada | Alcance | Resultado |
|---|---|---|---|---|
| 2026-12-12 | Auditoría 1 · Seguridad y calidad | `8c0f6dd` (`development`) | Código, migraciones, RLS, Edge Function, dependencias y documentación | 85 hallazgos registrados; 9 resueltos |
| 2026-12-12 | Auditoría 2 · Productos y verificación local | `5b2090c` + Productos sin commit | Añade Productos, 328 aserciones pgTAP y tres integraciones HTTP | Sin vulnerabilidades nuevas; verificación remota pendiente |
| 2026-12-12 | Auditoría 3 · Integral (seguridad, arquitectura, calidad y despliegue) | `602de92` (`development`) | Añade Cloudflare Workers, GitHub Actions, bundle, historial Git y consultas SQL de solo lectura | **11 hallazgos nuevos**; TEST-02 y EVO-03 parcialmente resueltos; sin hallazgos críticos ni altos nuevos |

### 26.2 Cambios de estado en esta revisión

| ID | Estado anterior | Estado actual | Evidencia |
|---|---|---|---|
| TEST-02 | Pendiente | **Parcialmente resuelto** | Workflow de despliegue con lint y build; sin pruebas, `npm audit` ni CI de PR |
| EVO-03 | Pendiente | **Resuelto en repositorio** | `wrangler.jsonc` + `.github/workflows/deploy-cloudflare.yml`; sin verificación en producción |
| TEST-04 | Pendiente | Pendiente, con alcance precisado | `tipo_prenda` se usa en la integración solo para el límite de 10 medidas |
| SEC-03 | Pendiente | Pendiente, con mecanismo identificado | Cloudflare procesa `_headers`; el archivo no existe |
| DB-09 / PERF-06 | Pendiente / Informativa | Comportamiento verificado | `EXPLAIN` local: `Filter` con RLS, `One-Time Filter` sin RLS |
| ARCH-04 / ARCH-05 | Pendiente | Pendiente, cifras actualizadas | Sin referencias en `src/`; bundle 779,60 kB |
| CFG-01 / DB-01 | Pendiente | Pendiente, verificado en local | `service_role` conserva `DELETE` en local; remoto sin verificar |

### 26.3 Elementos que no vuelven a registrarse como nuevos

- RLS permisiva en `tallas` (RES-01), unicidad sensible a mayúsculas (RES-02) y ausencia de DDL de `empresas` (RES-03): siguen resueltos en repositorio y local.
- Control de visibilidad de contraseñas (RES-06, UX-01, A11Y-01): implementado; falta prueba visual.
- Ausencia de `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` y `window.open`: revalidado en esta auditoría.

### 26.4 Cómo mantener este registro

1. Ejecutar cada auditoría sobre un commit identificable y anotarlo.
2. Añadir hallazgos con evidencia verificable y no reabrir los resueltos sin evidencia de regresión.
3. Al corregir, indicar fecha, archivo y prueba que lo demuestra; no marcar como resuelto solo por haber editado el archivo.
4. Mantener `README.md` coherente con el estado real de despliegue y de verificación remota.

## 27. Auditoría técnica integral 2026-12-14 (Cuentas Bancarias, Pagos, impresión térmica y verificación local)

### 27.1 Metadatos

| Dato | Valor |
|---|---|
| Fecha | 2026-12-14 |
| Rama / commit | `development` · `37d1262` (seguimiento de `origin/development`); árbol limpio |
| `main` | `848e82e` (2026-12-11), **30 commits por detrás**; sin `.github/workflows/` ni `wrangler.jsonc` |
| Alcance | Código, migraciones, snippets, Edge Function, pruebas, dependencias, bundle, PostgreSQL local (solo lectura), documentación |
| Remoto | **No verificado**; sin operaciones en Supabase ni Cloudflare |
| Informe | [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) (nuevo) |
| Archivos funcionales modificados | **Ninguno** |

### 27.2 Resumen

- **0 hallazgos críticos, 0 altos nuevos.** 13 hallazgos nuevos: 10 de prioridad baja y 3 informativos.
- Se actualizan evidencias de SEC-07 (confirmado HTTP 200 anónimo) y SEC-08 (28 funciones de trigger adicionales con EXECUTE para `authenticated`), y se actualizan cifras/estado de ARCH-04, ARCH-05, ARCH-07, PROD-01, PROD-05, PED-03, UX-06, EVO-02, DB-11, CI-07.
- Verificación local completa y en verde: lint, `tsc -b`, build, `npm audit` (0), 684/684 pgTAP, 41/41 `admin-users`, 42/42 catálogos, 37/37 Productos, 72/72 Pedidos, 54/54 Cuentas y Pagos.
- SQL local: 34 políticas RLS sin `USING(true)`, 10 tablas con RLS, `anon` sin privilegios de tabla, 33 triggers, 34 índices, 3 funciones con `PUBLIC`/`anon`, 28 triggers con `authenticated`.
- Bundle: JS 1.069,61 kB (gzip 294,89 kB) y CSS 47,82 kB (gzip 8,70 kB), chunk único; sin secretos.

### 27.3 Nuevos hallazgos

#### Seguridad, base de datos y validación

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación | Validación |
|---|---|---|---|---|---|---|---|
| SEC-12 | Informativa | Confirmado; no explotable hoy | El trigger `guard_pedido_items_entregado` permite `DELETE` de líneas si el GUC de sesión `prismar.autoriza_borrado_pedido = 'on'`; `delete_pedido` lo activa antes de borrar el pedido | `20261213000500_create_pedidos_secure.sql` (`guard_pedido_items_entregado`, `delete_pedido`); `authenticated` solo tiene `SELECT` en `pedido_items` y PostgREST no expone `set_config` | Nulo con los privilegios actuales; fragilidad si se concede `DELETE` en el futuro | Documentar el GUC; si se concede `DELETE`, usar una comprobación más fuerte | Como admin/manager, `DELETE` directo en `pedido_items` de pedido entregado → `42501` |
| DB-12 | Baja (P2 de eficiencia) | Confirmado | Los constraint triggers diferidos de Pedidos son `FOR EACH ROW` y re-ejecutan agregados completos (`pedidos_integridad`, `pedido_items_integridad`, `pagos_integridad`, `pedido_items_pagos_integridad`); `touch_pedido_from_item` actualiza `pedidos.updated_at` por línea y encola `pedidos_integridad` | `20261213000500_...sql`, `20261214000000_...sql`; `pg_trigger` (`tgdeferrable=t`, `tginitdeferred=t`, `FOR EACH ROW`) | Trabajo potencial O(N²) al guardar pedidos con muchas líneas (máx. 200); despreciable en pedidos típicos | Medir con 100–200 líneas; si es relevante, triggers por sentencia con tablas de transición o comprobación única por pedido | Medición local y suite Pedidos/Pagos en verde |
| DB-13 | Baja | Confirmado | Comentario de la migración de Pedidos afirma que Manager conserva DELETE sobre `pedido_items`, pero el privilegio está revocado (`authenticated: SELECT`) | `20261213000500_create_pedidos_secure.sql` sección «RLS y privilegios»; `information_schema.role_table_grants` | Inconsistencia documental que puede inducir a error | Corregir el comentario (sin alterar privilegios) | Revisión documental; privilegios sin cambios |
| DB-14 | Informativa | Confirmado | `pagos.created_by/updated_by` usan `ON DELETE SET NULL`; al eliminar la cuenta de usuario se pierde la atribución. Al eliminar físicamente un pago tampoco se conserva rastro de su autor | `20261214000000_create_cuentas_bancarias_pagos.sql`, `20261214000100_eliminar_anulacion_pagos.sql`; `PRODUCT.md` §10 | Se conserva el pago pero no quién lo operó | Snapshot textual del autor o auditoría inmutable (SEC-05) | Eliminar usuario de prueba con pagos y comprobar historial |
| VAL-07 | Baja | Confirmado en DB local | `producto_variantes_payload` no exige `jsonb_typeof = 'number'` para `stock`/`precio`; la cadena JSON `"5"`/`"1000"` se acepta tras el cast; los decimales sí se rechazan (`22P02`) | `20261213000300_create_productos_secure.sql` (`(v_item ->> 'stock')::integer`, `(v_item ->> 'precio')::numeric`); prueba en PostgreSQL local | Solo alcanzable por RPC directa; sin efecto práctico en la UI | Exigir tipo número (o null en stock) antes del cast y añadir aserción pgTAP | RPC con `precio: "1000"` → `22023` |

#### Eficiencia, funcionamiento y mantenibilidad

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación | Validación |
|---|---|---|---|---|---|---|---|
| PERF-07 | Baja (P2) | Confirmado | `invalidateQueries(pedidosKeys.all(userId))` al guardar una edición refetchea el listado, el detalle (2 consultas) y los pagos del modal que se está cerrando | `src/features/pedidos/use-pedidos.ts`, `PedidosPage.tsx` (`handleSave`), `PedidoFormModal.tsx` (`usePedidoDetalleQuery`, `usePagosPedidoQuery`) | 3 lecturas evitables por edición guardada | Invalidar solo `list` (y `resumen` si se usa) o cerrar el modal antes de invalidar | Panel de red al guardar edición: 5 → 2 solicitudes |
| PERF-08 | Baja (P2) | Confirmado | El modal de pedido descarga productos, variantes, tallas, tipos, empresas y cuentas al montar, aunque no se abra el selector | `src/features/pedidos/PedidoFormModal.tsx` (`PedidoFormContent`: 5 hooks activos; productos = 2 lecturas) | 6 solicitudes iniciales (9 al editar) evitables en parte | Habilitar productos/tallas/tipos solo al abrir el selector; mantener empresas y cuentas | Abrir «Nuevo pedido» sin selector → solo 2 solicitudes |
| PERF-09 | Baja (P3) | Confirmado | `retry: 1` global reintenta errores deterministas de cliente porque las APIs pierden el código del error (VAL-06) | `src/lib/query-client.ts`; APIs de módulos | 1 solicitud duplicada por error determinista | `retry` selectivo solo para red/5xx tras conservar códigos | Forzar 403/42501 sin segunda solicitud |
| PED-10 | Baja (P3) | Confirmado | Contadores de categorías retirados de `/pedidos`; `pedidos_resumen`, `fetchPedidosResumen` y `usePedidosResumenQuery` sin uso; README/PRODUCT afirman lo contrario | `PedidosPage.tsx` (select sin contadores); `use-pedidos.ts`; `pedidos-api.ts`; búsqueda sin referencias activas | Código/RPC muertos y documentación incorrecta; sin consumo actual | Decidir si se usan o se retiran; corregir README §3 y PRODUCT.md §11 | Sin referencias muertas o contadores visibles y probados |
| PED-11 | Informativa | **Implementado** (2026-12-16) | Los pagos de pedidos entregados se administran con `update_pedido_pagos` y la tarjeta Pagos de `/pedido/:id`; la edición general del pedido sigue bloqueada. Integrado en `supabase/schema/10_pagos.sql`; el test 13 sigue fallando en el montaje (TEST-07) | `20261215000100_pedido_entregado_pagos.sql`; `supabase/schema/10_pagos.sql`; `PedidoDetallePagos.tsx` | Limitación resuelta en código y esquema; cobertura pgTAP pendiente de corregir | Corregir TEST-07 antes de declararlo verificado | `npm run test:db` con 35/35 en el archivo 13 |
| PED-12 | Baja | Parcialmente mitigado | En `/pedido/:id` el ticket se arma con el total calculado desde las líneas del detalle; desde el listado `/pedidos` sigue usando `pedido.total` cacheado (hasta 60 s) con líneas frescas | `PedidoDetallePage.tsx` (`total`, `impresionPedido`); `PedidoImpresionModal.tsx` (`total: pedido.total`, `items: detalleQuery.data.items`) | El desfase persiste si se imprime desde el listado tras una edición reciente | Calcular el total desde el detalle o refrescar ambos | Editar en otra sesión e imprimir desde el listado antes de expirar caché |
| UX-08 | Baja | Confirmado | `hoy` se memoiza una sola vez en `PedidosPage`; tras medianoche la clasificación y etiquetas quedan desfasadas hasta recargar | `PedidosPage.tsx` (`useMemo(() => getSantiagoToday(), [])`) | Clasificación/etiquetas incorrectas el día siguiente | Recalcular al recuperar foco/visibilidad o al cambiar de día | Simular cambio de día y verificar recálculo |
| ARCH-16 | Baja | Confirmado | `.gitignore` ignora `vite-env.d.ts`; `src/vite-env.d.ts` no está versionado | `.gitignore:26`; `git check-ignore -v src/vite-env.d.ts`; `git ls-files src/vite-env.d.ts` vacío | Se pierde el tipado de `VITE_SUPABASE_*` en un clon nuevo | Quitar la regla del `.gitignore` y versionar el archivo (o moverlo a `src/types/env.d.ts`) | `git ls-files` lista el archivo; `tsc -b` pasa |

### 27.4 Actualizaciones de evidencia y estado

| ID | Cambio | Evidencia |
|---|---|---|
| SEC-07 | Evidencia ampliada: `anon` puede invocar `tipo_prenda_medidas_canonical` vía PostgREST (HTTP 200, `true`) | Prueba HTTP local con clave anónima; `pg_proc.proacl` con `anon=X` |
| SEC-08 | Alcance ampliado: 28 funciones de trigger adicionales tienen EXECUTE para `authenticated` por privilegios por defecto de Supabase (total 31 con tipo trigger ejecutables por `authenticated`; 3 con `PUBLIC`/`anon`) | `pg_proc` local; las funciones trigger no son invocables directamente |
| ARCH-05 / PED-03 / PROD-06 | Cifras actualizadas: bundle 1.069,61 kB (gzip 294,89 kB), CSS 47,82 kB (gzip 8,70 kB), 3.519 módulos, chunk único | `npm run build` 2026-12-14 |
| ARCH-04 | `public/icons.svg` (5,0 kB) sigue copiándose a `dist/`; assets sin uso confirmados | `dist/` tras build |
| UX-06 | Pedidos y Cuentas están implementados; `/dashboard` seguía como placeholder en esa revisión (resuelto después; ver §31) | `App.tsx`, `PedidosPage.tsx`, `CuentasBancariasPage.tsx`, `src/features/dashboard/` |
| PROD-01 / DB-11 | El alcance se amplía a `cuentas_bancarias`: `authenticated` conserva CRUD y RLS es el control efectivo | `role_table_grants`, `pg_policies` |
| PROD-05 | `fetchProductos` (productos + todas las variantes) también alimenta el selector del modal de Pedidos | `PedidoFormModal.tsx`, `productos-api.ts` |
| EVO-02 | Pedidos refuerza el modelo con FKs; los catálogos siguen sin FK inversa (copias históricas por diseño) y Pagos, Cuentas y Notas añaden FKs explícitas | Migraciones de Pedidos, Cuentas/Pagos y Notas; `supabase/schema/` |
| CI-01 | Sigue confirmado: no existe script `typecheck` | `package.json`; `npm run typecheck --if-present` sale con 0 sin ejecutar nada |
| CI-07 | `main` (`848e82e`) está 30 commits por detrás (antes 15); sigue sin workflow ni `wrangler.jsonc` | `git rev-list --left-right --count main...development` → `0 30`; `git ls-tree main` |

### 27.5 Verificaciones ejecutadas (2026-12-14, solo local)

| Verificación | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc -b` | PASS |
| `npm run build` | PASS (3.519 módulos; JS 1.069,61 kB / gzip 294,89 kB; CSS 47,82 kB / gzip 8,70 kB; sin sourcemaps) |
| `npm audit` / `npm audit --omit=dev` | 0 vulnerabilidades (399 dependencias) |
| `npm ls --depth=0` | OK; 2 paquetes `extraneous` (`@emnapi/runtime`, `@img/sharp-wasm32`) |
| `npm outdated` | 8 paquetes; 2 major (`qrcode-generator` 1.5.2→2.0.4, `typescript` 6.0.3→7.0.2) |
| `npm run test:db` | **684/684 PASS** (11 archivos) |
| `npm run test:functions:local` | **41/41 PASS** |
| `npm run test:catalogs:local` | **42/42 PASS** |
| `npm run test:productos:local` | **37/37 PASS** |
| `npm run test:pedidos:local` | **72/72 PASS** |
| `npm run test:cuentas-pagos:local` | **54/54 PASS** |
| PostgreSQL local (solo lectura) | 34 políticas RLS sin `USING(true)`; RLS en 10 tablas sin FORCE; `anon` sin privilegios; `authenticated` solo SELECT en `users`, `pedidos`, `pedido_items`, `pagos`; 33 triggers; 34 índices; 3 funciones con `PUBLIC`/`anon`; 28 triggers con `authenticated` |
| HTTP local anónimo | `POST /rest/v1/rpc/tipo_prenda_medidas_canonical` → 200 (`true`); `enforce_last_admin` → PGRST202 |
| Bundle / árbol | Sin `service_role`, `SUPABASE_SECRET` ni JWT; `sb_secret_` solo como literal; `git grep` en HEAD sin secretos; `.env` ignorado y nunca versionado |
| Comparación migración vs snippet de Cuentas/Pagos | 79 objetos/grants coincidentes, sin divergencia funcional |
| Prueba física de impresión | **Ejecutada el 2026-12-14** con Google Chrome en Windows, Windows 10, tablet Android y teléfono Android (funcionando); entorno Apple probado con Chrome, Safari y Brave incompatible; Edge, Firefox y otros dispositivos no probados |
| Visual autenticada / verificación directa de remoto | **No ejecutadas**; el inventario del Dashboard de Supabase (2026-12-14) se contrastó en `README.md` §17 (coincidencia estructural aparente, sin cambios en producción) |

### 27.6 Pruebas pendientes

1. Verificar en modo lectura y aplicar con autorización lo pendiente en Supabase remoto; redesplegar `admin-users` y validar los tres roles.
2. Tras desplegar: `curl -I` para cabeceras, recarga de ruta interna, login y flujo de pagos.
3. Prueba física de la MPT-II (Windows Web Serial y Android Web Bluetooth): **realizada el 2026-12-14** con Google Chrome en Windows, Windows 10 (tras actualizar Chrome), tablet Android y teléfono Android; entorno Apple probado (Chrome, Safari y Brave) incompatible; quedan sin probar Edge, Firefox y otros dispositivos.
4. Prueba visual/E2E con sesión real de los tres roles, incluidos los modales de pagos.
5. Medir el efecto de PERF-07/PERF-08 en el panel de red y de DB-12 con pedidos grandes antes de optimizar.

### 27.7 Registro

| Fecha | Revisión | Base revisada | Alcance | Resultado |
|---|---|---|---|---|
| 2026-12-14 | Auditoría 4 · Integral (Cuentas, Pagos, impresión y verificación local) | `37d1262` (`development`) | Código, SQL local, bundle, dependencias, pruebas, infraestructura | **13 hallazgos nuevos** (10 bajas, 3 informativas); 0 críticos/altos nuevos; SEC-07/SEC-08 actualizados |

## 28. Corrección del modelo de pagos 2026-12-14 (eliminación física y transaccional)

- Se eliminó por completo el mecanismo de anulación lógica de pagos: se retiraron las columnas `anulado`, `anulado_at` y `anulado_by`, la restricción `pagos_anulado_check`, la FK `pagos_anulado_by_fkey`, el índice parcial `pagos_activos_pedido_idx`, el trigger `pagos_prevent_delete` y la función `prevent_pagos_delete`. `guard_pagos_update` ahora solo protege la identidad del pago (pedido e identificador).
- El esquema definitivo vive en `supabase/migrations/20261214000000_create_cuentas_bancarias_pagos.sql`. La migración incremental `supabase/migrations/20261214000100_eliminar_anulacion_pagos.sql` elimina físicamente los pagos antiguos con `anulado = true` y conserva los demás. El estado final está consolidado en `supabase/schema/09_cuentas_bancarias.sql` y `supabase/schema/10_pagos.sql`; los snippets incrementales se eliminaron el 2026-12-16.
- `update_pedido_with_items` recibe `p_pagos_eliminar_ids uuid[]` (noveno parámetro, por defecto `'{}'`), valida existencia, pertenencia al pedido, duplicados y solapamiento con `update`, y ejecuta el `DELETE` físico dentro de la misma transacción que actualiza pedido y líneas. Se retiró la firma de 8 argumentos y la operación `anular` de `pagos_payload`.
- `public.pagos` mantiene `pedido_id → pedidos.id` y `cuenta_bancaria_id → cuentas_bancarias.id` con `ON DELETE RESTRICT`. `authenticated` conserva solo `SELECT` sobre `pagos`; el `DELETE` directo devuelve `42501`.
- Frontend, tipos (`src/types/database.ts`), API y estado local del modal se actualizaron: «Eliminar pago» marca el UUID en `pagosEliminarIds`, lo quita del panel y del total abonado; «Guardar pedido» envía la RPC transaccional; «Cancelar» descarta toda eliminación pendiente. La interfaz visual no cambió.
- Documentación actualizada: `README.md` y `PRODUCT.md`. `AUDITORIA_TECNICA.md` conserva las referencias históricas de la auditoría anterior y no se modificó.
- Verificación local: 706/706 pgTAP, 62/62 Cuentas y Pagos, 72/72 Pedidos, 37/37 Productos, 42/42 catálogos, 41/41 `admin-users`, lint, `tsc -b` y build correctos. Snippet nuevo ejecutado tres veces con `ON_ERROR_STOP=1`; snippet de instalación ejecutado en local sin errores. **Nada aplicado en remoto.**

## 29. Auditoría técnica 2026-12-15 (vista «Ver pedido», QR real y pagos en entregados)

### 29.1 Metadatos

| Dato | Valor |
|---|---|
| Fecha | 2026-12-15 |
| Rama / commit | `development` · `71e4755` (seguimiento de `origin/development`); árbol limpio al iniciar la auditoría |
| `main` | `848e82e` (2026-12-11), **38 commits por detrás** de `development`; sin workflow ni `wrangler.jsonc` |
| Alcance | Código nuevo y modificado de `src/features/pedidos/` (vista detalle, QR, pagos), migraciones `20261215000000` y `20261215000100`, snippets, tipos `database.ts`, pruebas pgTAP 12 y 13, build, dependencias y PostgreSQL local (solo lectura) |
| Remoto | **No verificado**; sin operaciones en Supabase ni Cloudflare |
| Archivos funcionales modificados | **Ninguno**. Solo documentación (`README.md`, `mejoras.md`, `AUDITORIA_TECNICA.md`) |
| Informe | [`AUDITORIA_TECNICA.md`](./AUDITORIA_TECNICA.md) §16 |

### 29.2 Resumen

- **0 hallazgos críticos y 0 altos nuevos.** 8 hallazgos nuevos: 2 de prioridad media (TEST-07, DB-15), 5 de prioridad baja (PED-13, PED-14, PED-15, PED-16, PERF-10) y 1 informativo (UX-09).
- **PED-06 pasa a Implementado**: existe `/pedido/:id` accesible desde «Ver pedido» y desde el QR del ticket.
- **PED-11 pasa a Implementado en código**: `update_pedido_pagos` y la tarjeta Pagos permiten altas, ediciones y eliminaciones en pedidos entregados. Queda pendiente corregir TEST-07 y aplicar la migración en local/remoto.
- **PED-12 se mitiga parcialmente**: el detalle imprime con el total recalculado de sus líneas; el listado mantiene el total cacheado.
- Verificación local: lint, `tsc -b`, build y `npm audit` correctos; pgTAP **723/723 en 12 archivos** y **fallo en el archivo 13**; la base local no tiene aplicada `20261215000100`.

### 29.3 Nuevos hallazgos

| ID | Prioridad | Estado | Descripción | Evidencia | Impacto | Recomendación | Validación |
|---|---|---|---|---|---|---|---|
| TEST-07 | Media | Confirmado | `13_pedido_entregado_pagos.test.sql` no puede ejecutarse: inserta `CUENTA TEST` solo con `nombre`, pero `cuentas_bancarias_normal_datos_check` exige banco, tipo, número, RUT y titular para cuentas no EFECTIVO | `supabase/tests/database/13_pedido_entregado_pagos.test.sql:28`; `20261214000000_create_cuentas_bancarias_pagos.sql:153-163`; salida de `npm run test:db`: `23514`, `0/35` | La RPC `update_pedido_pagos` queda sin cobertura pgTAP efectiva y la suite falla en cualquier ejecución | Corregir el montaje con todos los campos bancarios válidos y aplicar `20261215000100` en local antes de reejecutar | `npm run test:db` con el archivo 13 en verde (758 aserciones si las 35 pasan) |
| DB-15 | Media | **Mitigado** (2026-12-16) | Las funciones `set_pedido_entregado` y `update_pedido_pagos` están integradas en el esquema consolidado (`07_pedidos.sql` y `10_pagos.sql`); según el contexto del proyecto las migraciones están aplicadas en la base de datos. Los snippets incrementales redundantes se consolidaron en `supabase/schema/` y se eliminaron | `supabase/schema/07_pedidos.sql`; `supabase/schema/10_pagos.sql`; `supabase/snippets/20261214_recrear_cuenta_efectivo.sql` (único conservado) | Ya no falta una referencia de instalación incremental; queda verificar en los entornos y corregir TEST-07 | Verificar `pg_proc` en modo lectura y ejecutar `npm run test:db` con el archivo 13 corregido | `pg_proc` contiene ambas funciones; suite pgTAP en verde |
| PED-13 | Baja | Confirmado | Marcar una línea como completa/pendiente desde `/pedido/:id` llama a `update_pedido_with_items` enviando **todos los pagos actuales como `op: update`** (`construirPedidoInput(detalle, pagosToInput(pagos), ...)`) | `src/features/pedidos/PedidoDetallePage.tsx:330-338`; `pedido-detalle-utils.ts:96-137`; `pedidos-api.ts:391-414` | Reescribe `pagos.updated_by` y `updated_at` sin necesidad y puede sobrescribir con datos obsoletos un pago editado en otra pestaña/sesión | Enviar `pagos: []` (los pagos omitidos permanecen intactos) o crear una RPC acotada para el estado de una línea | Pago editado en otra sesión + cambio de estado de línea sin perder el cambio |
| PED-14 | Baja | Confirmado | La eliminación de pedidos está deshabilitada en `/pedido/:id` cuando hay pagos, pero el menú de la fila en `/pedidos` no comprueba `pagos`: el Admin confirma, la FK `ON DELETE RESTRICT` devuelve `23503` y se muestra un toast de error | `PedidoRow.tsx:76-84`; `PedidosPage.tsx:148-159`; `PedidoDetallePage.tsx:433`; FK `pagos_pedido_id_fkey` | Experiencia inconsistente y operación destinada a fallar tras la confirmación; sin riesgo de integridad | Consultar si existen pagos (o usar un indicador en `list_pedidos`) y deshabilitar/motivar la acción en el listado | El listado deshabilita Eliminar en pedidos con pagos |

| PED-15 | Baja | Confirmado | El dominio del QR está fijo en `TICKET_QR_BASE_URL = 'https://prismar-suite.jorqware.workers.dev'` y la ruta destino `/pedido/:id` exige sesión y rol Admin/Manager | `src/features/pedidos/impresion/ticket-model.ts:9,18-22`; `src/App.tsx:52-56`; `RouteGuards.tsx` | Cambiar de dominio/entorno exige modificar código y desplegar; un cliente que escanee el QR sin sesión de personal será redirigido al login | Mover la base a variable de entorno de build si hay más entornos; documentar que el QR es interno o decidir una vista pública | QR escaneado en dispositivo sin sesión y con sesión Admin/Manager |
| PED-16 | Baja | **Resuelto** (2026-12-16) | «Notas del taller» ya persiste en `public.notas` (título 1–100, texto 1–1000, máximo 10 por pedido) mediante `create_nota_pedido`, `update_nota_pedido` y `delete_nota_pedido`; RLS de lectura Admin/Manager y `ON DELETE CASCADE` | `supabase/migrations/20261215000200_create_notas_pedido.sql`; `supabase/schema/11_notas.sql`; `src/features/pedidos/notas-api.ts`; `NotaFormModal.tsx`; `NotaDeleteModal.tsx` | Funcionalidad implementada; pendiente únicamente prueba visual/E2E y ejecución de `14_notas_pedido.test.sql` | Mantener el límite de 10 y las RPC; añadir cobertura visual/E2E | Nota guardada, recarga y sigue visible; rechazo de la nota 11 |
| PERF-10 | Baja / Informativa | Confirmado | El detalle dispara hasta 5 consultas al montar (cabecera + líneas en paralelo, pagos, y las cachés de cuentas, empresas y tipos si no están cargadas); la impresión desde el listado añade 2 lecturas del detalle. El CSS creció por `pedido-detalle.css` (16,6 kB) y el bundle sigue sin code splitting | `PedidoDetallePage.tsx:171-175`; `pedidos-api.ts:325-384`; `PedidoImpresionModal.tsx:65`; build 2026-12-15: JS 1.100,84 kB (gzip 301,74), CSS 59,46 kB (gzip 10,28) | Latencia inicial y carga de red evitables en parte; sin medición real de impacto | Medir en panel de red; habilitar cuentas solo al abrir Pagos o reutilizar caché entre rutas; considerar `React.lazy` por ruta | Panel de red al abrir `/pedido/:id` y al imprimir desde `/pedidos` |
| UX-09 | Informativa | Confirmado | El modal de edición de un pedido entregado indica «solo puede desactivarse o reactivarse desde el listado», pero la cabecera de `/pedido/:id` ofrece esas acciones; «Editar pedido» sigue habilitado y abre un modal de solo lectura | `PedidoFormModal.tsx:647-654`; `PedidoDetalleHeader.tsx:39-67,97-107` | Texto impreciso; el usuario puede abrir una edición que no permite guardar | Ajustar el texto («desde la vista de detalle o el listado») o deshabilitar/ocultar Editar en entregados | Revisión visual del menú y banner en pedido entregado |

### 29.4 Actualizaciones de evidencia y estado

| ID | Cambio | Evidencia |
|---|---|---|
| PED-06 | **Implementado**: vista `/pedido/:id` con cabecera, entrega independiente, productos, pagos, notas locales y WhatsApp; «Ver pedido» habilitado en el listado | `App.tsx:54`, `PedidoDetallePage.tsx`, `PedidoDetalle*.tsx`, `PedidoRow.tsx:50-55` |
| PED-11 | **Implementado**: pagos en pedidos entregados mediante `update_pedido_pagos`; integrado en el esquema consolidado; cobertura pgTAP pendiente por TEST-07 | `20261215000100_pedido_entregado_pagos.sql`; `supabase/schema/10_pagos.sql`; `PedidoDetallePagos.tsx`; `pedidos-api.ts:455-467` |
| PED-12 | **Parcialmente mitigado**: el detalle usa el total calculado de sus líneas; el listado conserva `pedido.total` cacheado | `PedidoDetallePage.tsx:198,238-250`; `PedidoImpresionModal.tsx:116-129` |
| PED-10 | Sigue confirmado: `/pedidos` no muestra contadores y `pedidos_resumen` no se consume | `PedidosPage.tsx:24-29,324-340` |
| PED-01 | Sigue pendiente y se amplía: además de las migraciones previas, `20261215000000` y `20261215000100` no están aplicadas en remoto | Repositorio + consultas locales; remoto no verificado |
| PED-03 / ARCH-05 | Cifras actualizadas: JS 1.100,84 kB (gzip 301,74 kB), CSS 59,46 kB (gzip 10,28 kB), 3.529 módulos, chunk único | `npm run build` 2026-12-15 |

### 29.5 Verificaciones ejecutadas (2026-12-15, solo local)

| Verificación | Resultado |
|---|---|
| `npm run lint` | **PASS**, sin errores ni avisos |
| `npx tsc -b` | **PASS** (código 0) |
| `npm run build` | **PASS**; 3.529 módulos; JS 1.100,84 kB (gzip 301,74 kB); CSS 59,46 kB (gzip 10,28 kB); aviso de chunk > 500 kB; sin sourcemaps |
| `npm audit` | **0 vulnerabilidades** |
| `npm run test:db` | **723/723 PASS en 12 archivos**; `13_pedido_entregado_pagos.test.sql` **FAIL** en el montaje (`23514` en `cuentas_bancarias_normal_datos_check`, 0/35). `12_pedido_entregado_independiente.test.sql`: 17/17 PASS |
| PostgreSQL local (solo lectura) | `schema_migrations` llega a `20261215000000`; `pg_proc` contiene `set_pedido_entregado` y **no** `update_pedido_pagos`; RLS en 10 tablas y 34 políticas |
| Integraciones HTTP locales (`test:*:local`) | **No re-ejecutadas**: requieren `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` del entorno local, no presentes en la sesión (no se leyó `.env`) y el runtime de Edge estaba detenido. Última ejecución registrada: 2026-12-14 |
| Prueba visual / E2E | **No ejecutada**; la vista `/pedido/:id` no se capturó |
| Proyecto remoto / Cloudflare | **No verificado** |

### 29.6 Pruebas pendientes

1. Corregir el montaje de `13_pedido_entregado_pagos.test.sql` (datos bancarios completos) y ejecutar `npm run test:db` con los 14 archivos (incluido `14_notas_pedido.test.sql`, 50 aserciones).
2. Verificar en modo lectura `pg_proc`, `pg_policies` y el historial de migraciones en los entornos donde se apliquen; según el contexto del proyecto las migraciones están aplicadas, pero no se re-verificó el remoto desde este entorno y no se desplegó nada.
3. Usar `supabase/schema/` como referencia final y `supabase/migrations/` como historial; conservar únicamente el snippet independiente de EFECTIVO.
4. Re-ejecutar las cinco integraciones HTTP locales con las claves del stack y añadir casos para `set_pedido_entregado`, `update_pedido_pagos` y las RPC de notas.
5. Prueba visual/E2E de `/pedido/:id` en 1440, 768 y 390 px: estados, menús, pagos en entregado, notas persistentes y límite de 10, WhatsApp y eliminación deshabilitada con pagos.
6. Probar el QR impreso con un dispositivo real: escanear, comprobar que apunta a `/pedido/{uuid}` y que exige sesión Admin/Manager.
7. Decidir el alcance del QR (PED-15) y unificar la acción Eliminar en el listado (PED-14). Las notas del taller ya persisten en `public.notas` (PED-16 resuelto).

### 29.7 Registro

| Fecha | Revisión | Base revisada | Alcance | Resultado |
|---|---|---|---|---|
| 2026-12-15 | Auditoría 5 · Integración de la vista «Ver pedido», QR real y pagos en entregados | `71e4755` (`development`) | Código de detalle/impresión/pagos, migraciones 20261215000000 y 20261215000100, pruebas pgTAP, build, dependencias y SQL local | **8 hallazgos nuevos** (2 medias, 5 bajas, 1 informativo); 0 críticos/altos; PED-06 y PED-11 actualizados; archivo pgTAP 13 fallando |

## 30. Actualización 2026-12-16 (limpieza SQL, esquema consolidado y notas persistentes)

### 30.1 Metadatos

| Dato | Valor |
|---|---|
| Fecha | 2026-12-16 |
| Rama / commit | `development` · `98b4066` |
| Alcance | `supabase/migrations/`, `supabase/snippets/`, nueva carpeta `supabase/schema/`, `README.md`, `mejoras.md` |
| Código funcional modificado | **Ninguno** |
| Base de datos remota | **No modificada ni consultada** |
| Migraciones | **15 archivos históricos conservados sin cambios** para no romper `db push`, `migration list` ni `db reset` |
| Esquema consolidado | **12 archivos SQL** en `supabase/schema/` (uno por tabla más las RPC de Pedidos/Pagos) y `README.md`; ese `README.md` se eliminó después en el commit del Dashboard (ver §31) |
| Snippets | **1 conservado**: `20261214_recrear_cuenta_efectivo.sql`; los 8 restantes se consolidaron y eliminaron. Posteriormente se añadieron `dashboard_demo_seed.sql` y `dashboard_demo_cleanup.sql` (ver §31) |
| Validación | Ejecución completa de `supabase/schema/*.sql` en orden sobre una base PostgreSQL 17 temporal local con esquema `auth` mínimo: **0 errores**; 11 tablas, 35 políticas, 65 funciones, 33 triggers, 35 índices y EFECTIVO presente |
| Pruebas de aplicación | Lint, TypeScript, build, pgTAP e integraciones HTTP **no re-ejecutados** en esta limpieza documental |

### 30.2 Elementos resueltos o actualizados

| ID | Estado anterior | Estado actual | Evidencia |
|---|---|---|---|
| PED-16 | Pendiente; notas solo en estado local | **Resuelto**: `public.notas` + RPC + RLS + UI persistente; máximo 10 por pedido | `20261215000200_create_notas_pedido.sql`, `supabase/schema/11_notas.sql`, `notas-api.ts`, `14_notas_pedido.test.sql` |
| PED-06 | Pendiente en auditorías previas | **Implementado**: vista `/pedido/:id` | `App.tsx`, `PedidoDetallePage.tsx` |
| PED-11 | Implementado en código, verificación bloqueada | **Implementado e integrado en el esquema consolidado**; queda corregir TEST-07 para su cobertura pgTAP | `20261215000100_pedido_entregado_pagos.sql`, `supabase/schema/10_pagos.sql` |
| DB-15 | Migración no aplicada y sin snippet incremental | **Mitigado**: `set_pedido_entregado` y `update_pedido_pagos` están en el esquema consolidado; no hacen falta más snippets | `supabase/schema/07_pedidos.sql`, `supabase/schema/10_pagos.sql` |
| UX-06 | Pedidos y Cuentas eran placeholders | **Resuelto**: Dashboard implementado; no quedan placeholders en rutas de negocio (ver §31) | `App.tsx`, `PedidosPage.tsx`, `CuentasBancariasPage.tsx`, `PedidoDetallePage.tsx`, `src/features/dashboard/` |
| EVO-01 / EVO-02 | Modelo de negocio inexistente o parcial | **Parcialmente resueltos**: catálogos, Productos, Pedidos, Pagos, Cuentas, Notas y Dashboard implementados; faltan clientes, inventario, comprobantes y reportes | `supabase/schema/`, `src/features/dashboard/` |
| DB-06 / DB-08 | Sin FKs de Pedidos / migraciones no idempotentes | **Actualizados**: FKs explícitas en tablas implementadas; esquema consolidado documentado y separado del historial | `supabase/schema/`, `README.md` §18 |
| ARCH-04 / ARCH-05 | Dependencias sin uso / bundle de 779 kB | **Actualizados**: solo queda `public/icons.svg` sin uso; bundle medido el 2026-12-15 en JS 1.100,84 kB (gzip 301,74 kB) y CSS 59,46 kB | `README.md`, build del 2026-12-15 |
| PED-01 / PROD-09 / LIM-02 | Migraciones pendientes en remoto | **Aplicado según el contexto del proyecto; verificación remota pendiente**: no se ejecutó ninguna operación remota desde este entorno | `supabase/schema/`, `README.md` §17–§18 |

### 30.3 Mejoras pendientes reales (priorizadas)

1. **Pruebas y verificación:** corregir el montaje de `13_pedido_entregado_pagos.test.sql` (TEST-07) y ejecutar la suite con los 14 archivos; re-ejecutar las integraciones HTTP locales y añadir casos para `set_pedido_entregado`, `update_pedido_pagos` y las RPC de notas.
2. **Verificación remota:** confirmar en modo lectura historial de migraciones, `pg_proc`, `pg_policies`, privilegios y versión desplegada de `admin-users`; no se hizo desde este entorno.
3. **Pedidos:** valorar contadores de categorías (`pedidos_resumen` existe pero no se usa; PED-10), evitar reenviar todos los pagos como `update` al cambiar el estado de una línea (PED-13), deshabilitar «Eliminar» en el listado cuando hay pagos (PED-14), decidir el alcance público del QR (PED-15) y mejorar el texto del modal entregado (UX-09).
4. **Reportes y comprobantes:** el Dashboard financiero mensual ya está implementado (ver §31); quedan reportes adicionales, exportaciones, comprobantes y vista pública por QR si el negocio los requiere.
5. **Modelo de negocio:** evaluar clientes como entidad independiente, inventario/movimientos de stock e historial de precios; hoy Pedidos guarda copias históricas y `producto_variantes.stock` es informativo.
6. **Seguridad y operación:** mantener las acciones pendientes ya registradas: CORS por origen (SEC-02), CSP/cabeceras (SEC-03/CF-01), manejo global de sesión expirada (SEC-04), auditoría administrativa (SEC-05), acceso residual con JWT (SEC-06), EXECUTE en funciones trigger (SEC-07/SEC-08), recuperación de contraseña (AUTH-02) y CI de validación (TEST-02/CI-01 a CI-07).
7. **Calidad de frontend:** Vitest/RTL y E2E (TEST-01), Error Boundary (ARCH-06), `strict` (ARCH-07), tipos generados (DB-05) y code splitting (ARCH-05).

### 30.4 Registro

| Fecha | Revisión | Base revisada | Alcance | Resultado |
|---|---|---|---|---|
| 2026-12-16 | Limpieza y consolidación SQL + documentación | `98b4066` (`development`) | Migraciones, snippets, nuevo esquema consolidado, README y mejoras | 12 archivos consolidados validados en PostgreSQL 17 temporal; 8 snippets redundantes eliminados; 1 snippet EFECTIVO conservado; PED-16 resuelto y estados actualizados; sin cambios funcionales ni remotos |

## 31. Dashboard financiero y scripts demo (2026-12-16)

### 31.1 Metadatos

| Dato | Valor |
|---|---|
| Fecha | 2026-12-16 |
| Rama / commits revisados | `development` · `955441b`; cambios funcionales en `f475866` (módulo Dashboard y scripts demo), `9d09f94` (filtro de saldo, cuentas por cobrar y carga del historial) y `955441b` (centrado del botón del historial) |
| Alcance | `src/features/dashboard/`, `src/styles/dashboard.css`, `src/App.tsx`, `src/main.tsx`, `supabase/snippets/dashboard_demo_seed.sql`, `supabase/snippets/dashboard_demo_cleanup.sql`, `supabase/schema/README.md` eliminado y actualización documental (`README.md`, `mejoras.md`, `AUDITORIA_TECNICA.md`, `PRODUCT.md`, `DESIGN.md`) |
| Código o SQL modificado en esta actualización | **Ninguno** (tarea exclusivamente documental; las implementaciones corresponden a los commits previos) |
| Base de datos remota | **No consultada ni modificada**. El Dashboard no creó tablas, columnas, RPC, vistas, triggers, índices, políticas RLS ni migraciones |
| Verificación ejecutada | `npm run lint`, `npx tsc -b`, `npm run build` (2026-12-16); 11/11 comprobaciones Node/esbuild de cálculos; `impeccable detect` sobre los archivos tocados; capturas con fixture del CSS compilado a 1440/768/390/320 px |
| No ejecutado en esta revisión | Pruebas pgTAP, integraciones HTTP, `npm audit`, prueba visual con sesión autenticada/E2E y ejecución de los scripts demo contra Supabase o PostgreSQL |

### 31.2 Implementación verificada por código

- **Ruta y permisos:** `/dashboard` es un módulo implementado para Admin y Manager (`BUSINESS_ROLES`) que reemplaza el antiguo placeholder; `/cuentas` redirige a `/dashboard`. `ModulePlaceholder.tsx` permanece en el repositorio sin uso en `App.tsx`. No se modificó la navegación ni otros módulos.
- **Selector mensual:** mes actual de Santiago por defecto; ofrece los últimos 12 meses o desde el mes con actividad más antiguo y no permite meses futuros. Todo el Dashboard se recalcula con el mes seleccionado.
- **Tarjetas:** Pagos recibidos (`SUM(pagos.monto)` por `fecha_pago`), Pedidos creados (conteo por `created_at`), Valor de pedidos (`SUM(precio × cantidad)` oficial por `created_at`) y **Variación del valor de pagos recibidos** (pagos del mes frente al mes calendario anterior, ambos por `fecha_pago`; «Sin base de comparación» si el mes anterior es `$0`).
- **Actividad mensual:** gráfico CSS de seis meses consecutivos terminando en el mes seleccionado; tooltip en portal con `.menu`/`--shadow-menu` que muestra mes/año, pedidos, pagos recibidos y valor de pedidos; funciona con mouse, foco y toque y se cierra con Escape, clic fuera, scroll o resize.
- **Cuentas por cobrar:** suma de saldos positivos individuales (`total oficial − todos sus pagos`, sin importar la fecha de pago) de los pedidos creados hasta el último día del mes seleccionado. Incluye deudas de meses anteriores y excluye pedidos creados después. El texto secundario muestra el saldo pendiente de pedidos anteriores al mes seleccionado y el criterio indica el último día del mes. Los pedidos inactivos conservan su deuda; no existe anulación y los eliminados ya no existen; no se cuentan saldos negativos.
- **Pagos por cuenta:** pagos del mes agrupados por `cuenta_bancaria_id` según `fecha_pago`, con nombre real de la cuenta y orden descendente por monto.
- **Últimos pedidos:** pedidos del mes seleccionado, del más reciente al más antiguo, con filtro **Con saldo pendiente** (predeterminado), **Sin saldo pendiente** y **Todos**; cinco filas iniciales; botón **Cargar más pedidos** / **Mostrar menos** centrado bajo la tabla; saldo positivo con tokens `warning` y saldo cero con tokens `success`; `RowActionsMenu` → `/pedido/:id`. Al cambiar filtro o mes se reinicia la vista inicial.
- **Consultas y caché:** lee las tablas existentes `pedidos`, `pedido_items`, `pagos` y `cuentas_bancarias` con sus RLS actuales (Admin/Manager). Consulta todos los pedidos creados hasta el final del mes seleccionado, los pagos por `fecha_pago` de la ventana de seis meses y todos los pagos de los pedidos considerados en bloques de 100 pedidos y paginación de 1000 filas de PostgREST; agrupa en cliente por mes calendario de `America/Santiago`. Claves TanStack Query bajo `['pedidos', userId, 'dashboard', ...]`, invalidadas con las mutaciones de pedidos/pagos, `staleTime: 0`. Sin N+1 ni cambios de base de datos.
- **Estados y responsive:** skeletons, banner de error con reintento, estados vacíos por filtro y formatos `formatCLP`/Santiago; cuatro tarjetas en escritorio, dos desde 360 px y una por debajo; gráfico y panel apilados en ≤1023 px; filas del historial apiladas en ≤560 px.
- **Scripts demo manuales:** `supabase/snippets/dashboard_demo_seed.sql` inserta 50 pedidos (sep 11, oct 14, nov 10, dic 15 de 2026; diciembre ≤16-12-2026), 101 líneas copiadas del catálogo real y 65 pagos (20 completos, 20 parciales, 10 sin pago) repartidos entre cuentas activas reales, con UUID deterministas reservados (`d3a00000-` pedidos, `d3a00001-` líneas, `d3a00002-` pagos), transacción única, preflight y corte si los UUID ya existen. Exige al menos 2 productos activos, 3 variantes con precio > 0 y una cuenta activa; no modifica catálogos ni esquema; la secuencia de `numero_pedido` avanza 50 posiciones y `created_at` se corrige tras el `INSERT` porque el trigger lo sobrescribe. `dashboard_demo_cleanup.sql` valida pertenencia/prefijos, marca `prismar.autoriza_borrado_pedido`, elimina pagos → líneas → pedidos y es idempotente. Ambos quedaron **sin ejecutar** contra Supabase ni PostgreSQL.
- **Documentación de esquema:** `supabase/schema/README.md` fue eliminado en `f475866`; `supabase/schema/` conserva los 12 archivos SQL consolidados y `supabase/snippets/` contiene ahora 3 scripts manuales (EFECTIVO + seed + cleanup).
- **Actualización posterior (2026-12-18):** la migración `supabase/migrations/20261218000000_dashboard_pedidos_activos.sql` excluye los pagos y las deudas de pedidos inactivos (`pedidos.activo = false`) de todos los cálculos financieros del Dashboard y hace que `dashboard_ultimos_pedidos` devuelva solo pedidos activos con la columna `nombre_cliente`; la migración `supabase/migrations/20261218000100_dashboard_indicadores_pedidos_activos.sql` hace que «Pedidos creados» y «Valor de pedidos» contabilicen solo pedidos con `activo = true` del mes seleccionado (los entregados activos siguen contando y el conteo de pedidos del gráfico no cambia). Las afirmaciones anteriores sobre pedidos inactivos y sobre el alcance de ambas tarjetas quedan superadas; el estado vigente está en `README.md` (§Dashboard financiero) y `PRODUCT.md` (§3).

### 31.3 Estado de hallazgos y pendientes

| Elemento | Estado |
|---|---|
| UX-06 (placeholders) | **Resuelto**: Dashboard implementado; no quedan placeholders en rutas de negocio |
| EVO-01 / EVO-02 | **Parcialmente resueltos**: se añade el Dashboard; faltan clientes, inventario, comprobantes y reportes |
| Verificación remota / TEST-07 | **Pendientes** sin cambios: no se ejecutaron pgTAP ni integraciones ni se consultó Supabase remoto en esta actualización |
| Prueba visual/autenticada del Dashboard | Solo fixture con CSS compilado; **sin prueba E2E ni sesión autenticada real** |
| Scripts demo | **No ejecutados**; el seed consume 50 números de `numero_pedido` y exige catálogo/cuentas activas suficientes |
| Rendimiento del Dashboard | Agregación en cliente de los pedidos históricos hasta el mes y todos sus pagos (paginada y en bloques); adecuada para el volumen de una PYME, sin medición con volúmenes grandes |
| Alcance funcional restante | Reportes adicionales, exportaciones, comprobantes y vista pública por QR; no forman parte del Dashboard actual |

### 31.4 Registro

| Fecha | Revisión | Base revisada | Alcance | Resultado |
|---|---|---|---|---|
| 2026-12-16 | Implementación y correcciones del Dashboard + actualización documental | `955441b` (`development`) | Dashboard mensual, cálculos de pagos/cuentas por cobrar, filtro y carga del historial, scripts demo, documentación | Dashboard implementado sin cambios de esquema; UX-06 resuelto; lint/tsc/build, 11/11 comprobaciones de cálculo, detector y fixtures correctos; scripts demo y prueba autenticada pendientes de ejecución |

*Fin del documento.*
