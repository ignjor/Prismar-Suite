# MEJORAS.md — Auditoría técnica de Prismar Suite

Documento de referencia para las tareas de corrección posteriores. Registra vulnerabilidades, riesgos, incumplimientos de los estándares de ingeniería y deuda técnica detectados en el estado real del repositorio. **La auditoría original no marcó hallazgos como resueltos; este documento incorpora el registro de correcciones del 2026-12-12, distinguiendo lo implementado en el repositorio de lo aplicado y validado.**

---

## 1. Metadatos de la auditoría

| Dato | Valor |
|---|---|
| Fecha de auditoría | 2026-12-12 |
| Rama auditada | `development` |
| Commit auditado | `55934b3a9a8c6757d6cf015960c9f05dc9d5290b` — `feat: agrega toda estructura inicial visual, login y tallas` (2026-12-11 23:32:01 -0300) |
| Estado del árbol de trabajo | Sucio al inicio de la auditoría: `README.md` (contenido eliminado por el usuario), `src/main.tsx` y `src/features/tallas/TallasPage.tsx` con cambios sin commitear. Los dos archivos de código no se modificaron durante la auditoría; `README.md` se reescribió como entregable |
| Node.js / npm | Node v22.22.3 · npm 10.9.8 |
| Alcance | Todo el repositorio: `src/`, `supabase/`, configuración Vite/TS/ESLint, dependencias, `.gitignore`, reglas `.clinerules`, Memory Bank y documentación |
| Acceso a Supabase | En la auditoría: solo clave publicable y sin CLI. Posteriormente se instaló Supabase CLI 3.6.0 y se validó todo en el stack local, sin tocar el remoto (sección 11) |
| Operaciones sobre datos | Únicamente lecturas HTTP a la API REST y a `/auth/v1/settings`. No se ejecutaron migraciones ni escrituras |
| Reglas evaluadas | `.clinerules/01-engineering-standards.md` y `.clinerules/02-memory-bank.md` |

### Verificaciones ejecutadas

| Comprobación | Comando | Resultado |
|---|---|---|
| Dependencias instaladas | `npm ls --depth=0` | 28 paquetes directos resueltos, sin conflictos |
| Vulnerabilidades | `npm audit --json` | 0 vulnerabilidades (0 low, 0 moderate, 0 high, 0 critical) sobre 254 dependencias |
| Lint | `npm run lint` | Exit code 0, sin avisos |
| Build + typecheck | `npm run build` | Exit code 0. 2.498 módulos. JS 688,61 kB (gzip 201,47 kB), CSS 16,67 kB. Aviso de chunk > 500 kB |
| Typecheck aislado | `npx tsc -b` | Exit code 0 |
| Pruebas automatizadas | — | No existe framework ni script de pruebas en `package.json` |
| Esquema remoto | `GET /rest/v1/<tabla>?select=*&limit=1` con clave publicable | `empresas` y `tallas` existen (HTTP 401 / código `42501`, permisos denegados a `anon`); el resto de tablas consultadas no existe (`PGRST205`) |
| Configuración de Auth | `GET /auth/v1/settings` | Email habilitado, `disable_signup: false`, `mailer_autoconfirm: false`, OAuth y usuarios anónimos deshabilitados |
| Storage | `GET /storage/v1/bucket` con clave publicable | `[]` (sin buckets visibles para `anon`) |

---

## 2. Resumen ejecutivo

- **Total de hallazgos: 41** — 39 de la auditoría original y 2 nuevos registrados en la sección 11. Distribución: 0 críticos confirmados, 3 altos, 20 medios, 13 bajos y 5 informativos.
- **Estado general:** el proyecto es un esqueleto funcional (login, shell y CRUD de Tallas). No existe modelo de roles ni modelo de datos del negocio. La documentación previa (README en `HEAD`) describía módulos y un RBAC que no están implementados.
- **Riesgos que impiden continuar con seguridad:**
  1. No existe autorización por roles: cualquier sesión válida accede a todo (AUTH-01).
  2. Las políticas declaradas para `tallas` conceden CRUD completo a cualquier usuario `authenticated` (RLS-01) y el registro público está habilitado (SEC-01).
  3. No existe el modelo de datos del negocio (pedidos, pagos, clientes, cuentas, productos) ni migraciones reproducibles (DATA-01, DATA-05).
  4. No hay pruebas automatizadas ni CI (TEST-01, OPS-01).
- **Estado de las pruebas:** lint, typecheck y build correctos; `npm audit` sin vulnerabilidades; la auditoría no tenía suite. Con posterioridad se añadieron y ejecutaron **90 aserciones pgTAP** y **41 comprobaciones de integración de `admin-users`**, todas aprobadas en local (sección 11).

### 2.1 Tabla resumen de hallazgos

| ID | Categoría | Hallazgo | Severidad | Estado |
|---|---|---|---|---|
| SEC-01 | Seguridad / Auth | Registro público de cuentas habilitado en Supabase Auth | Alta | Resuelto por configuración externa; verificado 2026-12-12 |
| AUTH-01 | Autenticación/Autorización | RBAC inexistente: solo se comprueba que exista sesión | Alta | Implementado y validado en local; pendiente remoto |
| RLS-01 | RLS | Políticas de `tallas` permisivas para todo rol `authenticated` | Alta | Implementado y validado en local; pendiente remoto |
| AUTH-02 | Autenticación | Carrera entre `getSession()` y `onAuthStateChange` | Media | Pendiente |
| AUTH-03 | Autenticación | Sin recuperación de contraseña ni tratamiento global de sesión expirada | Media | Pendiente |
| SEC-02 | Seguridad | Sin cabeceras de seguridad ni CSP en el repositorio | Media | Pendiente |
| DATA-01 | Datos | Modelo de datos del negocio inexistente | Media | Pendiente |
| DATA-02 | Datos | `update`/`delete` sin verificar filas afectadas (fallo silencioso) | Media | Parcialmente corregido (tallas) |
| DATA-03 | Datos | Validación UI/DB desalineada y unicidad sensible a mayúsculas | Media | Pendiente |
| DATA-04 | Datos | Tipos de base de datos escritos a mano, no generados | Media | Pendiente |
| DATA-05 | Datos / OPS | Drift de esquema: `empresas` existe sin migración versionada | Media | Pendiente |
| ARCH-01 | Arquitectura | La capa de datos lanza mensajes de interfaz y pierde códigos de error | Media | Pendiente |
| ARCH-02 | Arquitectura | Rutas internas derivadas de `NAV_ITEMS` | Media | Corregido en repositorio |
| ARCH-03 | Arquitectura | Ausencia de Error Boundary | Media | Pendiente |
| ARCH-04 | Arquitectura | Adaptador Zod–React Hook Form propio con soporte limitado | Media | Pendiente |
| PERF-01 | Rendimiento | Bundle único de 688,61 kB sin división por rutas | Media | Pendiente |
| TEST-01 | Pruebas | Sin framework ni pruebas automatizadas | Media | 90 pruebas pgTAP aprobadas en local; sin pruebas de frontend |
| TEST-02 | Pruebas | Sin verificación de RLS ni de autorización | Media | 90 pgTAP + 41 comprobaciones de Edge aprobadas en local; remoto pendiente |
| OPS-01 | Operaciones | Sin CI/CD | Media | Pendiente |
| OPS-02 | Operaciones | Sin configuración de despliegue ni rewrite SPA | Media | Pendiente |
| DOC-01 | Documentación | El README en `HEAD` describía módulos y RBAC inexistentes | Media | Corregido en repositorio (README actualizado) |
| DOC-02 | Documentación | Memory Bank desactualizado: afirma que `tallas` no existe | Media | Corregido en repositorio (memoria actualizada) |
| CACHE-01 | Caché | `queryClient.clear()` global ante cualquier cierre de sesión | Baja | Parcial: limpieza también al cambiar de usuario |
| CODE-01 | Calidad | Detección de errores de red por expresión regular sobre el mensaje | Baja | Pendiente |
| CODE-02 | Calidad | Recursos estáticos sin uso en `src/assets` y `public` | Baja | Pendiente |
| CODE-03 | Calidad | `index.html` con `lang="en"` y sin metadatos descriptivos | Baja | Pendiente |
| CODE-04 | Calidad | Hojas de estilo globales duplicadas (`index.css` y `base.css`) | Baja | Pendiente |
| CODE-05 | Calidad | Comentario de `--content-gutter` incoherente con su valor real | Baja | Pendiente |
| CODE-06 | Calidad | Mensaje de error genérico cuando faltan variables de entorno | Baja | Pendiente |
| CODE-07 | Calidad | Tipo de icono derivado de `typeof Ruler` | Baja | Pendiente |
| DEP-01 | Dependencias | `date-fns` y `libphonenumber-js` declaradas sin uso | Baja | Pendiente |
| DEP-02 | Dependencias | Sin `engines` ni `.nvmrc` que fijen Node.js | Baja | Pendiente |
| OPS-03 | Operaciones | Sin `.env.example` ni validación documentada del entorno | Baja | Pendiente |
| DATA-06 | Datos | `tallas` sin `updated_at` ni auditoría de autor | Baja | Pendiente |
| DOC-03 | Documentación | Memory Bank y reglas no versionados en Git | Baja | Pendiente |
| AUTH-04 | Autorización | Deshabilitación de cuentas solo desde el panel de Supabase | Informativa | Pendiente |
| SEC-03 | Seguridad | Sesión persistida en `localStorage` sin controles compensatorios | Informativa | Pendiente |
| SEC-04 | Seguridad | Sin MFA ni política de contraseñas en la aplicación | Informativa | Pendiente |
| DEP-03 | Dependencias | 254 dependencias y devtools experimentales para una SPA mínima | Informativa | Pendiente |
| OPS-04 | Operaciones | Migraciones y Edge Function pendientes de aplicar/desplegar | Media | Aplicado y probado en local; remoto pendiente |
| SEC-05 | Seguridad | JWT vigente tras eliminación o cambio de rol | Informativa | Validado en local: 401/403 sin autorización |

---

## 3. Prioridad 1 — Hallazgos críticos

**No se confirmó ningún hallazgo de severidad crítica.** Lo justifico: el sistema aún no almacena pedidos, pagos ni datos de clientes, y las operaciones existentes se limitan al catálogo `tallas`. La cadena «registro público + políticas permisivas» (SEC-01 y RLS-01) permitiría a un tercero alterar el catálogo, pero no acceder a información sensible ni ejecutar acciones administrativas sobre datos financieros, porque esas entidades no existen. Se clasifica como Alta y debe resolverse antes de incorporar cualquier módulo con datos reales.

---

## 4. Prioridad 2 — Hallazgos altos

### SEC-01 · Registro público de cuentas habilitado

| Campo | Contenido |
|---|---|
| Categoría | Seguridad / Autenticación |
| Severidad | Alta |
| Estado | Resuelto por configuración externa; verificado el 2026-12-12 |
| Evidencia | El administrador deshabilitó manualmente el registro público en el panel de Supabase. La comprobación `GET /auth/v1/settings` del 2026-12-12 devuelve `"disable_signup": true` y `"mailer_autoconfirm": false`. No se volvió a modificar la configuración remota. |
| Descripción | Cualquier persona que conozca la URL y la clave publicable puede invocar `supabase.auth.signUp` contra el proyecto. La confirmación por correo está activa, por lo que necesita un buzón propio, pero no una autorización de Prismar. |
| Impacto | Creación de cuentas ajenas a la empresa que, una vez confirmadas, obtienen el rol PostgreSQL `authenticated`. Con las políticas actuales de `tallas` (RLS-01), esas cuentas pueden leer, crear, editar y borrar tallas. Además, las cuentas consumen licencias y contaminan la lista de usuarios. |
| Escenario | Un tercero ejecuta `POST /auth/v1/signup` con un correo propio, confirma el enlace recibido, inicia sesión en la aplicación y opera sobre el catálogo. No requiere acceso físico ni credenciales de Prismar. |
| Causa | El registro público se mantiene en su valor por defecto de Supabase y no existe modelo de roles ni de aprobación de usuarios. |
| Corrección propuesta | Deshabilitar el registro público en Supabase Auth (Authentication → Providers → Email → «Allow new users to sign up» desactivado). Crear usuarios por invitación administrativa (`auth.admin.inviteUserByEmail` desde un backend con `service_role`, nunca desde el navegador) y registrar el rol en una tabla de perfiles. |
| Validación | `GET /auth/v1/settings` debe devolver `disable_signup: true`; un `POST /auth/v1/signup` debe responder 400/422; una cuenta invitada sin perfil debe quedar sin permisos. |
| Dependencias | AUTH-01 (modelo de roles), RLS-01 (políticas por rol), DATA-01 (tabla de perfiles). |

### AUTH-01 · RBAC inexistente: solo se comprueba que exista sesión

| Campo | Contenido |
|---|---|
| Categoría | Autenticación / Autorización |
| Severidad | Alta |
| Estado | Corregido en repositorio; pendiente de aplicar y validar |
| Evidencia | Implementación nueva: `src/features/auth/RouteGuards.tsx` valida perfil (`RequireAuth`) y rol (`RequireRole`); `AppShell` filtra `getNavItemsForRole()`; `public.users` y `current_app_role()` se crean en `20261212000000_create_users_rbac.sql`. Evidencia original (auditoría): `src/features/auth/RouteGuards.tsx` líneas 17-29: `RequireAuth` solo distingue `loading`, `anonymous` y `authenticated`. `src/components/AppShell.tsx` líneas 60-72 renderiza todos los `NAV_ITEMS` sin filtrar. `src/types/database.ts` no declara tablas de roles. `GET /rest/v1/profiles`, `/perfiles`, `/usuarios` y `/roles` responden `PGRST205` (no existen). |
| Descripción | El README anterior documentaba cuatro roles (Admin, Manager, Tienda, Contabilidad) y una matriz de permisos por entidad. En el código no hay ninguna noción de rol: no se consulta, no se almacena y no se aplica. La autorización real es binaria: con sesión se accede a todo; sin sesión, a nada. |
| Impacto | Cualquier usuario autenticado —incluido uno creado por SEC-01— accede a todos los módulos y operaciones. No es posible aplicar la matriz de permisos ni auditar por rol. Cuando se incorporen pedidos y finanzas, el riesgo será directamente financiero. |
| Escenario | Un usuario de tienda inicia sesión y ve y ejecuta las mismas acciones que un administrador, incluidas las de contabilidad, porque la interfaz y la base de datos no distinguen roles. |
| Causa | El RBAC se diseñó solo en documentación; no se implementó el modelo de datos (`profiles`/`roles`) ni su verificación en frontend o RLS. |
| Corrección propuesta | Crear el modelo de roles en PostgreSQL (tabla de perfiles con FK a `auth.users`, restricción `check` sobre los cuatro roles, trigger de alta). Exponer el rol en la sesión mediante una consulta a `profiles`. Añadir un guard de rutas por permiso y filtrar `NAV_ITEMS`. Replicar la matriz en políticas RLS. |
| Validación | Pruebas con un usuario de cada rol: rutas visibles, acciones permitidas y respuestas de PostgREST (`42501` donde corresponda). Verificar que un cambio manual del rol en el cliente no altera el acceso. |
| Dependencias | SEC-01, RLS-01, DATA-01, TEST-02. |

### RLS-01 · Políticas de `tallas` permisivas para todo rol `authenticated`

| Campo | Contenido |
|---|---|
| Categoría | RLS / Privilegios de base de datos |
| Severidad | Alta |
| Estado | Corregido en repositorio; pendiente de aplicar y validar |
| Evidencia | La migración nueva `20261212000100_secure_tallas_rls.sql` elimina todas las políticas previas y crea cuatro políticas por rol. Evidencia original (auditoría): `supabase/migrations/20261211000000_create_tallas.sql` líneas 42-65: cuatro políticas `tallas_select_authenticated`, `tallas_insert_authenticated`, `tallas_update_authenticated` y `tallas_delete_authenticated` con `using (true)` y `with check (true)` para el rol `authenticated`. Línea 32: `grant select, insert, update, delete ... to authenticated`. El propio archivo advierte en las líneas 34-40 que no distingue roles. |
| Descripción | Si la migración se aplicó tal como está escrita, cualquier usuario con sesión válida tiene CRUD completo sobre el catálogo. `USING (true)` no filtra filas y `WITH CHECK (true)` no valida el contenido. La tabla existe en remoto (verificado: `GET /rest/v1/tallas` responde `42501` para `anon`, no `PGRST205`), pero las definiciones efectivas de las políticas no son auditables con la clave publicable. |
| Impacto | Alteración o borrado del catálogo por parte de cualquier cuenta autenticada. Junto con SEC-01, un tercero puede llegar a ese estado. No hay trazabilidad de autor. |
| Escenario | Un usuario autenticado sin rol administrativo ejecuta `DELETE /rest/v1/tallas?id=eq.<uuid>` directamente sobre la API con su token y elimina registros; la aplicación no interviene. |
| Causa | La migración se redactó antes de que existiera el modelo de roles y se dejó constancia de que era provisional. |
| Corrección propuesta | Sustituir las políticas por reglas basadas en el rol del perfil (por ejemplo, `exists (select 1 from public.profiles p where p.id = auth.uid() and p.rol in ('admin','manager'))` para escritura; lectura según la matriz). Añadir `alter table public.tallas force row level security;` y revisar los `grant` para que `authenticated` solo tenga los verbos necesarios. |
| Validación | Con tokens de Admin, Manager, Tienda y Contabilidad: `SELECT`, `INSERT`, `UPDATE` y `DELETE` deben devolver `42501` o 0 filas según la matriz. Repetir con `anon`. Comprobar con `pg_policies` que no quedan políticas `true`. |
| Dependencias | AUTH-01, DATA-01, TEST-02. |

---

## 5. Prioridad 3 — Hallazgos medios

### SEC-02 · Sin cabeceras de seguridad ni CSP en el repositorio

| Campo | Contenido |
|---|---|
| Categoría | Seguridad |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `index.html` líneas 1-11: no hay `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options` ni `Permissions-Policy`. No existen `vercel.json`, `netlify.toml`, `_headers` ni configuración de hosting en el repositorio (`git ls-files`). |
| Descripción | No hay ninguna definición de cabeceras de seguridad bajo control del proyecto. Si el hosting no las añade, la aplicación se sirve sin CSP ni restricciones de origen. La política efectiva no es verificable desde el repositorio. |
| Impacto | Mayor superficie ante XSS, clickjacking y carga de recursos de terceros. La sesión se guarda en `localStorage` (SEC-03), por lo que un XSS comprometería el token. |
| Escenario | Un fallo de inyección en un futuro formulario permitiría ejecutar script en el origen de la aplicación y leer la sesión almacenada. |
| Causa | La configuración de despliegue no forma parte del repositorio y no se definió una política de cabeceras. |
| Corrección propuesta | Definir CSP estricta (sin `unsafe-inline`, permitiendo solo el origen propio y los endpoints de Supabase), `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` y `frame-ancestors 'none'` en el hosting. Documentar la configuración de producción. |
| Validación | `curl -I` contra el entorno desplegado debe mostrar las cabeceras; la CSP debe bloquear un script inline de prueba. |
| Dependencias | OPS-02 (definir hosting), PERF-02 (fuente externa). |

### AUTH-02 · Carrera entre `getSession()` y `onAuthStateChange`

| Campo | Contenido |
|---|---|
| Categoría | Autenticación |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/features/auth/AuthProvider.tsx` líneas 37-67: se suscribe a `onAuthStateChange` y, en paralelo, invoca `supabase.auth.getSession()` sin ordenar las respuestas. Ambos caminos escriben `session` y `status`. Además, el evento sin sesión limpia la caché completa (línea 50) aunque la sesión aún no se haya restaurado. |
| Descripción | Dos fuentes asíncronas actualizan el mismo estado sin coordinación. La documentación de Supabase recomienda usar el evento `INITIAL_SESSION` de `onAuthStateChange` en lugar de combinar `getSession()` con la suscripción. |
| Impacto | Parpadeo de `loading` a `authenticated`/`anonymous`, redirecciones transitorias al login y limpieza innecesaria de caché durante el arranque o al refrescar el token. En el peor caso, una respuesta tardía puede sobrescribir un estado más reciente. |
| Escenario | Al recargar, la suscripción emite `SIGNED_OUT` (sin sesión) antes de que `getSession()` recupere la sesión persistida; se limpia la caché y se muestra el login durante unos instantes. |
| Causa | Patrón de inicialización anterior a `INITIAL_SESSION`, mantenido por compatibilidad. |
| Corrección propuesta | Inicializar el estado únicamente desde `onAuthStateChange` (`INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`) o esperar la primera emisión antes de consultar. Limpiar la caché solo en `SIGNED_OUT` explícito. |
| Validación | Prueba manual con recarga en frío y con token expirado: no debe haber parpadeo del login ni limpiezas de caché espurias. Prueba automatizada del provider con eventos simulados. |
| Dependencias | TEST-01. |

### AUTH-03 · Sin recuperación de contraseña ni tratamiento global de sesión expirada

| Campo | Contenido |
|---|---|
| Categoría | Autenticación |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/features/auth/LoginPage.tsx` líneas 45-113 no ofrece enlace de recuperación. `src/features/auth/auth-context.ts` solo expone `signIn` y `signOut`. La expiración se maneja por mensaje en `src/features/tallas/tallas-api.ts` línea 39 (`PGRST301`) y no hay redirección automática. |
| Descripción | No existe flujo de «olvidé mi contraseña» ni de cambio de contraseña. Tampoco hay un interceptor que detecte sesión inválida o refresh token revocado y fuerce el cierre de sesión. |
| Impacto | Los usuarios dependen del administrador para recuperar el acceso. Una sesión invalidada deja la interfaz en estado autenticado hasta que una operación falla, mostrando errores locales en lugar de redirigir al login. |
| Escenario | Un administrador revoca la sesión de un empleado; el empleado sigue viendo el panel y solo descubre el problema al intentar guardar una talla. |
| Causa | Alcance inicial limitado al login; no se implementaron flujos complementarios. |
| Corrección propuesta | Añadir `resetPasswordForEmail` y la pantalla de definición de contraseña. Centralizar el manejo de `401`/`PGRST301` en la capa de datos para emitir `signOut` + redirección, y escuchar `TOKEN_REFRESHED`/`SIGNED_OUT`. |
| Validación | Solicitar recuperación con un correo válido e inválido; revocar una sesión desde el panel y comprobar la redirección automática al login. |
| Dependencias | AUTH-01 (para que el administrador gestione usuarios), DOC-01. |

### DATA-01 · Modelo de datos del negocio inexistente

| Campo | Contenido |
|---|---|
| Categoría | Datos |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | Sondeo REST con la clave publicable: `productos`, `tipos_de_prenda`, `pedidos`, `clientes`, `pagos`, `cuentas`, `cuentas_bancarias`, `productos_tallas`, `medidas`, `transacciones`, `comprobantes` y `colegios` responden `PGRST205`. Solo existen `empresas` y `tallas`. En `supabase/migrations/` hay un único archivo. `src/types/database.ts` declara únicamente esas dos tablas. |
| Descripción | El modelo descrito en el README anterior (empresas/colegios, tipos de prenda, productos, tallas con precio, pedidos, clientes, medidas, cuentas, pagos, transacciones) no existe. Solo hay un catálogo de tallas sin relación con nada. |
| Impacto | Bloquea la funcionalidad central del producto. No hay integridad referencial entre pedidos y pagos porque esas entidades no existen. Cualquier desarrollo posterior parte sin esquema ni migraciones de referencia. |
| Escenario | Se intenta implementar «Pedidos»: no hay tablas de clientes, productos ni precios, ni relaciones que garanticen la consistencia de importes. |
| Causa | El proyecto se encuentra en la primera entrega (estructura visual, login y tallas). |
| Corrección propuesta | Diseñar el modelo completo con claves, restricciones e índices antes de implementar los módulos; versionarlo como migraciones; generar tipos desde Supabase; definir la matriz de permisos por tabla. |
| Validación | Migraciones aplicables desde cero en un proyecto de prueba, con ERD generado y pruebas de integridad (FK, unicidad, importes no negativos). |
| Dependencias | AUTH-01, RLS-01, DATA-05, TEST-02. |

### DATA-02 · `update` y `delete` sin verificar filas afectadas

| Campo | Contenido |
|---|---|
| Categoría | Datos / Integridad |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/features/tallas/tallas-api.ts` líneas 67-71 (`updateTalla`) y 73-77 (`deleteTalla`): se ejecuta `.update().eq('id', id)` y `.delete().eq('id', id)` comprobando solo `error`. No se usa `.select()` ni se verifica el número de filas. `TallasPage.tsx` líneas 84-88 y 101-102 muestran `toast.success` incondicionalmente cuando no hay excepción. |
| Descripción | PostgREST devuelve éxito con cero filas cuando la operación no afecta a ningún registro (por RLS, por un `id` inexistente o por una condición que no coincide). El código no lo distingue de una actualización real. |
| Impacto | La interfaz confirma operaciones que no se realizaron. En un módulo financiero, el mismo patrón produciría descuadres silenciosos. |
| Escenario | Una política RLS impide editar una talla concreta; el usuario guarda, ve «Talla actualizada» y el dato sigue igual. |
| Causa | Se asume que la ausencia de `error` implica éxito. |
| Corrección propuesta | Encadenar `.select('id')` y exigir al menos una fila; lanzar un error explícito («no existe o no tienes permisos») cuando el resultado esté vacío. Aplicar el mismo criterio en todos los módulos futuros. |
| Validación | Prueba con `id` inexistente y con usuario sin permiso: debe mostrarse error y no un mensaje de éxito. |
| Dependencias | AUTH-01, TEST-02. |

### DATA-03 · Validación UI/DB desalineada y unicidad sensible a mayúsculas

| Campo | Contenido |
|---|---|
| Categoría | Datos |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/features/tallas/talla-schema.ts` líneas 4-12 limita a 40 caracteres con `TALLA_NOMBRE_MAX_LENGTH`. `supabase/migrations/20261211000000_create_tallas.sql` línea 22 solo valida `length(btrim(nombre)) > 0`; no hay límite superior ni normalización. La restricción `tallas_nombre_unique` (línea 21) es sensible a mayúsculas y a espacios internos. |
| Descripción | La base de datos acepta valores que la interfaz rechaza y permite duplicados lógicos (`S` y `s`, `M` y `M `). La validación real depende del cliente, no del esquema. |
| Impacto | Catálogo inconsistente si se escribe por API o por un futuro importador; precios o medidas asociados a tallas duplicadas. |
| Escenario | Se inserta `XL` y `xl` por API; ambas pasan la restricción `unique` y aparecen como tallas distintas en los pedidos. |
| Causa | El esquema SQL se redactó como mínimo funcional y la normalización se delegó al formulario. |
| Corrección propuesta | Añadir `check (char_length(btrim(nombre)) between 1 and 40)` y un índice único sobre `lower(btrim(nombre))`. Normalizar en el servidor (trigger o columna generada) y mantener la validación de Zod como espejo. |
| Validación | Inserciones por API con 41 caracteres y con `s`/`S` deben fallar con `23514`/`23505`. |
| Dependencias | DATA-01, TEST-02. |

### DATA-04 · Tipos de base de datos escritos a mano, no generados

| Campo | Contenido |
|---|---|
| Categoría | Datos / Calidad |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/types/database.ts` líneas 1-65 declara `Database` manualmente. No hay script de generación (`supabase gen types`) ni `supabase/config.toml`; Supabase CLI no está instalado. `Relationships: []` en ambas tablas y `Insert`/`Update` permiten enviar `id` y `created_at` desde el cliente. |
| Descripción | El contrato TypeScript no se deriva del esquema real. Se escribió a partir de la migración y ya no puede comprobarse contra el remoto. |
| Impacto | Deriva silenciosa: una columna nueva, renombrada o eliminada en la base de datos no rompe la compilación. El tipado da una falsa sensación de seguridad. |
| Escenario | Se añade `updated_at` en SQL; el frontend sigue sin conocerla y nadie detecta el desfase hasta producción. |
| Causa | No se adoptó el flujo de generación de tipos de Supabase. |
| Corrección propuesta | Instalar Supabase CLI, enlazar el proyecto y generar `src/types/database.ts` con `supabase gen types typescript --linked`. Añadir el comando a los scripts y regenerar tras cada migración. Restringir `Insert`/`Update` a las columnas realmente editables. |
| Validación | Regenerar tipos y comprobar que `tsc -b` sigue en verde; comparar el diff con el esquema remoto. |
| Dependencias | DATA-05, OPS-01. |

### DATA-05 · Drift de esquema: `empresas` existe sin migración versionada

| Campo | Contenido |
|---|---|
| Categoría | Datos / Operaciones |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `GET /rest/v1/empresas` responde `42501` (la tabla existe); en `supabase/migrations/` solo hay `20261211000000_create_tallas.sql`. El commit `569002a` menciona «se creo la tabla empresas», pero no hay DDL en el repositorio. No hay historial de migraciones consultable (sin CLI ni acceso administrativo). |
| Descripción | El esquema remoto no se puede reconstruir desde el repositorio. La tabla `empresas` se creó fuera del control de versiones y se desconoce su DDL real (columnas, restricciones, RLS). |
| Impacto | Imposible crear un entorno nuevo equivalente, auditar políticas o revertir cambios. Riesgo de que `tallas` también se haya aplicado con variaciones respecto al archivo. |
| Escenario | Se necesita un entorno de pruebas; al aplicar las migraciones del repo no aparece `empresas` y la aplicación falla en un módulo que la use. |
| Causa | Uso del editor SQL de Supabase sin flujo de migraciones. |
| Corrección propuesta | Exportar el DDL real de `empresas` y añadirlo como migración base; adoptar Supabase CLI con `supabase migration new`, `db push` en entornos controlados y `migration list` para verificar el historial. |
| Validación | `supabase db reset` en un proyecto local debe reproducir exactamente las tablas, restricciones y políticas del remoto. |
| Dependencias | DATA-01, DATA-04, TEST-02. |

### ARCH-01 · La capa de datos lanza mensajes de interfaz y pierde códigos de error

| Campo | Contenido |
|---|---|
| Categoría | Arquitectura |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/features/tallas/tallas-api.ts` líneas 22-48 (`describeTallasError`) traduce códigos de PostgREST a textos en español; líneas 56, 64, 70 y 76 lanzan `new Error(mensaje)`. `TallasPage.tsx` líneas 12-14 y 92-94 muestran `error.message` directamente en un `toast`. |
| Descripción | La capa de acceso a datos conoce el texto que verá el usuario y destruye la información estructurada (código, `hint`, `details`, estado HTTP). No hay una capa de presentación que decida el mensaje. |
| Impacto | No se puede diferenciar programáticamente un error de permisos de uno de red para, por ejemplo, cerrar sesión o reintentar. Duplicar mensajes en cada módulo es inevitable. La lógica de traducción queda acoplada al transporte. |
| Escenario | Se quiere detectar globalmente `PGRST301` para forzar `signOut`; la información ya se perdió y solo queda un texto. |
| Causa | Simplicidad inicial: una única función resuelve traducción y lanzamiento. |
| Corrección propuesta | Definir un tipo de error de dominio (`{ code, kind, message }`) o una clase propia que conserve el código original. Traducir a texto en el componente o en un mapa de mensajes compartido. Centralizar el tratamiento de sesión expirada. |
| Validación | Prueba unitaria de la capa de datos que verifique que el error conserva `code` y que el componente decide el mensaje. |
| Dependencias | TEST-01, AUTH-03. |

### ARCH-02 · Rutas internas derivadas de `NAV_ITEMS`

| Campo | Contenido |
|---|---|
| Categoría | Arquitectura |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/App.tsx` línea 10: `const PENDING_MODULES = NAV_ITEMS.filter((item) => item.path !== DEFAULT_ROUTE)`; líneas 24-30 generan automáticamente una ruta `ModulePlaceholder` por cada elemento de navegación. `src/components/navigation.ts` líneas 13-44 mezcla etiqueta, descripción, icono y ruta. |
| Descripción | La navegación es la única fuente de verdad de las rutas. No hay registro explícito de rutas ni distinción entre «módulo implementado» y «módulo pendiente». |
| Impacto | Cualquier entrada nueva en `NAV_ITEMS` crea una ruta pública implícita, aunque el módulo no exista o no deba ser accesible. Además, la ruta se acopla a la metadata visual y no se pueden añadir rutas sin entrada de menú (detalle, edición, subrutas). |
| Escenario | Se añade «Reportes» a `NAV_ITEMS` para el menú; la ruta `/reportes` queda accesible con un placeholder para todos los usuarios. |
| Causa | Optimización para evitar duplicar la lista de módulos pendientes. |
| Corrección propuesta | Declarar las rutas explícitamente en `App.tsx` (o en un registro de rutas separado) y filtrar el menú por permisos. Mantener `NAV_ITEMS` como configuración visual, no como definición de rutas. |
| Validación | Añadir una entrada de menú sin ruta no debe publicar una URL; las rutas deben poder probarse una a una. |
| Dependencias | AUTH-01. |

### ARCH-03 · Ausencia de Error Boundary

| Campo | Contenido |
|---|---|
| Categoría | Arquitectura |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | Búsqueda en `src/`: sin `ErrorBoundary`, `componentDidCatch` ni `Suspense`. `src/main.tsx` líneas 19-40 monta `App` directamente. `src/lib/supabase.ts` líneas 7-11 lanzan un error durante la importación si faltan variables. |
| Descripción | No existe ningún límite de error en el árbol de React ni en el punto de montaje. Un error de render o una promesa rechazada no controlada deja la aplicación en blanco sin mensaje ni recuperación. |
| Impacto | Ante cualquier fallo inesperado, el usuario ve una pantalla vacía. En un panel administrativo esto puede interpretarse como pérdida de datos. |
| Escenario | Un registro con un valor inesperado provoca una excepción en un componente de tabla; toda la aplicación desaparece hasta recargar. |
| Causa | El andamiaje inicial de Vite no incluye límites de error. |
| Corrección propuesta | Añadir un `ErrorBoundary` de nivel superior (y opcional por módulo) con mensaje, registro del error y botón de recarga. Envolver también el arranque para capturar el fallo de configuración de Supabase. |
| Validación | Forzar una excepción en un componente de prueba y comprobar que se muestra la pantalla de error y que el resto de la aplicación sigue operativa. |
| Dependencias | CODE-06, TEST-01. |

### ARCH-04 · Adaptador Zod–React Hook Form propio con soporte limitado

| Campo | Contenido |
|---|---|
| Categoría | Arquitectura / Calidad |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `src/lib/zod-resolver.ts` líneas 8-30: implementación manual de `Resolver`. Solo usa el primer segmento de `issue.path` (línea 21) y descarta los errores cuyo primer segmento no sea `string` (línea 23). En caso de error devuelve `values: {}` (línea 28) y fuerza el tipo con `as FieldErrors<TValues>`. Se usa en `LoginPage.tsx` línea 28 y `TallaFormModal.tsx` línea 22. No está instalado `@hookform/resolvers`. |
| Descripción | Se reimplementa un adaptador que ya existe como librería mantenida. La versión propia no soporta campos anidados, arrays ni errores a nivel de objeto (`refine` sobre el esquema completo), y devuelve un objeto vacío como valores en caso de fallo. |
| Impacto | Los formularios futuros con estructuras anidadas (medidas, líneas de pedido) mostrarán errores en el campo equivocado o ninguno. La conversión forzada de tipos oculta incompatibilidades. |
| Escenario | Un esquema con `medidas: { largo: ... }` produce el error en la clave `medidas` en lugar de en `medidas.largo`, y el input no lo muestra. |
| Causa | Se evitó añadir una dependencia, pero se asumió su complejidad. |
| Corrección propuesta | Evaluar `@hookform/resolvers/zod` (compatible con Zod 4) o, si se mantiene el adaptador, soportar rutas anidadas, errores raíz y devolver los valores originales. Añadir pruebas unitarias del resolver. |
| Validación | Pruebas con esquemas planos, anidados, arrays y `refine` de objeto; el mensaje debe aparecer en el campo correcto. |
| Dependencias | TEST-01. |

### PERF-01 · Bundle único de 688,61 kB sin división por rutas

| Campo | Contenido |
|---|---|
| Categoría | Rendimiento |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `npm run build` genera `dist/assets/index-BLRcSQeO.js` de 688,61 kB (201,47 kB gzip) y Vite emite el aviso «Some chunks are larger than 500 kB after minification». `src/App.tsx` líneas 3-8 importan todas las páginas de forma estática; no hay `React.lazy` ni `import()` dinámico. |
| Descripción | Toda la aplicación, incluidas las librerías, se entrega en un único chunk. No hay división por rutas ni carga diferida de módulos. |
| Impacto | El usuario descarga y ejecuta código de todos los módulos al entrar, incluso de los que son placeholders. El tiempo de carga inicial crecerá de forma lineal con cada módulo nuevo. |
| Escenario | Al añadir Pedidos y Finanzas con sus librerías, el bundle inicial superará el megabyte y afectará a conexiones móviles lentas. |
| Causa | Estructura inicial sin estrategia de code splitting. |
| Corrección propuesta | Convertir las páginas en `lazy()` con `Suspense`, separar vendors (`react`, `supabase`, `query`, `zod`) mediante `manualChunks`, y medir con `vite build --debug` o el análisis de Rollup. |
| Validación | El bundle inicial debe quedar por debajo de 500 kB y las rutas deben cargarse bajo demanda; comparar tamaños antes y después. |
| Dependencias | ARCH-03 (fallback de Suspense), OPS-01. |

### TEST-01 · Sin framework ni pruebas automatizadas

| Campo | Contenido |
|---|---|
| Categoría | Pruebas |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `package.json` líneas 6-10: scripts `dev`, `build`, `lint`, `preview`; no existe `test`. No hay Vitest, Jest, Testing Library ni Playwright en dependencias. No hay archivos `*.test.*` ni `*.spec.*`. |
| Descripción | No hay ninguna prueba automatizada. Las únicas verificaciones son lint, typecheck y build. |
| Impacto | Cualquier cambio en autenticación, caché o CRUD puede romper comportamiento sin detectarse. La regresión se descubre en uso real. |
| Escenario | Se modifica `tallasKeys` o la invalidación; nada detecta que la tabla deja de refrescarse tras guardar. |
| Causa | El proyecto se inició sin configuración de pruebas. |
| Corrección propuesta | Adoptar Vitest + React Testing Library (compatible con Vite 8) para unidad y componentes, y Playwright para flujos críticos. Añadir `npm test` y `npm run test:e2e`. |
| Validación | La suite debe ejecutarse en local y en CI con un umbral mínimo de cobertura en autenticación, caché y CRUD. |
| Dependencias | OPS-01, TEST-02. |

### TEST-02 · Sin verificación de RLS ni de autorización

| Campo | Contenido |
|---|---|
| Categoría | Pruebas / RLS |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | No existen pruebas ni scripts de verificación de políticas. El único artefacto SQL es `supabase/migrations/20261211000000_create_tallas.sql`. No hay proyecto local de Supabase (`supabase/config.toml` ausente). |
| Descripción | Las políticas RLS y la matriz de roles no se prueban. La auditoría solo pudo verificar que `anon` recibe `42501` y que las tablas existen; no pudo comprobar el comportamiento por rol. |
| Impacto | Una política mal escrita puede pasar inadvertida hasta producción. No hay forma de demostrar que la matriz de permisos se cumple. |
| Escenario | Se ajusta una política y un rol obtiene escritura indebida; ninguna prueba lo detecta. |
| Causa | Ausencia de entorno local y de estrategia de pruebas de base de datos. |
| Corrección propuesta | Levantar Supabase local (`supabase start`), aplicar migraciones y ejecutar pruebas SQL/HTTP con tokens de cada rol. Integrarlas en CI contra un proyecto efímero. |
| Validación | Suite que compruebe por rol SELECT/INSERT/UPDATE/DELETE en cada tabla, incluyendo `anon`. |
| Dependencias | TEST-01, DATA-05, AUTH-01, RLS-01. |

### OPS-01 · Sin CI/CD

| Campo | Contenido |
|---|---|
| Categoría | Operaciones |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | No existe directorio `.github/` ni workflows de GitLab/CircleCI. `git ls-files` no incluye ningún archivo de CI. Las verificaciones (lint, build) solo se ejecutan manualmente. |
| Descripción | No hay integración ni entrega continua. Nada impide subir código que no compila, no pasa el lint o rompe una prueba (que tampoco existe). |
| Impacto | La calidad depende de la disciplina local. Al incorporar más desarrolladores, el riesgo de regresiones aumenta. |
| Escenario | Se hace push de un cambio con un error de tipos; el build de producción falla al desplegar. |
| Causa | Proyecto en fase inicial sin infraestructura de CI. |
| Corrección propuesta | Añadir un workflow que ejecute `npm ci`, `npm run lint`, `npx tsc -b`, `npm run build` y, cuando existan, las pruebas. Bloquear el merge si falla. |
| Validación | Un pull request con un error de tipos debe fallar el workflow. |
| Dependencias | TEST-01. |

### OPS-02 · Sin configuración de despliegue ni rewrite SPA

| Campo | Contenido |
|---|---|
| Categoría | Operaciones |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | No hay `vercel.json`, `netlify.toml`, `_redirects`, `Dockerfile` ni workflow de despliegue. `src/main.tsx` línea 22 usa `BrowserRouter`; no se define `basename`. |
| Descripción | No se conoce ni se controla el entorno de publicación. Con `BrowserRouter`, cualquier acceso directo a `/tallas` requiere que el hosting devuelva `index.html`; sin esa regla, el usuario recibe 404. |
| Impacto | Los enlaces profundos y las recargas fallan según el hosting. No hay separación verificable entre desarrollo, pruebas y producción. |
| Escenario | Se comparte el enlace `/tallas`; al abrirlo en una pestaña nueva el servidor responde 404. |
| Causa | El despliegue se gestiona fuera del repositorio. |
| Corrección propuesta | Incorporar la configuración del hosting elegido con rewrite a `/index.html`, variables por entorno y cabeceras (SEC-02). Documentar el procedimiento y los entornos. |
| Validación | Acceso directo a `/tallas`, `/login` y una ruta inexistente debe servir la SPA; el build de producción debe funcionar con las variables del entorno. |
| Dependencias | SEC-02, OPS-01. |

### DOC-01 · El README en `HEAD` describía módulos y RBAC inexistentes

| Campo | Contenido |
|---|---|
| Categoría | Documentación |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `git show HEAD:README.md` (138 líneas) presenta como existentes «Gestión Avanzada de Pedidos», «Gestión Financiera», «Dashboard Principal», «Sistema de borradores», «Comprobantes de pago», «Cloud Functions» y una matriz RBAC por entidad. El código solo implementa autenticación, shell y Tallas; las tablas de pedidos, pagos, cuentas y roles no existen (`PGRST205`). En el árbol de trabajo el archivo estaba vacío antes de esta auditoría. |
| Descripción | La documentación principal describía el producto objetivo como si estuviera construido. No distinguía implementado, parcial y pendiente. |
| Impacto | Induce a decisiones erróneas sobre el estado del proyecto y dificulta la incorporación de desarrolladores. Un lector podría asumir que existe RBAC y que hay datos financieros protegidos. |
| Escenario | Un nuevo desarrollador asume que existen las tablas de pedidos y diseña integraciones sobre ellas. |
| Causa | El README se redactó como visión de producto, sin marcar el estado real. |
| Corrección propuesta | Mantener el README como descripción verificable, con secciones separadas para implementado, parcial y pendiente, y remitir a este documento para los riesgos. Se reescribió durante esta auditoría; queda pendiente su revisión y aprobación por el equipo. |
| Validación | Revisión cruzada: cada módulo documentado debe poder señalarse en el código y en el esquema; lo no implementado debe estar marcado como pendiente. |
| Dependencias | AUTH-01, DATA-01. |

### DOC-02 · Memory Bank desactualizado: afirma que `tallas` no existe

| Campo | Contenido |
|---|---|
| Categoría | Documentación / Memory Bank |
| Severidad | Media |
| Estado | Pendiente |
| Evidencia | `memory-bank/index.md` línea 17 afirma que `public.tallas` «no existe» con respuesta `PGRST205`; `memory-bank/active-context.md` líneas 15-17 lo repite como bloqueo. La comprobación actual `GET /rest/v1/tallas` devuelve `42501` («permission denied for table tallas»), lo que demuestra que la tabla existe y que `anon` no tiene privilegios. `empresas` también existe. |
| Descripción | La memoria registró un estado anterior al que ya no corresponde. El CRUD ya no está bloqueado por ausencia de tabla, sino por falta de verificación con un usuario autorizado. |
| Impacto | El siguiente desarrollador partiría de una premisa falsa y podría intentar crear una tabla que ya existe, o descartar el módulo por un bloqueo inexistente. |
| Causa | La memoria se actualizó con el resultado de una comprobación puntual y no se revisó después de crear la tabla en el proyecto remoto. |
| Corrección propuesta | Corregir `index.md` y `active-context.md` con el estado verificado (tabla existente, políticas no auditables), registrar la fecha y mantener la regla de verificación antes de afirmar un bloqueo. Se actualizó durante esta auditoría. |
| Validación | La memoria debe coincidir con una comprobación REST repetible y fechada; el bloqueo declarado debe ser reproducible. |
| Dependencias | DATA-05. |

---

## 6. Prioridad 4 — Hallazgos bajos

### CACHE-01 · `queryClient.clear()` global ante cualquier cierre de sesión

| Campo | Contenido |
|---|---|
| Categoría | Caché |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/features/auth/AuthProvider.tsx` línea 50: `queryClient.clear()` dentro del callback cuando no hay sesión (incluido `INITIAL_SESSION` anónimo); línea 90: otra llamada en `signOut()`. No se usa `removeQueries` ni un filtro por usuario. |
| Descripción | Se vacía toda la caché en lugar de eliminar solo las consultas del usuario que cierra sesión. El doble borrado es redundante. |
| Impacto | Pérdida de datos precargados que podrían reutilizarse (por ejemplo, catálogos públicos) y trabajo extra tras el arranque anónimo. No hay fuga de datos: la separación por `userId` en las claves es correcta. |
| Escenario | Un usuario cierra sesión y vuelve a entrar; se descargan de nuevo todas las consultas aunque algunas no dependieran de la sesión. |
| Causa | Medida de seguridad conservadora sin optimizar el alcance. |
| Corrección propuesta | En `SIGNED_OUT`, ejecutar `queryClient.removeQueries({ predicate: ... })` para las claves del usuario saliente y mantener intactas las consultas públicas. Evitar el borrado en `INITIAL_SESSION` anónimo. |
| Validación | Prueba de cambio de usuario: ninguna consulta del usuario anterior permanece; las consultas públicas conservan su caché. |
| Dependencias | AUTH-02. |

### CODE-01 · Detección de errores de red por expresión regular sobre el mensaje

| Campo | Contenido |
|---|---|
| Categoría | Calidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/features/tallas/tallas-api.ts` líneas 43-45: `/failed to fetch\|networkerror\|fetch failed/i.test(error.message)`. |
| Descripción | El tipo de error de red se deduce del texto del mensaje, que depende del navegador, del runtime y de la versión de PostgREST. |
| Impacto | Un cambio de mensaje o un idioma distinto del navegador hace que el error se clasifique como genérico; el usuario pierde la indicación de reintentar. |
| Escenario | Chrome devuelve `Load failed`; la expresión regular no coincide y se muestra «No se pudieron cargar las tallas» en lugar de un mensaje de conectividad. |
| Causa | No se comprueba `error instanceof TypeError` ni el estado de la respuesta. |
| Corrección propuesta | Comprobar el tipo de excepción (`TypeError` de `fetch`), `error.code` de PostgREST y el estado HTTP; reservar el texto solo como último recurso. |
| Validación | Prueba con la red desactivada y con una respuesta 500 del servidor: deben producirse mensajes distintos y correctos. |
| Dependencias | ARCH-01, TEST-01. |

### CODE-02 · Recursos estáticos sin uso

| Campo | Contenido |
|---|---|
| Categoría | Calidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/assets/hero.png` (13.057 bytes), `src/assets/react.svg` (4.126), `src/assets/vite.svg` (8.709) y `public/icons.svg` (5.031) no se referencian en ningún archivo (`index.html` solo usa `/favicon.svg`; la búsqueda no encuentra importaciones). Se copian a `dist/` en el build. |
| Descripción | Quedan restos de la plantilla de Vite y un sprite de iconos no utilizado. |
| Impacto | Ruido en el repositorio y peso innecesario en el artefacto de despliegue. |
| Escenario | Un desarrollador busca el origen de un icono y encuentra un archivo que no se usa. |
| Causa | No se limpiaron los recursos del andamiaje. |
| Corrección propuesta | Eliminar los archivos no referenciados en una tarea específica, verificando antes que no se usan dinámicamente. |
| Validación | `npm run build` sin errores y comparación del contenido de `dist/`. |
| Dependencias | Ninguna. |

### CODE-03 · `index.html` con `lang="en"` y sin metadatos descriptivos

| Campo | Contenido |
|---|---|
| Categoría | Calidad / Accesibilidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `index.html` línea 2: `<html lang="en">`; no hay `<meta name="description">`, `theme-color` ni `referrer`. Toda la interfaz está en español. |
| Descripción | El idioma declarado no coincide con el contenido y faltan metadatos básicos. |
| Impacto | Lectores de pantalla y traducción automática usan la pronunciación inglesa; los buscadores no obtienen descripción. |
| Escenario | Un lector de pantalla pronuncia el formulario de acceso con reglas del inglés. |
| Causa | Plantilla de Vite sin adaptar. |
| Corrección propuesta | Cambiar a `lang="es"` y añadir `meta description`, `theme-color` y `referrer` coherentes con SEC-02. |
| Validación | Validación HTML y revisión con un lector de pantalla. |
| Dependencias | SEC-02. |

### CODE-04 · Hojas de estilo globales duplicadas

| Campo | Contenido |
|---|---|
| Categoría | Calidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/index.css` líneas 1-24 y `src/styles/base.css` líneas 62-86 definen ambos `box-sizing`, `* { margin: 0; padding: 0 }`, `body { font-family, background, color, -webkit-font-smoothing }`. `src/main.tsx` líneas 7-13 importa `index.css` y después `base.css`, por lo que `base.css` sobrescribe fuentes y colores (`#f8f8fa` frente a `var(--paper)` `#f6f6f7`). |
| Descripción | Hay dos resets globales con valores distintos. El resultado depende del orden de importación, que es implícito. |
| Impacto | Cambios de estilo aparentemente inocuos en `index.css` no tienen efecto; el orden de carga puede romperse al dividir CSS. |
| Escenario | Se ajusta el color de fondo en `index.css` y no se refleja en la aplicación. |
| Causa | Convivencia del `index.css` de la plantilla con el sistema visual posterior. |
| Corrección propuesta | Consolidar el reset en `base.css` (o en un `reset.css` único), eliminar duplicados y dejar `index.css` solo con el import o con reglas no solapadas. |
| Validación | Inspección del CSS generado: una sola definición de `body` y de `box-sizing`; comparación visual antes y después. |
| Dependencias | Ninguna. |

### CODE-05 · Comentario de `--content-gutter` incoherente con su valor real

| Campo | Contenido |
|---|---|
| Categoría | Calidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/styles/content-gutters.css` líneas 2-4 documentan «≥2000px → 48px», pero la declaración de la línea 4 es `clamp(16px, 3vw + 10px, 70px)`, cuyo máximo es 70px. |
| Descripción | La documentación interna del token no coincide con el valor. |
| Impacto | Un desarrollador que calcule maquetas con el comentario obtendrá medidas incorrectas en pantallas grandes. |
| Escenario | Se diseña un contenedor asumiendo 48px de margen y se obtienen 70px en un monitor 4K. |
| Causa | El valor se ajustó sin actualizar el comentario. |
| Corrección propuesta | Corregir el comentario o alinear el `clamp` con la intención documentada. |
| Validación | Revisión en 320, 768, 1280, 1920 y 2560 px. |
| Dependencias | Ninguna. |

### CODE-06 · Mensaje de error genérico cuando faltan variables de entorno

| Campo | Contenido |
|---|---|
| Categoría | Calidad / Diagnóstico |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/lib/supabase.ts` líneas 7-11: si falta `VITE_SUPABASE_URL` o `VITE_SUPABASE_PUBLISHABLE_KEY`, lanza `new Error('Error al conectarse a la base de datos')`, sin indicar qué variable falta. El error se produce en tiempo de importación y deja la página en blanco (ARCH-03). |
| Descripción | El mensaje mezcla configuración con conectividad y no ayuda a diagnosticar. |
| Impacto | Un desarrollador nuevo puede perder tiempo comprobando la red cuando el problema es un `.env` incompleto. |
| Escenario | Se clona el repositorio sin `.env`; la aplicación no arranca y solo muestra un mensaje genérico. |
| Causa | Mensaje pensado para el usuario final en un punto de configuración técnica. |
| Corrección propuesta | Validar las variables al arrancar y lanzar un error que nombre las variables ausentes (sin exponer valores), mostrado en una pantalla de configuración. Documentar en el README y en `.env.example`. |
| Validación | Arranque sin `.env`, con una sola variable y con ambas: mensajes distintos y accionables. |
| Dependencias | ARCH-03, OPS-03. |

### CODE-07 · Tipo de icono derivado de `typeof Ruler`

| Campo | Contenido |
|---|---|
| Categoría | Calidad |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `src/components/navigation.ts` línea 3: `type NavIcon = typeof Ruler`. Se usa como tipo del campo `icon` de `NavItem` (línea 9). |
| Descripción | El tipo del icono se deduce de un componente concreto en lugar de declarar el contrato real (`LucideIcon` o el tipo exportado por la librería). |
| Impacto | Si el icono de referencia cambia de forma incompatible o se sustituye, el tipo deja de representar la intención. El nombre `NavIcon` sugiere un componente propio. |
| Escenario | Se actualiza `lucide-react` y `typeof Ruler` deja de ser asignable a otros iconos. |
| Causa | Comodidad para no importar el tipo de la librería. |
| Corrección propuesta | Importar el tipo oficial (`LucideIcon`) o definir `ComponentType<LucideProps>` y usarlo en `NavItem`. |
| Validación | `tsc -b` en verde y comprobación de que cualquier icono de la librería es asignable. |
| Dependencias | Ninguna. |

### DEP-01 · `date-fns` y `libphonenumber-js` declaradas sin uso

| Campo | Contenido |
|---|---|
| Categoría | Dependencias |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `package.json` líneas 15-16 declara `date-fns@^4.4.0` y `libphonenumber-js@^1.13.18` como dependencias de producción. La búsqueda en `src/` no encuentra importaciones de ninguna de las dos. `npm ls --depth=0` confirma su instalación (4.4.0 y 1.13.18). |
| Descripción | Se instalaron para funcionalidades previstas (fechas y teléfonos) que aún no existen. |
| Impacto | Superficie de dependencias y tiempo de instalación innecesarios; confusión sobre qué librería se usa realmente. En el build no se incluyen porque el tree-shaking las descarta, pero el lockfile las mantiene. |
| Escenario | Se implementa un formateo de fechas manual y se deja `date-fns` instalada sin uso. |
| Corrección propuesta | Retirarlas hasta que exista el módulo que las use, o documentar explícitamente su propósito y cuándo se incorporarán. |
| Validación | `rg "date-fns\|libphonenumber-js" src/` sin resultados tras la retirada; `npm ls` limpio. |
| Dependencias | DATA-01 (módulos de pedidos y clientes). |

### DEP-02 · Sin `engines` ni `.nvmrc` que fijen Node.js

| Campo | Contenido |
|---|---|
| Categoría | Dependencias / Operaciones |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `package.json` no contiene el campo `engines`; no existe `.nvmrc` ni `.node-version`. La auditoría se ejecutó con Node v22.22.3 y npm 10.9.8. `vite@8.4.2` exige Node `^20.19.0 \|\| >=22.12.0` según su `package.json` transitivo. |
| Descripción | No se declara la versión mínima de Node. |
| Impacto | Un entorno con Node antiguo falla al instalar o compilar sin un mensaje claro. Los resultados pueden diferir entre desarrolladores. |
| Escenario | Un compañero usa Node 18; `npm run build` falla por incompatibilidad de Vite. |
| Corrección propuesta | Añadir `"engines": { "node": ">=22.12.0" }` y un `.nvmrc` con la versión usada; documentarlo en el README. |
| Validación | `npm install` en una versión inferior debe avisar; el README debe indicar la versión. |
| Dependencias | OPS-01. |

### OPS-03 · Sin `.env.example` ni validación documentada del entorno

| Campo | Contenido |
|---|---|
| Categoría | Operaciones |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | No existe `.env.example` (`git ls-files` no lo incluye). `.gitignore` línea 25 ignora `.env`; las variables se declaran solo en `src/vite-env.d.ts` líneas 3-6 y se usan en `src/lib/supabase.ts` líneas 4-5. |
| Descripción | No hay plantilla ni documento que indique qué variables se necesitan, con qué formato ni de dónde se obtienen. |
| Impacto | Cada nuevo entorno requiere adivinar la configuración; aumenta el riesgo de errores y de compartir valores por canales inseguros. |
| Escenario | Un desarrollador copia un `.env` de producción para trabajar en local. |
| Corrección propuesta | Añadir `.env.example` con nombres y descripciones (sin valores), documentar la obtención de la URL y la clave publicable, y validar el formato al arrancar (CODE-06). |
| Validación | Clonar el repositorio y completar el entorno solo con el README y `.env.example`. |
| Dependencias | CODE-06, OPS-02. |

### DATA-06 · `tallas` sin `updated_at` ni auditoría de autor

| Campo | Contenido |
|---|---|
| Categoría | Datos |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `supabase/migrations/20261211000000_create_tallas.sql` líneas 17-23: solo `id`, `nombre` y `created_at`. No hay `updated_at`, `created_by`, `updated_by` ni borrado lógico. `src/types/database.ts` líneas 26-46 reflejan esa estructura. |
| Descripción | No se registra cuándo ni quién modificó un registro, ni se conserva el histórico tras un borrado físico. |
| Impacto | Imposible auditar cambios en el catálogo o recuperar un registro eliminado por error. Con el RBAC futuro, no habrá trazabilidad por usuario. |
| Escenario | Se elimina una talla por error y no hay forma de saber quién lo hizo ni cuándo. |
| Corrección propuesta | Añadir `updated_at` con trigger, `created_by`/`updated_by` referenciando `auth.uid()` y evaluar borrado lógico (`deleted_at`) para catálogos referenciados por pedidos. |
| Validación | Crear, editar y borrar con dos usuarios distintos; el historial debe reflejar autor y fecha. |
| Dependencias | AUTH-01, DATA-01. |

### DOC-03 · Memory Bank y reglas no versionados en Git

| Campo | Contenido |
|---|---|
| Categoría | Documentación |
| Severidad | Baja |
| Estado | Pendiente |
| Evidencia | `.gitignore` líneas 27-28 ignoran `.clinerules` y `memory-bank`; `git ls-files` no los incluye. `memory-bank/index.md` línea 3 lo declara intencionadamente («excluida de Git»). |
| Descripción | La memoria y las reglas existen solo en el equipo local. No hay historial, revisión ni distribución al equipo. |
| Impacto | Se pierden si cambia el equipo o el disco; otros desarrolladores no reciben las reglas ni el contexto. La documentación del README referencia un Memory Bank que no está en el repositorio. |
| Escenario | Un nuevo desarrollador clona el proyecto y no tiene ni reglas ni memoria. |
| Causa | Decisión deliberada de mantenerlas fuera del repositorio. |
| Corrección propuesta | Decidir explícitamente: versionarlas en un repositorio interno o mantenerlas fuera y documentar en el README que son locales. Evitar que el README dependa de ellas para comprender el sistema. |
| Validación | El README debe ser autosuficiente; la ausencia de `.clinerules` no debe impedir el desarrollo. |
| Dependencias | DOC-01. |

---

## 7. Hallazgos informativos

### AUTH-04 · Deshabilitación de cuentas solo desde el panel de Supabase

| Campo | Contenido |
|---|---|
| Categoría | Autorización / Operaciones |
| Severidad | Informativa |
| Estado | Pendiente |
| Evidencia | `src/features/auth/AuthProvider.tsx` líneas 21-23 traducen el código `user_banned`, lo que indica que el bloqueo se gestiona en Supabase. No hay módulo de usuarios ni de perfiles en `src/features`. |
| Descripción | La baja o suspensión de un empleado exige entrar al panel de Supabase y conocer el identificador de la cuenta. |
| Impacto | Proceso manual, sin registro en la aplicación y dependiente de personal con acceso administrativo. |
| Escenario | Un empleado deja la empresa; hasta que alguien lo recuerde, conserva el acceso y las políticas actuales le permiten operar. |
| Causa | No existe administración de usuarios en el producto. |
| Corrección propuesta | Incluir en el módulo de usuarios (Admin) el alta por invitación, el cambio de rol y la desactivación, con auditoría. Mantener el bloqueo de Supabase como respaldo. |
| Validación | Desactivar un usuario desde la aplicación debe impedir su siguiente inicio de sesión y conservar el histórico. |
| Dependencias | AUTH-01, DATA-01. |

### SEC-03 · Sesión persistida en `localStorage` sin controles compensatorios

| Campo | Contenido |
|---|---|
| Categoría | Seguridad |
| Severidad | Informativa |
| Estado | Pendiente |
| Evidencia | `src/lib/supabase.ts` líneas 13-16 crean el cliente sin opciones de almacenamiento; el valor por defecto de `@supabase/supabase-js` persiste la sesión en `localStorage` y refresca el token automáticamente. No se encontró ningún uso directo de `localStorage` en `src/` ni cabeceras CSP (SEC-02). |
| Descripción | Es el comportamiento estándar y aceptable para una SPA con Supabase, pero implica que el token de acceso y el de refresco son accesibles desde JavaScript del mismo origen. |
| Impacto | Un XSS exitoso podría exfiltrar la sesión. No se identificó un XSS explotable en el código actual, por lo que se registra como riesgo de endurecimiento, no como vulnerabilidad confirmada. |
| Escenario | Una futura dependencia vulnerable o una inyección en un campo renderizado sin escape permitiría leer `localStorage`. |
| Causa | Configuración por defecto del cliente. |
| Corrección propuesta | Mantener el comportamiento actual, pero añadir CSP estricta, evitar `dangerouslySetInnerHTML` (hoy no se usa), revisar dependencias en CI y valorar cookies `HttpOnly` solo si se incorpora un backend propio de sesión. |
| Validación | Prueba de CSP y revisión de dependencias; auditoría de XSS en formularios y renderizado. |
| Dependencias | SEC-02, DEP-03. |

### SEC-04 · Sin MFA ni política de contraseñas en la aplicación

| Campo | Contenido |
|---|---|
| Categoría | Seguridad |
| Severidad | Informativa |
| Estado | Pendiente |
| Evidencia | `GET /auth/v1/settings` muestra `passkeys_enabled: false` y no hay configuración de MFA en el repositorio. `LoginPage.tsx` no menciona segundo factor. La política de contraseñas depende de la configuración del proyecto Supabase, no verificable con la clave publicable. |
| Descripción | No hay segundo factor ni requisitos visibles de contraseña. |
| Impacto | Si las credenciales se filtran, el acceso es inmediato. Para un sistema con datos financieros será necesario un control adicional. |
| Escenario | Un empleado reutiliza una contraseña filtrada; un tercero entra con ella. |
| Causa | Alcance inicial del módulo de autenticación. |
| Corrección propuesta | Activar MFA por TOTP para roles administrativos y contables desde Supabase Auth; documentar la política de contraseñas; exigir cambio en el primer acceso. |
| Validación | Un usuario con MFA activo debe necesitar el segundo factor; las contraseñas débiles deben rechazarse según la política. |
| Dependencias | AUTH-01, AUTH-03. |

### DEP-03 · 254 dependencias y devtools experimentales para una SPA mínima

| Campo | Contenido |
|---|---|
| Categoría | Dependencias |
| Severidad | Informativa |
| Estado | Pendiente |
| Evidencia | `npm audit --json` informa 254 dependencias totales (28 prod, 227 dev, 29 optional). `package.json` líneas 30-32 incluyen `@vitejs/devtools`, `@vitejs/devtools-rolldown` y `@vitejs/devtools-vite` (0.8.x, experimentales). `vite.config.ts` líneas 6-9 activan `devtools` solo en `serve`. |
| Descripción | Gran parte del árbol proviene de ESLint, TypeScript y las devtools de Vite. Las devtools no se incluyen en el bundle de producción. |
| Impacto | Instalaciones más lentas y mayor superficie de actualización en desarrollo; no afecta al artefacto desplegado. |
| Escenario | Una actualización de Vite cambia la API de devtools y rompe el arranque de desarrollo. |
| Corrección propuesta | Mantener, pero fijar versiones y revisar el changelog al actualizar Vite; retirar las devtools si no se usan. |
| Validación | `npm ci` reproducible y `npm run dev` operativo tras actualizar. |
| Dependencias | DEP-02, OPS-01. |

---

## 8. Configuraciones y estados no verificables con el acceso disponible

| Elemento | Motivo | Cómo verificarlo |
|---|---|---|
| Políticas RLS efectivas de `tallas` y `empresas` | Sin `service_role` ni acceso SQL; la clave publicable solo revela `42501` para `anon` | Consultar `pg_policies` y `pg_class.relrowsecurity` desde el SQL Editor o con `supabase db lint` enlazado |
| Privilegios de `authenticated` sobre `empresas` | Requiere un usuario autenticado real | Iniciar sesión con una cuenta de cada rol y consultar cada tabla |
| Historial de migraciones aplicadas | Supabase CLI no instalado | `supabase migration list --linked` |
| Configuración de Auth (confirmación de correo, plantillas, caducidad de tokens, rate limits) | Solo se leen las opciones públicas de `/auth/v1/settings` | Panel de Supabase → Authentication → Settings |
| MFA, passkeys y proveedores OAuth | Solo se verificó su estado público (`false`) | Panel de Supabase → Authentication → Providers |
| Buckets y políticas de Storage | `GET /storage/v1/bucket` devuelve `[]` para `anon`; puede haber buckets privados | Panel de Supabase → Storage y `storage.objects` con rol administrativo |
| Cabeceras del hosting y CSP efectiva | No hay configuración de despliegue en el repositorio | `curl -I` al entorno publicado |
| Dominio de producción y separación de entornos | No documentados ni configurados en el repositorio | Revisar el proveedor de hosting |
| Edge Functions | No existe `supabase/functions` en el repositorio | Comprobar el panel de Supabase |
| Rate limiting de Auth y de PostgREST | Configuración del proyecto, no del código | Panel de Supabase y pruebas de carga controladas |

---

## 9. Orden recomendado de corrección

1. **Bloquear el acceso no autorizado:** deshabilitar el registro público (SEC-01) y sustituir las políticas permisivas (RLS-01).
2. **Modelo de identidad y roles:** crear `profiles`/roles, aplicar la matriz en RLS y en la interfaz (AUTH-01, AUTH-04).
3. **Diseñar el modelo de datos del negocio** con migraciones versionadas y tipos generados (DATA-01, DATA-04, DATA-05).
4. **Corregir integridad y validación:** filas afectadas, restricciones y normalización (DATA-02, DATA-03, DATA-06).
5. **Endurecer la autenticación:** inicialización determinista, recuperación de contraseña y sesión expirada (AUTH-02, AUTH-03, SEC-04).
6. **Establecer la base de pruebas y CI:** Vitest, Playwright, pruebas de RLS y workflow (TEST-01, TEST-02, OPS-01).
7. **Preparar el despliegue:** hosting, rewrite SPA, cabeceras y entornos (OPS-02, SEC-02, OPS-03).
8. **Deuda de arquitectura y calidad:** errores de dominio, Error Boundary, rutas explícitas, code splitting y limpieza (ARCH-01 a ARCH-04, PERF-01, CODE-01 a CODE-07, CACHE-01, DEP-01, DEP-02).
9. **Documentación:** validar el README reescrito y mantener el Memory Bank alineado (DOC-01, DOC-02, DOC-03).

---

## 10. Matriz de cumplimiento de las reglas del proyecto

Evaluación de `.clinerules/01-engineering-standards.md` y `.clinerules/02-memory-bank.md` contra el repositorio real. Resultados posibles: Cumple, Parcial, Incumple, No aplica.

### 10.1 Engineering Standards

| Requisito | Resultado | Evidencia | Observación |
|---|---|---|---|
| Arquitectura y separación de responsabilidades | Parcial | `src/features/tallas/tallas-api.ts:22-48`, `src/features/tallas/TallasPage.tsx:12-14` | La capa de datos conoce mensajes de UI y pierde códigos (ARCH-01) |
| Organización de carpetas por responsabilidad | Cumple | `src/components`, `src/features`, `src/lib`, `src/styles`, `src/types` | Estructura por dominio coherente |
| Nombres de archivos | Parcial | `AuthProvider.tsx` frente a `auth-context.ts`; `tallas-api.ts` | Convivencia de PascalCase y kebab-case sin convención escrita |
| Nombres de componentes | Cumple | `TallasPage`, `AppShell`, `ModulePlaceholder`, `TallaFormModal` | PascalCase y nombres del dominio |
| Nombres de hooks | Cumple | `useAuth`, `useTallasQuery`, `useCreateTalla`, `useUpdateTalla`, `useDeleteTalla` | Prefijo `use` y verbo descriptivo |
| Nombres de funciones y variables | Cumple | `fetchTallas`, `describeTallasError`, `visibleTallas`, `normalizedSearch` | Descriptivos, sin abreviaturas ambiguas |
| Nombres de tipos e interfaces | Parcial | `src/types/database.ts`, `src/components/navigation.ts:3` | `NavIcon = typeof Ruler` es un tipo derivado (CODE-07) |
| Convenciones de servicios y acceso a datos | Cumple | `tallas-api.ts` + `use-tallas.ts` | Patrón feature-local aplicado de forma consistente |
| Reutilización de componentes | Cumple | `Modal.tsx`, `ModulePlaceholder.tsx`, `AppShell.tsx` | Sin duplicación relevante de UI |
| Separación de presentación y lógica | Parcial | `TallasPage.tsx:65-107`, `tallas-api.ts:22-48` | ARCH-01 |
| Tipado y manejo de valores nulos | Parcial | `session?.user.id`, `data ?? []`, `types/database.ts` | Tipos de BD manuales (DATA-04) |
| Manejo de errores | Parcial | `AuthProvider.tsx:8-30`, `tallas-api.ts:22-48`, `TallasPage.tsx:92-106` | ARCH-01, DATA-02, CODE-01 |
| Validaciones | Parcial | `talla-schema.ts:6-12`, migración `:22` | La base de datos no replica el límite de 40 caracteres (DATA-03) |
| Seguridad | Incumple | `RouteGuards.tsx:17-29`, migración `:42-65`, `/auth/v1/settings` | SEC-01, AUTH-01, RLS-01 |
| Código duplicado | Parcial | `src/index.css:1-24` frente a `src/styles/base.css:62-86` | Reset duplicado (CODE-04) |
| Complejidad innecesaria | Cumple | Sin capas ni abstracciones especulativas en `src/` | KISS/YAGNI respetados |
| Legibilidad y mantenibilidad | Cumple | Mayor archivo TSX: `TallasPage.tsx` con 238 líneas | Nombres y flujo claros |
| Tamaño de archivos | Parcial | `src/styles/base.css` con 717 líneas | Supera las 500 recomendadas, por debajo de 1.000 |
| Gestión de dependencias | Parcial | `package.json:12-41` | DEP-01, DEP-02, DEP-03 |
| Rendimiento | Parcial | Build de 688,61 kB; `src/styles/base.css:1` | PERF-01, PERF-02 |
| Pruebas y verificaciones | Incumple | Sin script `test` ni archivos de prueba | TEST-01; lint, typecheck y build correctos |
| Comentarios y documentación | Parcial | Comentarios útiles en `use-tallas.ts`, `Modal.tsx`; README en `HEAD` desactualizado | DOC-01 |
| Uso de librerías existentes frente a implementación manual | Parcial | `src/lib/zod-resolver.ts:8-30` | Reimplementa `@hookform/resolvers` (ARCH-04) |
| Secretos y configuración sensible | Cumple | `.gitignore:25-28`; `.env` no versionado; sin `service_role` | Sin filtración detectada |
| Integridad y persistencia | Parcial | Migración `:17-23`; RLS `:42-65` | Sin FK, `updated_at` ni auditoría (DATA-01, DATA-06) |
| Idioma de identificadores | Cumple | `Talla`, `tallas`, `nombre`, `useTallasQuery` | Coherente con el dominio en español |
| Formato, indentación e imports | Cumple | `npm run lint` sin avisos; `npx tsc -b` sin errores | Configuración del proyecto respetada |
| Alcance de la auditoría | Cumple | Solo `README.md` y `MEJORAS.md`; sin cambios de código | No se corrigieron vulnerabilidades ni se alteró el esquema |

### 10.2 Memory Bank

| Requisito | Resultado | Evidencia | Observación |
|---|---|---|---|
| Existencia y ubicación en la raíz | Cumple | `memory-bank/` | Creado y mantenido localmente |
| `index.md` como documento de entrada | Cumple | `memory-bank/index.md` | Incluye mapa de documentos y hechos verificados |
| Organización según la estructura sugerida | Parcial | Solo `index.md`, `active-context.md` y `progress.md` | La regla indica crearlos «cuando aporten valor»; faltan arquitectura y seguridad |
| Consistencia entre documentos | Parcial | `index.md:17` y `active-context.md:15` coincidían entre sí | Ambos estaban desactualizados (DOC-02) |
| Correspondencia con la arquitectura real | Parcial | Afirmaban que `public.tallas` no existía | La tabla existe (verificado el 2026-12-12) |
| Correspondencia con las tecnologías instaladas | Cumple | `index.md` frente a `package.json` y `npm ls` | Stack y versiones mayores correctos |
| Estado actual de las funcionalidades | Parcial | Módulos placeholder correctos; Tallas incorrecto | Corregido en esta auditoría |
| Decisiones arquitectónicas documentadas | Incumple | No existe `memory-bank/decisions/` ni ADR | No hay registro de decisiones |
| Cambios recientes reflejados | Incumple | La creación de `tallas` en remoto no se registró | DOC-02 |
| Ausencia de información obsoleta | Incumple | `PGRST205` ya no describía el estado real | DOC-02; corregido |
| Procedimiento de actualización | Cumple | Se actualizaron `index.md`, `active-context.md` y `progress.md`; no se reescribió el resto | Aplicado en esta auditoría |
| Calidad y seguridad de la memoria | Cumple | Sin secretos; rutas, comandos y respuestas HTTP verificadas | No se copiaron valores de `.env` |
| No crear documentos vacíos ni por rutina | Cumple | Los tres archivos tienen contenido respaldado | Sin archivos vacíos |
| Actualizar `index.md` solo si cambia el mapa | No aplica | La estructura documental no cambió | Solo se corrigió contenido |
| No afirmar verificaciones no realizadas | Parcial | Histórico: se afirmó un bloqueo sin comprobación posterior | Corregido con comprobación fechada; el CRUD real sigue sin probarse |

### 10.3 Totales de la matriz

| Regla | Requisitos evaluados | Cumple | Parcial | Incumple | No aplica |
|---|---|---|---|---|---|
| Engineering Standards | 28 | 12 | 14 | 2 | 0 |
| Memory Bank | 15 | 6 | 5 | 3 | 1 |

Los incumplimientos de Engineering Standards se concentran en seguridad y pruebas; no se detectaron incumplimientos de nomenclatura, organización o formato. En Memory Bank, los incumplimientos se refieren a decisiones no documentadas y a información desactualizada, ya corregida en parte durante esta auditoría.

---

## 11. Registro de correcciones — 2026-12-12

> La matriz de la sección 10 describe el estado de la auditoría original. Esta sección registra el estado posterior a las correcciones.

### 11.1 Resumen de cambios

| Hallazgo | Estado tras la entrega | Fecha | Archivos y migraciones | Pruebas relacionadas | Evidencia |
|---|---|---|---|---|---|
| SEC-01 | Resuelto por configuración externa (no modificada por este cambio) | 2026-12-12 | — | — | `GET /auth/v1/settings` devuelve `disable_signup: true` y `mailer_autoconfirm: false` |
| AUTH-01 | Implementado y validado en local; pendiente aplicar/validar en remoto | 2026-12-12 | `20261212000000_create_users_rbac.sql`, `src/features/auth/*`, `src/App.tsx`, `src/components/AppShell.tsx`, `src/components/navigation.ts`, `supabase/functions/admin-users/*` | `02_rls_users`, `03_rls_tallas`, `04_admin_guardrails`; integración `admin-users` | 90/90 pgTAP PASS; 41/41 comprobaciones de Edge PASS; lint, `tsc -b` y build correctos |
| RLS-01 | Implementado y validado en local; pendiente aplicar/validar en remoto | 2026-12-12 | `20261212000100_secure_tallas_rls.sql` | `03_rls_tallas` (17 aserciones) | 17/17 PASS; matriz verificada en PostgreSQL local |
| DATA-02 | Parcialmente corregido (solo Tallas) | 2026-12-12 | `src/features/tallas/tallas-api.ts` | Pendiente de prueba de integración | `UPDATE`/`DELETE` encadenan `.select('id')` y fallan con 0 filas |
| ARCH-02 | Corregido en repositorio | 2026-12-12 | `src/App.tsx`, `src/components/navigation.ts` | Verificación estática | Rutas declaradas explícitamente; el menú ya no genera URLs |
| TEST-01 | 90 pgTAP aprobadas en local; sin pruebas de frontend | 2026-12-12 | `supabase/tests/database/*`, `supabase/tests/edge/*`, `package.json` | 90 pgTAP + 41 Edge | `Result: PASS`; integración local 41/41 |
| TEST-02 | 90 pgTAP + 41 comprobaciones de Edge aprobadas en local; remoto pendiente | 2026-12-12 | `supabase/tests/database/*`, `supabase/tests/edge/*` | 90 pgTAP + 41 Edge | RLS y autorización verificadas en el stack local |
| DOC-01 | Corregido en repositorio | 2026-12-12 | `README.md` | Revisión documental | README actualizado con RBAC, RLS, Edge Function y bootstrap |
| DOC-02 | Corregido en repositorio | 2026-12-12 | `memory-bank/*` | Revisión documental | Memoria con el estado verificado |
| CACHE-01 | Parcial | 2026-12-12 | `src/features/auth/AuthProvider.tsx` | Revisión de código | Limpieza de caché al cambiar de usuario, además del cierre de sesión |
| OPS-04 (nuevo) | Local aplicado y probado; remoto pendiente | 2026-12-12 | Migraciones y Edge Function | 90 pgTAP + 41 Edge | Migraciones aplicadas con `db reset --local`; función servida localmente con `verifyJWT: true`; remoto intacto |
| SEC-05 (nuevo) | Validado en local | 2026-12-12 | `current_app_role()`, `AuthProvider`, `admin-users` | Integración `admin-users` | Rol degradado: JWT vigente recibe 403; cuenta Auth eliminada: 401/403; perfil eliminado: 403 |

### 11.2 Detalle de AUTH-01 y RLS-01

**AUTH-01 — implementado:**

- `public.users` con rol obligatorio (`admin`, `manager`, `user`), FK a `auth.users` con `ON DELETE CASCADE` y correo único normalizado.
- `current_app_role()` sin parámetros, `SECURITY DEFINER`, `search_path = ''` y EXECUTE restringido.
- RLS en `public.users`: lectura propia o global para Admin; sin escrituras de cliente.
- `RequireAuth` bloquea hasta validar el perfil; `RequireRole` protege módulos; el menú se filtra por rol.
- Edge Function `admin-users` con JWT, exigencia de rol Admin, validación Zod y cliente privilegiado solo en servidor.
- Tallas: la UI oculta acciones a User y RLS las deniega en la base de datos.

**AUTH-01 — validado en local (2026-12-12):**

- Stack Supabase local arrancado; migraciones aplicadas con `db reset --local`.
- 90/90 aserciones pgTAP aprobadas.
- 41/41 comprobaciones de integración de `admin-users` aprobadas con cuentas temporales.
- Un JWT vigente pierde permisos al degradar el rol (403), al eliminar la cuenta Auth (401/403) y al eliminar solo el perfil (403).
- Autodegradación, autoeliminación y eliminación/degradación del último Admin están bloqueadas (Edge y trigger de BD).

**Pendiente en remoto:**

- Aplicar las migraciones y desplegar `admin-users` con autorización explícita.
- Ejecutar las pruebas contra el proyecto remoto y el bootstrap del primer Admin.
- `public.empresas` no existe en local: su política condicional no se validó sobre una tabla real.

**RLS-01 — matriz aplicada en la migración:**

| Operación | Admin | Manager | User | Anon |
|---|---|---|---|---|
| SELECT | Sí | Sí | Sí | No |
| INSERT | Sí | Sí | `42501` | `42501` |
| UPDATE | Sí | Sí | 0 filas | `42501` |
| DELETE | Sí | Sí | 0 filas | `42501` |

En PostgreSQL, una política `USING` que no coincide con ninguna fila hace que `UPDATE`/`DELETE` afecten a 0 filas sin devolver error. La aplicación lo detecta con `.select('id')` y muestra un error, en lugar de confirmar una operación inexistente.

### 11.3 Verificaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| Node.js / npm | v22.22.3 · 10.9.8 |
| Supabase CLI | 3.6.0 instalada como devDependency |
| Docker | 29.10.1 operativo |
| `npx supabase start` | Correcto; stack local en `127.0.0.1:54321/54322` |
| `npx supabase db reset --local` | Correcto; 4 migraciones aplicadas en orden |
| `npx supabase test db` | **90/90 PASS**, `Result: PASS` |
| Integración `admin-users` | **41/41 PASS** |
| Compensaciones de fallos parciales | Revisadas en código; no se inyectaron fallos |
| `npm run lint` | Correcto, exit code 0 |
| `npx tsc -b` | Correcto, exit code 0 |
| `npm run build` | Correcto; JS 710,80 kB (gzip 206,60 kB), CSS 18,34 kB |
| `public.empresas` | No existe en local; políticas condicionales no validadas sobre tabla real |
| Pruebas manuales de interfaz | **No realizadas** (sin navegador/cuentas visuales) |
| Migraciones remotas / despliegues | **No realizados** |

### 11.4 Problemas encontrados y correcciones

1. **CLI 3.6 no soporta `[inbucket]`.** Se sustituyó por `[local_smtp]` y se movieron las opciones de signup al esquema vigente. No se alteró ninguna configuración remota.
2. **`has_check` de pgTAP 3.36 no acepta el nombre de la restricción.** La prueba 01 usaba una firma inexistente. Se reemplazaron las cinco comprobaciones por consultas exactas a `pg_constraint`, manteniendo las 41 aserciones y la cobertura.
3. **Expectativa 403 frente a 401 tras eliminar la cuenta Auth.** Supabase invalida el token al borrar la cuenta; la función responde 401. Se aceptó 401/403 como resultado seguro y se añadió una prueba específica de perfil eliminado con JWT válido, que exige 403. No se debilitó ninguna comprobación de seguridad.
4. **Cuentas de prueba temporales.** El script elimina Manager/User/temporales en `finally`; conserva un único Admin local para futuras pruebas. No se usaron cuentas ni claves remotas.
5. **Pruebas pgTAP no idempotentes con datos previos.** Al conservar el Admin local, los conteos de perfiles y las pruebas del último Admin fallaban en una segunda ejecución. Se añadió aislamiento dentro de la transacción: el trigger del último Admin se desactiva solo durante la limpieza, se eliminan los datos previos y se reactiva antes de las aserciones; el `rollback` restaura el estado local. No se eliminó ni relajó ninguna aserción: secuencia final `admin-users` (41 PASS) → pgTAP (90 PASS).

**Ninguna corrección se considera validada en el proyecto remoto hasta aplicar las migraciones, desplegar `admin-users` y superar las pruebas con las cuentas de cada rol.**

---

*Fin del documento.*
