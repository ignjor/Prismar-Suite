# Prismar Suite

Aplicación web de gestión administrativa para **PRISMAR CONFECCIONES**. Este documento describe el estado verificable del repositorio en la rama `development` (último commit `ef275c3`, 2026-12-12) y distingue de forma explícita lo implementado, lo validado en el entorno local y lo que sigue pendiente de verificación en el proyecto remoto.

> Los hallazgos, riesgos y mejoras pendientes se documentan en [`mejoras.md`](./mejoras.md). Este README no certifica seguridad ni sustituye una auditoría independiente.

## Estado de esta revisión

| Elemento | Estado |
|---|---|
| Código del repositorio | Revisado en la rama `development` |
| Migraciones locales | Aplicadas en Supabase local; **90/90 aserciones pgTAP correctas** |
| Edge Function `admin-users` en local | Validada con **41/41 comprobaciones** |
| Lint, TypeScript y build | Correctos (`npm run lint`, `npx tsc -b`, `npm run build`) |
| Dependencias | `npm audit`: **0 vulnerabilidades** (269 dependencias) |
| Proyecto remoto de Supabase | **No verificado desde este entorno** |
| Permisos SQL manuales | Reportados por el operador; **no verificados en remoto** |
| Prueba visual de la interfaz | **No realizada** en esta revisión |
| Secretos en archivos versionados | No se encontraron claves reales en el contenido ni en el historial revisado |

## 1. Nombre y descripción del proyecto

| Dato | Valor |
|---|---|
| Nombre | Prismar Suite (`prismar-suite`, versión `0.0.0`, privada) |
| Tipo | SPA empresarial + Supabase (Auth, PostgREST, PostgreSQL y Edge Functions) |
| Propósito | Centralizar la gestión administrativa de PRISMAR CONFECCIONES |
| Rama de trabajo | `development` |
| Estado general | Núcleo de autenticación, RBAC y catálogo de tallas implementado; módulos de negocio pendientes |

Prismar Suite es una aplicación interna. No es un producto terminado ni un sistema con todos los módulos de negocio construidos. La implementación actual cubre el acceso, la autorización por roles, el catálogo de tallas y la administración de cuentas de usuario.

## 2. Objetivo y alcance

**Objetivo:** disponer de una base administrativa segura y mantenible para los procesos de PRISMAR CONFECCIONES, empezando por el control de acceso y los catálogos básicos.

**Incluido en el estado actual:**

- Autenticación con Supabase Auth (correo y contraseña).
- Perfil y rol en `public.users` como fuente de verdad de la autorización.
- Roles `admin`, `manager` y `user`.
- Rutas protegidas y navegación filtrada por rol.
- Módulo Tallas: lectura para todos los roles; alta, edición y borrado para Admin y Manager.
- Módulo Gestionar usuarios (solo Admin), ejecutado a través de la Edge Function `admin-users`.
- Protección de RLS en `public.users` y `public.tallas`.
- Pruebas pgTAP y una prueba de integración local de la Edge Function.

**Fuera del alcance actual:**

- Pedidos, clientes, productos, tipos de prenda, medidas, precios, cuentas bancarias, pagos, comprobantes, dashboard y reportes.
- Recuperación de contraseña, MFA, auditoría funcional y notificaciones por correo.
- Interfaz de `empresas` y DDL base versionado de esa tabla.
- Integración de Storage desde la aplicación.

## 3. Funcionalidades implementadas

| Área | Estado | Detalle |
|---|---|---|
| Inicio y cierre de sesión | Implementado | Supabase Auth; sesión persistida por `supabase-js`; caché limpiada al cerrar sesión o cambiar de usuario |
| Perfil y RBAC | Implementado y validado en local | `public.users`, `current_app_role()`, RLS, `RequireAuth`, `RequireRole` y menú filtrado |
| Shell y navegación | Implementado | `AppShell`, menú por rol, cierre de sesión y estados de carga |
| Tallas | Implementado y validado en local | Lectura para Admin, Manager y User; CRUD para Admin y Manager; la UI oculta acciones no permitidas y RLS las deniega |
| Gestionar usuarios | Implementado y validado en local | Listado, búsqueda, alta, edición, cambio de rol, contraseña opcional y eliminación; solo Admin |
| Pedidos, Cuentas, Productos y Tipos de Prenda | Placeholder | Rutas y pantallas informativas; acceso solo para Admin y Manager |
| Empresas | Reportada en remoto; no verificada en esta revisión | Sin interfaz ni DDL base versionado; migración condicional de RLS |
| Auditoría de acciones administrativas | No implementado | No existe tabla de auditoría ni historial de cambios |
| MFA y recuperación de contraseña | No implementado | No hay flujo en la aplicación |

## 4. Arquitectura general

La SPA se comunica directamente con Supabase para las lecturas sujetas a RLS y para las operaciones de Tallas. Las operaciones privilegiadas de administración de cuentas pasan por la Edge Function `admin-users`, que valida el JWT y el rol antes de usar la clave de servidor.

```mermaid
flowchart LR
    U[Usuario] --> SPA[Prismar Suite<br/>React 19 + Vite 8]
    SPA -->|Auth| AUTH[Supabase Auth]
    SPA -->|PostgREST + JWT| REST[PostgREST]
    SPA -->|functions.invoke| FN[Edge Function<br/>admin-users]
    FN -->|getUser JWT| AUTH
    FN -->|service_role solo en servidor| REST
    REST --> RLS[RLS + privilegios SQL]
    RLS --> PG[(PostgreSQL)]
```

Puntos clave:

- El cliente Supabase se crea una vez en `src/lib/supabase.ts` con la clave publicable.
- La clave `service_role` no existe en el frontend, en variables `VITE_*` ni en archivos versionados. Solo está disponible en el entorno de la Edge Function.
- El rol se obtiene de `public.users`; nunca de `user_metadata` ni de datos que el usuario pueda modificar.
- Ocultar un enlace o un botón es solo presentación. La autorización efectiva la aplican RLS y la Edge Function.
- El repositorio versiona las migraciones, pero el estado remoto no se puede reconstruir ni verificar solo con los archivos locales.

## 5. Tecnologías y dependencias actuales

### Dependencias de ejecución

Versiones instaladas y verificadas con `npm ls --depth=0`:

| Paquete | Versión | Uso actual |
|---|---|---|
| `react` / `react-dom` | 19.3.1 | SPA, contexto de autenticación y componentes |
| `react-router` | 8.5.4 | Rutas explícitas y guardias de sesión y rol |
| `@supabase/supabase-js` | 2.120.0 | Auth, PostgREST e invocación de Edge Functions |
| `@tanstack/react-query` | 5.108.7 | Caché de perfil, usuarios y tallas |
| `react-hook-form` | 7.93.0 | Formularios de acceso, tallas y usuarios |
| `zod` | 4.6.7 | Validación en cliente y en la Edge Function |
| `sonner` | 2.0.8 | Notificaciones |
| `lucide-react` | 1.90.0 | Iconografía |
| `date-fns` | 4.4.0 | Declarada; sin uso actual |
| `libphonenumber-js` | 1.13.18 | Declarada; sin uso actual |

### Dependencias de desarrollo

| Paquete | Versión |
|---|---|
| `vite` | 8.4.2 |
| `@vitejs/plugin-react` | 6.3.1 |
| `typescript` | 6.0.3 |
| `eslint` | 10.17.0 |
| `typescript-eslint` | 8.75.0 |
| `eslint-plugin-react-hooks` | 7.1.1 |
| `eslint-plugin-react-refresh` | 0.5.8 |
| `supabase` (CLI) | 3.6.0 |
| `@types/node` | 26.6.12 |
| `@types/react` | 19.3.3 |
| `@types/react-dom` | 19.3.0 |
| `@vitejs/devtools*` | 0.8.3 |
| `@eslint/js` | 10.0.1 |
| `globals` | 17.15.0 |

No hay framework de pruebas de frontend, no está instalado `@hookform/resolvers` y no existe configuración de CI/CD en el repositorio.


## 6. Arquitectura de frontend y backend

### Frontend

La organización es por funcionalidad, con un único layout (`AppShell`) y sin capas adicionales:

```text
src/
├── components/          AppShell, Modal, ModulePlaceholder, RowActionsMenu, navigation
├── features/
│   ├── auth/            AuthProvider, LoginPage, RouteGuards, profile-api, roles
│   ├── tallas/          página, tabla, modales, API, hooks y esquema Zod
│   └── users/           página, tabla, modales, API, hooks y esquema Zod
├── lib/                 supabase, query-client y adaptador Zod–RHF
├── styles/              base, shell, auth, overlays, tallas y users
├── types/database.ts    tipos manuales de las tablas y de current_app_role
├── App.tsx              rutas explícitas y guardias
└── main.tsx             QueryClientProvider, BrowserRouter y AuthProvider
```

Flujo de sesión y perfil:

1. `AuthProvider` se monta dentro de `QueryClientProvider` y `BrowserRouter`.
2. Se suscribe a `onAuthStateChange` y consulta `getSession()` para restaurar la sesión.
3. Con sesión, consulta el perfil propio en `public.users` mediante el cliente normal (RLS).
4. El perfil determina el rol. Un perfil ausente o un rol inválido bloquea el acceso.
5. `RequireAuth` no renderiza contenido protegido hasta validar el perfil; `RequireRole` protege cada módulo.
6. `signOut()` cierra la sesión y limpia la caché. Al cambiar de usuario también se descarta la caché anterior.

Claves de caché relevantes:

| Clave | Contenido |
|---|---|
| `['current-user-profile', userId]` | Perfil autenticado |
| `['admin-users']` | Listado de usuarios (solo Admin, vía Edge Function) |
| `['tallas', userId]` | Catálogo de tallas |

### Backend

| Componente | Responsabilidad |
|---|---|
| Supabase Auth | Credenciales, sesiones y cuentas |
| PostgreSQL | `public.users`, `public.tallas`, `public.empresas` y funciones de autorización |
| PostgREST | API REST sujeta a privilegios SQL y RLS |
| Edge Function `admin-users` | Operaciones privilegiadas de administración de cuentas |
| Supabase CLI + Docker | Entorno local y pruebas pgTAP |

La Edge Function valida el JWT, lee el rol con el cliente de servidor por el UUID validado y exige `role === 'admin'`. Después usa `service_role` solo en el servidor. El detalle está en la sección 10.


## 7. Base de datos y modelo de datos

### Tablas

| Tabla | Propósito | Clave y restricciones principales | RLS local |
|---|---|---|---|
| `public.users` | Perfil y rol de cada cuenta Auth | `id` PK/FK a `auth.users(id)` con `ON DELETE CASCADE`; `role` con CHECK `admin/manager/user`; email único, normalizado y con formato; nombres de 1–80 caracteres; `updated_at` con trigger | Habilitado; SELECT propio o Admin; sin escrituras de cliente |
| `public.tallas` | Catálogo de tallas | `id uuid` PK; `nombre` único y no vacío | Habilitado; SELECT para Admin/Manager/User; escritura para Admin/Manager |
| `public.empresas` | Entidad externa; estructura real no verificada | Estructura real no verificada; no hay DDL base versionado | Migración condicional; no validada sobre una tabla real en local |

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

### `public.tallas`

El DDL base está en `supabase/migrations/20261211000000_create_tallas.sql`:

- `id uuid` con `gen_random_uuid()`.
- `nombre text not null` con unicidad y comprobación de que no esté vacío.
- `created_at timestamptz`.
- Sin `updated_at`, autor de creación ni borrado lógico.
- La interfaz limita el nombre a 40 caracteres; la base de datos **no** replica ese límite ni normaliza mayúsculas o espacios externos. Es una deuda registrada en `mejoras.md`.

### Funciones y triggers

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `public.current_app_role()` | SQL `STABLE SECURITY DEFINER` | Devuelve el rol de `auth.uid()`; sin parámetros; `search_path = ''`; EXECUTE solo para `authenticated` y `service_role` en local |
| `public.set_users_updated_at()` | Función de trigger | Actualiza `updated_at` |
| `public.enforce_last_admin()` | Trigger `SECURITY DEFINER` | Impide eliminar o degradar al último Admin; usa `pg_advisory_xact_lock` |
| `users_set_updated_at` | Trigger `BEFORE UPDATE` | Mantiene `updated_at` |
| `users_enforce_last_admin` | Trigger `BEFORE UPDATE OR DELETE` | Aplica la protección del último Admin |

> No debe ejecutarse `ALTER TABLE public.users FORCE ROW LEVEL SECURITY`: `current_app_role()` es `SECURITY DEFINER` y depende de que el propietario de la tabla no quede sujeto a RLS al leerla.


### Políticas RLS verificadas en local

`public.users`:

| Política | Operación | Rol | Regla |
|---|---|---|---|
| `users_select_own_or_admin` | SELECT | `authenticated` | `id = auth.uid()` o `current_app_role() = 'admin'` |

No existen políticas de INSERT, UPDATE ni DELETE en `public.users`. El rol `authenticated` solo tiene `SELECT`; `anon` no tiene privilegios. Las escrituras se realizan con `service_role` desde la Edge Function.

`public.tallas`:

| Política | Operación | Regla |
|---|---|---|
| `tallas_select_roles` | SELECT | `current_app_role() in ('admin','manager','user')` |
| `tallas_insert_roles` | INSERT | `current_app_role() in ('admin','manager')` |
| `tallas_update_roles` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `tallas_delete_roles` | DELETE | `current_app_role() in ('admin','manager')` |

La migración `20261212000100_secure_tallas_rls.sql` elimina todas las políticas previas de `tallas` antes de crear estas cuatro. La migración base `20261211000000_create_tallas.sql` todavía contiene políticas permisivas (`using (true)` y `with check (true)`); se sustituyen al aplicar la migración correctiva. **El estado remoto de estas políticas no fue verificado en esta revisión.**

`public.empresas`: la migración `20261212000200_secure_empresas_rls.sql` es condicional. En local la tabla no existe y la migración fue un no-op; no se validó sobre una tabla real.

### Privilegios SQL por rol (estado local verificado)

| Tabla | `anon` | `authenticated` | `service_role` en local |
|---|---|---|---|
| `public.users` | Sin privilegios | `SELECT` | `SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, TRUNCATE` (privilegios por defecto de Supabase) |
| `public.tallas` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.empresas` | Sin privilegios (si existe) | CRUD condicional | No verificado |

En PostgreSQL, los privilegios de tabla y RLS son controles distintos. `authenticated` necesita privilegios para que PostgREST llegue a la tabla; RLS decide qué filas puede leer o modificar. `service_role` tiene `BYPASSRLS` en Supabase, por lo que sus privilegios SQL son el control efectivo.

### 7.1 Privilegios SQL de `service_role` aplicados manualmente (2026-12-12)

El 12 de diciembre de 2026 se ejecutaron manualmente en el SQL Editor de Supabase los siguientes permisos sobre `public.users`:

```sql
GRANT SELECT ON TABLE public.users TO service_role;
GRANT INSERT, UPDATE ON TABLE public.users TO service_role;
```

No se concedió `DELETE` directamente sobre `public.users`.

**Finalidad:**

| Permiso | Uso |
|---|---|
| `SELECT` | Consultar perfiles, validar el rol del solicitante y listar usuarios |
| `INSERT` | Crear el perfil después de crear la cuenta en Supabase Auth |
| `UPDATE` | Modificar nombre, apellido, correo y rol |
| `DELETE` | No concedido; la eliminación se realiza con `auth.admin.deleteUser()` y la FK `ON DELETE CASCADE` elimina el perfil |

**Coherencia con el código:**

- `admin-users` usa `SELECT` para leer el rol y listar perfiles, `INSERT` para crear perfiles y `UPDATE` para modificarlos.
- No ejecuta `DELETE` directo sobre `public.users`. La eliminación de la cuenta Auth elimina el perfil por la cascada de la FK.
- No se concedieron permisos generales (`ALL PRIVILEGES`).
- Los permisos se aplican solo al cliente privilegiado de la Edge Function; el frontend nunca recibe credenciales privilegiadas.

**Diferencia importante entre privilegios y RLS:**

- Los `GRANT` determinan si un rol puede ejecutar una operación sobre la tabla.
- Las políticas RLS filtran las filas para los roles sujetos a RLS (`anon`, `authenticated`).
- `service_role` no está sujeto a RLS por `BYPASSRLS`; sus `GRANT` son el control relevante.
- Conceder `SELECT/INSERT/UPDATE` a `service_role` no expone datos al navegador: la clave secreta solo existe en el servidor.
- RLS no sustituye a los `GRANT` y los `GRANT` no sustituyen a RLS.

**Reproducibilidad:**

- Estos permisos **no están registrados en una migración** del repositorio. Fueron un cambio manual aplicado al proyecto remoto.
- En el entorno local, `service_role` conserva los privilegios por defecto de Supabase, incluido `DELETE`; por eso las pruebas locales no reproducen exactamente el conjunto de privilegios remoto.
- No se ejecutó `supabase migration list --linked` ni se consultó el remoto desde este entorno. No se afirma que los permisos remotos estén verificados.

**Consulta de verificación propuesta (no ejecutada contra el remoto):**

```sql
select
  has_table_privilege('service_role', 'public.users', 'SELECT') as can_select,
  has_table_privilege('service_role', 'public.users', 'INSERT') as can_insert,
  has_table_privilege('service_role', 'public.users', 'UPDATE') as can_update,
  has_table_privilege('service_role', 'public.users', 'DELETE') as can_delete;
```

Resultado esperado según el cambio manual: `true`, `true`, `true`, `false`. La verificación real requiere acceso de lectura al proyecto remoto y no forma parte de esta auditoría.


## 8. Autenticación, autorización y roles

### Autenticación

- Supabase Auth con correo y contraseña.
- La sesión la persiste `@supabase/supabase-js` en el almacenamiento del navegador y se renueva con el refresh token.
- `AuthProvider` restaura la sesión al montar, se suscribe a los cambios de autenticación y consulta el perfil propio.
- `signOut()` cierra la sesión y limpia la caché de React Query.
- El registro público está deshabilitado en la configuración local (`enable_signup = false`). La configuración remota se había verificado previamente como `disable_signup: true`, pero **no se volvió a verificar en esta revisión**.
- No hay recuperación de contraseña, cambio de contraseña por el propio usuario ni MFA en la aplicación. La contraseña inicial la define un Admin al crear la cuenta.

### Estados de sesión y perfil

| Estado | Significado | Respuesta de la aplicación |
|---|---|---|
| `status = loading` | Restaurando sesión | Cargador de sesión |
| `status = anonymous` | Sin sesión | Redirección a `/login` |
| `profileStatus = loading` | Sesión presente, perfil sin validar | «Verificando permisos…» |
| `profileStatus = ready` | Perfil con rol admitido | Acceso a las rutas permitidas |
| `profileStatus = missing` | Cuenta Auth sin perfil | Pantalla de acceso no autorizado + cerrar sesión |
| `profileStatus = invalid` | Rol no reconocido | Pantalla de rol no válido + cerrar sesión |
| `profileStatus = error` | Fallo al consultar el perfil | Pantalla de error + reintentar + cerrar sesión |

### Roles

| Identificador | Etiqueta | Alcance |
|---|---|---|
| `admin` | Administrador | Acceso total y gestión de cuentas |
| `manager` | Manager | Tallas y módulos empresariales; sin gestión de usuarios |
| `user` | Usuario | Lectura de Tallas; sin acceso al resto de módulos |

La fuente de verdad es `public.users.role`. La lista de roles admitidos también vive en `src/features/auth/roles.ts` y en la restricción `users_role_check`. Un rol distinto no concede permisos: `current_app_role()` devuelve el valor y las políticas lo rechazan; el cliente lo trata como `invalid`.

### Rutas y permisos

| Ruta | Admin | Manager | User | Protección |
|---|---|---|---|---|
| `/login` | Redirige al shell | Redirige al shell | Redirige al shell | `RedirectIfAuthenticated` |
| `/tallas` | Sí | Sí | Sí | `RequireAuth` |
| `/pedidos`, `/cuentas`, `/productos`, `/tipos-de-prenda` | Sí | Sí | No (redirige a `/tallas`) | `RequireRole` con `BUSINESS_ROLES` |
| `/usuarios` | Sí | No (redirige a `/tallas`) | No (redirige a `/tallas`) | `RequireRole` con `ADMIN_ROLES` |

La navegación se filtra con `getNavItemsForRole()`. Esa ocultación es solo de interfaz: la ruta vuelve a comprobar el rol y la base de datos aplica RLS. Un usuario que modifique solicitudes HTTP no obtiene permisos adicionales si la configuración remota coincide con las migraciones.

### Matriz de capacidades

| Capacidad | Admin | Manager | User |
|---|---|---|---|
| Leer su propio perfil | Sí | Sí | Sí |
| Leer todos los perfiles | Sí | No | No |
| Tallas: SELECT | Sí | Sí | Sí |
| Tallas: INSERT / UPDATE / DELETE | Sí | Sí | No |
| Pedidos, Cuentas, Productos, Tipos de Prenda | Sí (placeholder) | Sí (placeholder) | No |
| Listar, crear, editar y eliminar usuarios | Sí | No | No |
| Cambiar roles y contraseñas | Sí | No | No |

### Sesiones y revocación

- El rol se consulta en cada operación de RLS, por lo que un cambio de rol en `public.users` se aplica sin esperar a un JWT nuevo.
- Si se elimina la cuenta Auth, el token deja de servir para la Edge Function (401) y el perfil se elimina por cascada.
- Si se elimina solo el perfil, `current_app_role()` devuelve `NULL` y el usuario queda sin autorización efectiva.
- Un JWT ya emitido puede seguir siendo aceptado por PostgREST hasta su expiración si la cuenta se deshabilita o se banea sin revocar la sesión. Este comportamiento no se probó en esta revisión y queda como riesgo pendiente en `mejoras.md`.


## 9. Seguridad y protección de datos

Esta sección describe las medidas implementadas y su estado de verificación. **No se afirma que el sistema sea completamente seguro, que tenga seguridad empresarial ni que la auditoría esté completa.** Los hallazgos detallados están en [`mejoras.md`](./mejoras.md).

| Capa | Implementación | Estado |
|---|---|---|
| Supabase Auth | Correo y contraseña; registro público cerrado en local; remoto no re-verificado | Parcial |
| Sesión en cliente | Persistida por `supabase-js`; limpieza de caché al cerrar sesión o cambiar de usuario | Implementado; sin CSP |
| Autorización en SPA | Perfil validado, `RequireRole` y menú filtrado | Implementado; no es la barrera final |
| RLS | `public.users` y `public.tallas` con políticas por rol; `anon` sin privilegios | Verificado en local; remoto pendiente |
| Privilegios SQL | `authenticated` solo `SELECT` en `users`; CRUD en `tallas`; `service_role` con permisos de servidor | Verificado en local; remoto con cambio manual |
| Funciones SQL | `current_app_role()` sin parámetros, `SECURITY DEFINER`, `search_path = ''`, EXECUTE restringido | Verificado en local |
| Triggers | Protección del último Admin y `updated_at` | Verificado en local |
| Edge Function | JWT validado, rol Admin leído en servidor, `service_role` solo en servidor, Zod estricto | Verificado en local; despliegue remoto no verificado |
| Secretos | Frontend solo con clave publicable; sin claves reales en archivos versionados ni en el historial revisado | Verificado |
| Validación | Zod en cliente y servidor; CHECK, UNIQUE y FK en PostgreSQL | Implementado; `tallas` tiene deuda de validación |
| Dependencias | `npm audit`: 0 vulnerabilidades conocidas | Verificado 2026-12-12 |
| Cabeceras de seguridad | No hay CSP ni cabeceras definidas en el repositorio | Pendiente |
| Auditoría de acciones | No existe tabla ni historial de operaciones administrativas | Pendiente |

### Secretos y variables de entorno

- El frontend solo usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
- `service_role` y las claves `sb_secret_*` existen únicamente en el entorno de la Edge Function.
- No se encontraron claves con formato real en archivos versionados ni en el historial revisado. `.env` está ignorado por Git y `.env.local` está cubierto por `*.local`.
- No se leyeron ni se imprimieron los valores de `.env` ni `.env.local` durante esta auditoría.
- El archivo `.gitignore` no cubre variantes genéricas como `.env.production`; se recomienda ampliar el patrón.

### Autorización y RLS

- `public.users` es la fuente de verdad del rol. No se usa `user_metadata`.
- `current_app_role()` lee `auth.uid()` en `public.users`, no acepta parámetros y fija `search_path = ''`.
- `public.users` no tiene políticas de escritura para `authenticated`; solo `service_role` escribe a través de la Edge Function.
- `public.tallas` aplica la matriz Admin/Manager/User. Un User recibe `42501` en INSERT y 0 filas en UPDATE/DELETE.
- `public.empresas` tiene una migración condicional no validada sobre una tabla real.

### Edge Function y operaciones privilegiadas

- `admin-users` exige `Authorization: Bearer` y valida el token con `auth.getUser()`.
- El rol del solicitante se lee con el cliente de servidor por el UUID validado; no se confía en el cuerpo de la solicitud.
- Se exige `role === 'admin'` antes de ejecutar cualquier operación.
- El cuerpo se valida con Zod `.strict()`; se rechazan acciones y campos no permitidos.
- Los errores devueltos son controlados y no incluyen claves, tokens, contraseñas ni detalles internos.
- La función no permite que un Admin elimine su propia cuenta ni cambie su propio rol.
- El último Admin está protegido por la Edge Function y por un trigger de PostgreSQL.
- La CORS de la función usa `Access-Control-Allow-Origin: *`; es una medida de endurecimiento pendiente.
- La configuración local declara `verify_jwt = true`. El despliegue remoto y su configuración efectiva no se verificaron.

### Frontend

- React escapa el contenido por defecto. No se encontró `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `window.open` ni enlaces externos con `target="_blank"`.
- No se encontraron secretos en `src/` ni variables `VITE_*` con claves privilegiadas.
- Los formularios usan React Hook Form + Zod y los mensajes de error son controlados.
- La interfaz oculta acciones no permitidas, pero la autorización efectiva está en RLS y en la Edge Function.
- El bundle de producción es un único archivo de 710,82 kB (gzip 206,61 kB); no hay división por rutas.

### Riesgos conocidos y pendientes

- Estado remoto de migraciones, RLS, Edge Function y Auth no verificado.
- Permisos SQL manuales no reproducibles en migraciones.
- CORS comodín en la Edge Function administrativa.
- Ausencia de CSP y cabeceras de seguridad en el repositorio.
- Sin manejo global de sesión expirada ni recuperación de contraseña.
- Sin auditoría de acciones administrativas.
- Posible acceso con JWT vigente tras deshabilitar o banear una cuenta, hasta su expiración.
- `public.empresas` sin DDL base versionado.
- Sin pruebas de frontend, sin CI/CD y sin typecheck de las Edge Functions en `tsc -b`.
- Bundle único y sin code splitting.

La priorización, la evidencia y las pruebas pendientes se detallan en [`mejoras.md`](./mejoras.md).


## 10. Edge Functions y operaciones privilegiadas

### Ubicación y estructura

```text
supabase/functions/admin-users/
├── index.ts        entrada, CORS, identidad, rol y despacho de acciones
├── http.ts         errores y respuestas controladas
├── operations.ts   list / create / update / delete
└── validation.ts   esquemas Zod y normalización
```

Es la única vía de administración de cuentas desde la aplicación.

### Acciones

| Acción | Datos admitidos | Resultado |
|---|---|---|
| `list` | Ninguno | Perfiles ordenados por apellido y nombre |
| `create` | `nombre`, `apellido`, `email`, `password`, `role` | Perfil creado, sin contraseña |
| `update` | `id` y, opcionalmente, `nombre`, `apellido`, `email`, `password`, `role` | Perfil actualizado |
| `delete` | `id` | Identificador eliminado |

El listado se construye desde `public.users`, no desde `auth.users`. Una cuenta Auth creada fuera de la función y sin perfil no aparece en el listado y no tiene acceso efectivo; debe corregirse con el procedimiento de bootstrap o con SQL autorizado.

### Validación y seguridad

1. Solo acepta `POST`; responde 405 a otros métodos y atiende `OPTIONS` para CORS.
2. Exige `Authorization: Bearer <jwt>` y valida el token con `supabase.auth.getUser()`.
3. Lee el rol del solicitante con el cliente `service_role`, filtrando exclusivamente por el UUID validado. La autorización no depende de RLS ni de datos enviados por el frontend.
4. Exige exactamente `role === 'admin'`.
5. Valida el cuerpo con Zod (`.strict()`): rechaza acciones, campos y tipos no permitidos.
6. Normaliza nombre, apellido y correo; el correo se guarda en minúsculas.
7. Usa el cliente privilegiado solo en el servidor. Después de autorizar, ese mismo cliente ejecuta las operaciones administrativas.
8. No devuelve claves, tokens, contraseñas ni detalles internos.
9. Traduce errores de Auth y PostgreSQL a mensajes controlados.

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
- Las claves están fijadas en el código de la función (`npm:@supabase/supabase-js@2.120.0` y `npm:zod@4.6.7`).

### Aprovisionamiento y compensaciones

- `createUser` usa `email_confirm: true` porque el administrador verifica previamente la dirección. Es una decisión explícita de aprovisionamiento y no cambia la configuración global de confirmaciones.
- La contraseña inicial no se almacena en `public.users` ni se registra en logs.
- Si falla el perfil después de crear la cuenta Auth, se intenta eliminar la cuenta. Si la compensación falla, se informa de un estado parcial.
- Si falla el perfil después de cambiar el correo, se intenta revertir el correo. Si la reversión falla, se informa de que requiere reconciliación manual.
- Si se cambió la contraseña y falla el perfil, se informa de que la contraseña sí se actualizó, porque no es reversible.

### Eliminación y último Admin

- No se permite eliminar la propia cuenta.
- Se comprueba el último Admin antes de llamar a Auth y el trigger de PostgreSQL lo protege transaccionalmente.
- `auth.admin.deleteUser()` elimina la cuenta; la FK `ON DELETE CASCADE` elimina el perfil. No se borran registros empresariales porque no hay FK en cascada desde esas tablas.
- No se concede `DELETE` directo sobre `public.users`; el código no lo necesita.

### CORS y exposición

La función responde con `Access-Control-Allow-Origin: *` y permite `authorization`, `x-client-info`, `apikey` y `content-type`. No hay una lista de orígenes permitidos. Esto no sustituye la autenticación, pero amplía la superficie de invocación desde cualquier origen que disponga de un token válido. Es una mejora pendiente.

### Estado del despliegue

- La función está versionada y se sirvió en el stack local con `verify_jwt: true`.
- La integración local superó 41/41 comprobaciones.
- El despliegue remoto, su versión activa y su configuración efectiva **no se verificaron en esta revisión**. La memoria del proyecto indica que la función estuvo desplegada y que una corrección de autorización quedó pendiente de redespliegue; no se asume que el remoto ejecute exactamente este código.


## 11. Configuración del entorno de desarrollo

### Requisitos

- Node.js 22.x (verificado con v22.22.3); `package.json` no declara `engines`.
- npm 10.x (verificado con 10.9.8).
- Docker para el stack local de Supabase.
- Supabase CLI 3.6.0 (declarada como devDependency).
- Un proyecto de Supabase con Email habilitado y registro público deshabilitado para el entorno remoto.

### Entorno local

`supabase/config.toml` define un entorno local con:

- API en `127.0.0.1:54321`.
- PostgreSQL en `127.0.0.1:54322`.
- Studio en `127.0.0.1:54323`.
- Mailpit en `127.0.0.1:54324`.
- `enable_signup = false`, confirmaciones activas y `jwt_expiry = 3600`.
- `verify_jwt = true` para `admin-users`.
- Storage deshabilitado en local.
- Realtime, analytics y seed deshabilitados.

Este archivo **no modifica** el proyecto remoto.

### Pruebas locales realizadas

| Comprobación | Comando | Resultado |
|---|---|---|
| pgTAP | `npm run test:db` | `Files=4, Tests=90`, **90/90 PASS** |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** |
| Lint | `npm run lint` | Correcto |
| Typecheck | `npx tsc -b` | Correcto |
| Build | `npm run build` | Correcto; JS 710,82 kB (gzip 206,61 kB), CSS 18,34 kB |
| Dependencias | `npm audit` | 0 vulnerabilidades |

La integración local crea cuentas temporales y las elimina al final. Conserva un Admin local (`rbac-local-admin@prismar.test`) para pruebas posteriores. No se ejecutó contra el proyecto remoto.

## 12. Instalación y ejecución local

### Pasos

1. Clonar el repositorio y entrar en la carpeta del proyecto.
2. Instalar dependencias con `npm ci` (el repositorio incluye `package-lock.json`).
3. Crear un `.env.local` con los nombres de la sección 13 y los valores del stack local. No versionar ese archivo.
4. Arrancar Supabase local: `npx supabase start`.
5. Aplicar las migraciones locales: `npx supabase db reset --local`.
6. Arrancar la SPA: `npm run dev`.
7. Ejecutar las pruebas: `npm run test:db` y `npm run test:functions:local`.

### Scripts

| Script | Comando | Uso |
|---|---|---|
| `npm run dev` | `vite` | Desarrollo |
| `npm run build` | `tsc -b && vite build` | Typecheck y build |
| `npm run lint` | `eslint .` | Lint |
| `npm run preview` | `vite preview` | Servir el build |
| `npm run test:db` | `supabase test db` | Pruebas pgTAP; requiere Supabase local |
| `npm run test:functions:local` | `node supabase/tests/edge/admin-users.local.mjs` | Integración local de `admin-users` |

### Notas

- Los comandos de prueba se ejecutaron contra el stack local (`127.0.0.1:54321/54322`). No se ejecutó ningún comando contra el proyecto remoto.
- No se ejecutaron `supabase link`, `db push`, `migration up`, `functions deploy` ni comandos contra el proyecto remoto.
- El script de integración solo acepta `127.0.0.1:54321`, `localhost` o `::1` y rechaza cualquier host remoto.


## 13. Variables de entorno

Solo se documentan nombres y finalidad. **No se incluyen valores.**

### Frontend

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

- `VITE_SUPABASE_URL`: URL del proyecto de Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave publicable. Es la única clave que puede llegar al navegador.
- Nunca debe usarse `service_role`, `sb_secret_*` ni ninguna clave privilegiada en variables `VITE_*`.

### Edge Function `admin-users`

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY` | Clave publicable para validar el JWT |
| `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta del servidor |

Las claves secretas solo existen en el entorno de la Edge Function. Si faltan, la función responde `misconfigured` sin exponer valores.

### Script de integración local

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | Debe apuntar a `127.0.0.1:54321`, `localhost` o `::1` |
| `SUPABASE_ANON_KEY` | Clave publicable local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio local |
| `PRISMAR_LOCAL_ADMIN_PASSWORD` | Opcional; contraseña del Admin local de pruebas |

### Buenas prácticas

- No versionar `.env`, `.env.local` ni archivos equivalentes.
- No copiar credenciales de producción al entorno local.
- No imprimir claves en logs, capturas o documentación.
- Ampliar `.gitignore` para cubrir `.env.*` genéricos, no solo `.env` y `*.local`.

## 14. Despliegue e infraestructura

### Estado actual

- El repositorio no incluye configuración de hosting (`vercel.json`, `netlify.toml`, `_redirects`, `Dockerfile` ni workflows).
- La SPA usa `BrowserRouter`, por lo que el hosting debe reescribir las rutas a `/index.html`. Sin esa regla, los enlaces profundos y las recargas pueden devolver 404.
- No hay cabeceras de seguridad definidas en el repositorio ni una política CSP.
- No hay CI/CD. Las verificaciones se ejecutan manualmente.
- No se ha definido en el repositorio una separación formal de entornos (desarrollo, pruebas, producción).

### Supabase

- Auth, PostgREST, PostgreSQL y Edge Functions se gestionan en Supabase.
- Las migraciones están en `supabase/migrations/` y se aplicaron en local con `db reset --local`.
- El proyecto remoto no se modificó desde este entorno.
- Los permisos SQL de `service_role` sobre `public.users` se aplicaron manualmente en el SQL Editor el 2026-12-12 y no están registrados en una migración.
- El despliegue de `admin-users` y su configuración efectiva no se verificaron.

### Recomendaciones de despliegue

1. Verificar en modo lectura el estado remoto de migraciones, RLS y Edge Functions.
2. Aplicar las migraciones pendientes y desplegar `admin-users` con autorización explícita.
3. Definir el hosting, el rewrite SPA y las cabeceras de seguridad.
4. Añadir un workflow de CI que ejecute lint, typecheck, build, pruebas y `npm audit`.
5. Documentar la separación de entornos y el procedimiento de bootstrap del primer Admin.


## 15. Limitaciones y funcionalidades pendientes

### Verificación y despliegue

- El estado remoto de Supabase no se verificó: migraciones aplicadas, políticas RLS efectivas, privilegios SQL, configuración de Auth, buckets de Storage y versión desplegada de `admin-users`.
- Las migraciones y la Edge Function están validadas en local, pero no se aplicaron ni desplegaron en remoto desde este entorno.
- El cambio manual de permisos de `service_role` no está registrado en una migración reproducible.
- `public.empresas` no existe en el esquema local creado por las migraciones; su DDL base y sus políticas reales siguen pendientes.
- No se realizó una prueba visual con navegador y cuentas de los tres roles.

### Autenticación y cuentas

- Sin recuperación de contraseña ni cambio de contraseña por el propio usuario.
- Sin MFA ni política de contraseñas verificada en la aplicación.
- Sin auditoría de altas, bajas, cambios de rol o restablecimientos de contraseña.
- Posible acceso con un JWT vigente tras deshabilitar o banear una cuenta hasta que el token expire.
- El correo de `public.users` puede desincronizarse si se cambia fuera de la Edge Function.

### Seguridad y operación

- CORS comodín en `admin-users`.
- Sin CSP ni cabeceras de seguridad en el repositorio.
- Sin CI/CD, sin pruebas de frontend y sin typecheck de las Edge Functions dentro de `tsc -b`.
- Sin rate limiting propio ni WAF verificados.
- Sin política de backups, retención o respuesta a incidentes documentada en el repositorio.

### Funcionalidad

- Pedidos, clientes, productos, tipos de prenda, medidas, precios, cuentas, pagos, comprobantes, dashboard y reportes no existen.
- Los módulos de Pedidos, Cuentas, Productos y Tipos de Prenda son placeholders.
- `empresas` no tiene interfaz.
- No hay notificaciones por correo ni integración de Storage.

### Calidad y rendimiento

- Bundle único de 710,82 kB; sin división por rutas.
- `tallas` no replica en la base de datos el límite de 40 caracteres ni la unicidad insensible a mayúsculas.
- `tallas` no tiene `updated_at`, autor de creación ni borrado lógico.
- `tsconfig` no habilita `strict`.
- No hay Error Boundary global.
- El adaptador Zod–React Hook Form es propio y tiene soporte limitado para estructuras anidadas.
- `date-fns` y `libphonenumber-js` están declaradas sin uso.
- Recursos estáticos sin uso en `src/assets/` y `public/`.
- `index.html` declara `lang="en"` y no incluye metadatos descriptivos.
- `memory-bank/` y `.clinerules/` no se versionan.

## 16. Documentación adicional

| Documento o carpeta | Contenido |
|---|---|
| [`mejoras.md`](./mejoras.md) | Hallazgos, severidad, estado, evidencia, riesgos, recomendaciones y pruebas pendientes |
| `supabase/migrations/*` | Migraciones de Tallas, RBAC, RLS de Tallas y RLS condicional de Empresas |
| `supabase/functions/admin-users/*` | Edge Function de administración de cuentas |
| `supabase/tests/database/*` | Pruebas pgTAP de esquema, RLS y protecciones |
| `supabase/tests/edge/admin-users.local.mjs` | Integración local de `admin-users` con cuentas temporales |
| `supabase/config.toml` | Configuración local de Supabase |
| `src/features/auth/*` | Sesión, perfil, roles y guardias |
| `src/features/users/*` | Módulo Gestionar usuarios |
| `src/features/tallas/*` | Módulo Tallas |
| `memory-bank/` | Memoria técnica local, no versionada |
| `.clinerules/` | Reglas de trabajo del agente, no versionadas |

## 17. Desarrollador

Desarrollado para **PRISMAR CONFECCIONES**. Mantenimiento: equipo de desarrollo de Prismar Suite.

Última revisión documental: **2026-12-12**. Rama `development`, commit `ef275c3`.
