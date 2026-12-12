# Prismar Suite

Aplicación web empresarial para la gestión administrativa de **PRISMAR CONFECCIONES**. Este documento describe el estado **real** del repositorio tras la implementación del RBAC, la corrección de RLS y el módulo de administración de usuarios. Distingue de forma explícita lo implementado en código, lo aplicado en la base de datos y lo pendiente de despliegue o verificación.

Los riesgos y su estado se detallan en [`MEJORAS.md`](./MEJORAS.md).

## Información general

| Dato | Valor |
|---|---|
| Nombre | Prismar Suite (`prismar-suite`, versión `0.0.0`, privada) |
| Tipo | Aplicación web empresarial (SPA) + Supabase Edge Function |
| Propósito | Gestión administrativa de PRISMAR CONFECCIONES: catálogos, pedidos, cuentas y finanzas |
| Frontend | React 19.3.1 + TypeScript 6.0.3 + Vite 8.4.2 |
| Backend | Supabase: Auth, PostgREST, PostgreSQL y Edge Functions (Deno) |
| Base de datos | PostgreSQL gestionado por Supabase. Tablas: `public.users`, `public.tallas`, `public.empresas` |
| Autenticación | Supabase Auth (email + contraseña). Registro público **deshabilitado** |
| Autorización | RBAC de tres roles respaldado por RLS y una Edge Function administrativa |
| Estado | RBAC implementado y **validado en local**; migraciones y Edge Function **pendientes de aplicar/desplegar en remoto** |
| Rama de trabajo | `development` |

> **Alcance de esta entrega:** el código, las migraciones versionadas, la Edge Function y las pruebas están en el repositorio. El stack local de Supabase se levantó y validó (90 aserciones pgTAP y 41 comprobaciones de `admin-users`). **No se ejecutaron migraciones ni despliegues sobre el proyecto remoto.**

## Descripción general

Prismar Suite centraliza los procesos administrativos de PRISMAR CONFECCIONES: catálogo de tallas, y —en próximas entregas— pedidos, clientes, productos, cuentas y pagos.

Lo que existe hoy:

- Autenticación con Supabase Auth y sesión persistida por el cliente oficial.
- Autorización real por roles (`admin`, `manager`, `user`) en PostgreSQL, React y Edge Functions.
- Shell de aplicación con navegación filtrada por rol y cierre de sesión.
- Módulo **Tallas**: lectura para todos los roles; creación, edición y borrado para Admin y Manager.
- Módulo **Gestionar usuarios** (solo Admin): listar, buscar, crear, editar, cambiar rol, cambiar contraseña y eliminar cuentas.
- Páginas provisionales para **Pedidos**, **Cuentas**, **Productos** y **Tipos de Prenda**, accesibles solo para Admin y Manager.

Lo que **no** existe todavía: pedidos, clientes, medidas, tipos de prenda, productos, precios por talla, cuentas bancarias, pagos, transacciones, comprobantes, dashboard ni notificaciones. La tabla `empresas` existe en la base de datos remota, pero no tiene interfaz ni DDL versionado.

## Stack tecnológico

### Dependencias de ejecución

| Tecnología | Versión | Responsabilidad real |
|---|---|---|
| `react` / `react-dom` | 19.3.1 | SPA, contexto de autenticación, componentes |
| `react-router` | 8.5.4 | Rutas declarativas, guardias de sesión y de rol |
| `@supabase/supabase-js` | 2.120.0 | Auth, PostgREST, invocación de Edge Functions |
| `@tanstack/react-query` | 5.108.7 | Caché de perfiles, usuarios y tallas; mutaciones |
| `react-hook-form` | 7.93.0 | Formularios de acceso, tallas y usuarios |
| `zod` | 4.6.7 | Validación de formularios y de la Edge Function |
| `sonner` | 2.0.8 | Notificaciones (posición superior derecha) |
| `lucide-react` | 1.90.0 | Iconografía |
| `date-fns` / `libphonenumber-js` | 4.4.0 / 1.13.18 | Declaradas, sin uso actual |

No hay librería de estado global ni kit de componentes. El estado vive en React Query, el contexto de autenticación y el estado local de cada página.

### Dependencias de desarrollo

`vite` 8.4.2, `@vitejs/plugin-react` 6.3.1, `typescript` 6.0.3, `eslint` 10.17.0, `typescript-eslint` 8.75.0, `eslint-plugin-react-hooks` 7.1.1, `eslint-plugin-react-refresh` 0.5.8, `@types/*` y devtools de Vite. No hay framework de pruebas de frontend ni CI.

## Arquitectura general

La SPA habla directamente con Supabase para lectura de perfiles y tallas. Las operaciones privilegiadas de administración de cuentas pasan por la Edge Function `admin-users`, que valida el JWT y el rol y usa `service_role` únicamente en el servidor.

```mermaid
flowchart TD
    U[Usuario] -->|HTTPS| SPA

    subgraph SPA["Prismar Suite · React 19 + Vite 8"]
        R[React Router 8]
        AP[AuthProvider + perfil]
        GUARD[RequireAuth / RequireRole]
        SHELL[AppShell + navegación por rol]
        TALLAS[TallasPage]
        USERS[UsersPage]
        API[Tallas API · Users API]
    end

    subgraph SUPABASE["Supabase"]
        AUTH[Supabase Auth · GoTrue]
        FN[Edge Function admin-users]
        REST[PostgREST]
        PG[(PostgreSQL)]
    end

    API -->|cliente publicable| REST
    API -->|functions.invoke| FN
    AP -->|perfil propio| REST
    FN -->|JWT validado + service_role en servidor| AUTH
    FN -->|service_role| REST
    REST --> RLS{RLS + privilegios}
    RLS --> PG
    AUTH --> PG
```

Puntos clave:

- El cliente Supabase se instancia una vez en `src/lib/supabase.ts` con la clave publicable.
- La clave `service_role` **no** existe en el frontend, en variables `VITE_*` ni en archivos versionados. Las Edge Functions la reciben del entorno del servidor.
- El rol se lee de `public.users`; nunca de `user_metadata` ni de datos que el usuario pueda modificar.
- Las rutas declaran explícitamente sus permisos; ocultar un enlace no sustituye a RLS.

## Diagramas técnicos

### 1. Autenticación y carga del perfil

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant L as LoginPage
    participant A as AuthProvider
    participant S as Supabase Auth
    participant R as RouteGuards
    participant P as public.users

    U->>L: correo y contraseña
    L->>A: signIn()
    A->>S: signInWithPassword()
    S-->>A: Session
    A->>P: select perfil propio (RLS)
    alt perfil válido
        P-->>A: { role, nombre, apellido, email }
        A-->>R: profileStatus = ready
        R-->>U: acceso al App Shell
    else sin perfil
        P-->>A: null
        A-->>R: profileStatus = missing
        R-->>U: pantalla de acceso no autorizado
    else rol desconocido
        A-->>R: profileStatus = invalid
        R-->>U: pantalla de rol no válido
    end
```

`AuthProvider` distingue estos estados: sesión cargando, sin sesión, perfil cargando, perfil válido, perfil inexistente, rol inválido y error de consulta. **No se renderiza contenido protegido mientras el perfil no está validado.**

### 2. RBAC: roles y permisos

```mermaid
flowchart LR
    ROLE[(public.users.role)] --> ADMIN[admin]
    ROLE --> MANAGER[manager]
    ROLE --> USER[user]

    ADMIN --> A1[Todos los módulos]
    ADMIN --> A2[CRUD empresarial]
    ADMIN --> A3[Gestionar usuarios]

    MANAGER --> M1[Pedidos · Cuentas · Productos<br/>Tipos de Prenda · Tallas]
    MANAGER --> M2[CRUD empresarial]
    MANAGER --> M3[Sin gestión de usuarios]

    USER --> U1[Tallas: lectura y búsqueda]
    USER --> U2[Sin acceso al resto de módulos]
```

| Capacidad | Admin | Manager | User |
|---|---|---|---|
| Tallas: SELECT | Sí | Sí | Sí |
| Tallas: INSERT / UPDATE / DELETE | Sí | Sí | No |
| Pedidos, Cuentas, Productos, Tipos de Prenda | Sí | Sí | No |
| Listar / crear / editar / eliminar usuarios | Sí | No | No |
| Cambiar roles y contraseñas | Sí | No | No |
| Leer su propio perfil | Sí | Sí | Sí |
| Leer todos los perfiles | Sí | No | No |

Un rol inexistente o inválido no recibe privilegios: `current_app_role()` devuelve `NULL` y todas las políticas deniegan.

### 3. Gestión de usuarios (Admin)

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant UI as UsersPage
    participant Q as TanStack Query
    participant F as Edge Function admin-users
    participant AU as Supabase Auth
    participant DB as PostgreSQL

    A->>UI: Nuevo usuario / Editar / Eliminar
    UI->>Q: mutación
    Q->>F: functions.invoke({ action, ... })
    F->>AU: getUser(jwt)
    F->>DB: select role from public.users (solicitante)
    alt rol distinto de admin
        F-->>UI: 403 permisos
    else admin
        F->>AU: createUser / updateUserById / deleteUser / listUsers
        F->>DB: insert / update / select en public.users
        opt fallo parcial
            F->>AU: compensación (revertir email o eliminar cuenta recién creada)
        end
        F-->>Q: perfil creado/actualizado o resultado controlado
        Q->>Q: invalida lista de usuarios y perfil propio
        Q-->>UI: datos actualizados
    end
```

### 4. Flujo React → Edge Function → Supabase Auth/PostgreSQL

```mermaid
flowchart TD
    REACT[React · UsersPage] -->|JWT del usuario<br/>functions.invoke| FUNCTION[Edge Function admin-users]
    FUNCTION -->|1. valida Bearer y getUser| AUTH[Supabase Auth]
    FUNCTION -->|2. lee el rol por el UUID validado<br/>con el cliente de servidor| RLS_USERS[public.users]
    FUNCTION -->|3. exige role = admin| DECIDE{¿Admin?}
    DECIDE -->|No| DENY[403 · sin información interna]
    DECIDE -->|Sí| ADMIN_CLIENT[Cliente service_role<br/>solo en servidor]
    ADMIN_CLIENT -->|crear / actualizar / eliminar| AUTH
    ADMIN_CLIENT -->|insert / update / select| PG[(public.users)]
    PG --> TRIGGER[Triggers de integridad<br/>último admin · updated_at]
```

### 5. Autorización RLS

```mermaid
flowchart TD
    REQ[Petición PostgREST] --> JWT{JWT válido}
    JWT -->|no| DENY[42501 / 401]
    JWT -->|sí| ROLE[current_app_role&#40;&#41;]
    ROLE -->|NULL| DENY
    ROLE -->|admin| A[Según tabla y operación]
    ROLE -->|manager| M[Según tabla y operación]
    ROLE -->|user| U[lectura permitida]
    A --> T[Tallas: CRUD · Empresas: CRUD · Users: SELECT]
    M --> T2[Tallas: CRUD · Empresas: CRUD · Users: SELECT propio]
    U --> T3[Tallas: SELECT · Users: SELECT propio]
```

`public.current_app_role()` es `SECURITY DEFINER`, no acepta parámetros, obtiene el UUID de `auth.uid()`, fija `search_path = ''` y solo `authenticated` puede ejecutarla. Evita la recursión al consultar `public.users` desde su propia política.

## Estructura del proyecto

```text
prismar-suite/
├── .clinerules/                     # Reglas de Cline (no versionadas)
├── memory-bank/                     # Memoria técnica local (no versionada)
├── public/
├── src/
│   ├── components/
│   │   ├── AppShell.tsx             # Shell con navegación filtrada por rol
│   │   ├── Modal.tsx
│   │   ├── ModulePlaceholder.tsx
│   │   ├── RowActionsMenu.tsx       # Menú flotante accesible reutilizable
│   │   └── navigation.ts            # NAV_ITEMS con roles permitidos
│   ├── features/
│   │   ├── auth/
│   │   │   ├── auth-context.ts      # estado de sesión y perfil
│   │   │   ├── AuthProvider.tsx     # sesión + consulta del perfil + caché
│   │   │   ├── LoginPage.tsx
│   │   │   ├── profile-api.ts       # SELECT del perfil propio (RLS)
│   │   │   ├── roles.ts             # roles, etiquetas y permisos
│   │   │   ├── RouteGuards.tsx      # RequireAuth, RequireRole
│   │   │   └── use-profile.ts       # claves y query del perfil
│   │   ├── tallas/                  # CRUD con permisos de UI
│   │   └── users/
│   │       ├── DeleteUserModal.tsx
│   │       ├── UserFormModal.tsx
│   │       ├── UsersPage.tsx
│   │       ├── UsersTable.tsx
│   │       ├── use-users.ts         # claves y mutaciones
│   │       ├── users-api.ts         # invoke de la Edge Function
│   │       └── users-schema.ts      # Zod del formulario
│   ├── lib/                         # supabase.ts, query-client.ts, zod-resolver.ts
│   ├── styles/                      # base, app-shell, auth, overlays, tallas, users
│   ├── types/database.ts            # tipos manuales (users, empresas, tallas)
│   ├── App.tsx                      # rutas explícitas y guardias
│   ├── main.tsx
│   └── index.css
├── supabase/
│   ├── config.toml                  # configuración local (registro cerrado, JWT)
│   ├── functions/
│   │   └── admin-users/
│   │       ├── index.ts             # entrada, CORS, identidad y rol
│   │       ├── http.ts              # errores y respuestas controladas
│   │       ├── operations.ts        # list / create / update / delete
│   │       └── validation.ts        # Zod y normalización
│   ├── migrations/
│   │   ├── 20261211000000_create_tallas.sql
│   │   ├── 20261212000000_create_users_rbac.sql
│   │   ├── 20261212000100_secure_tallas_rls.sql
│   │   └── 20261212000200_secure_empresas_rls.sql
│   └── tests/database/
│       ├── 01_users_schema.test.sql
│       ├── 02_rls_users.test.sql
│       ├── 03_rls_tallas.test.sql
│       └── 04_admin_guardrails.test.sql
├── MEJORAS.md
├── README.md
├── package.json
└── vite.config.ts
```

No existen `src/services/`, `src/hooks/` ni `src/layouts/`: la organización es por *feature* y hay un único layout (`AppShell`).

## Funcionalidades y módulos

| Módulo | Estado | Alcance |
|---|---|---|
| Autenticación | Implementado | Email + contraseña; sesión restaurada; sin registro público |
| Perfil y RBAC | Implementado en código | `public.users`, `current_app_role()`, estados de perfil y guardias |
| Shell y navegación | Implementado | Menú filtrado por rol; usuario y rol visibles |
| Tallas | Implementado | Lectura para todos; CRUD para Admin y Manager; UI oculta acciones a User |
| Gestionar usuarios | Implementado en código | Solo Admin; listado, búsqueda, alta, edición, rol, contraseña y borrado |
| Pedidos / Cuentas / Productos / Tipos de Prenda | Placeholder con acceso restringido | Solo Admin y Manager |
| Empresas | Solo base de datos | Sin interfaz; políticas condicionales en migración |
| Dashboard, pagos, comprobantes | No existe | Sin código ni tablas |

### Módulo Tallas

- `TallasPage.tsx` oculta el alta y el menú de acciones cuando el rol no es `admin` o `manager`.
- `tallas-api.ts` verifica las filas afectadas en `UPDATE` y `DELETE`: PostgREST no devuelve error cuando RLS impide la operación, solo 0 filas.
- RLS es la autoridad final: User recibe `42501` en `INSERT` y 0 filas en `UPDATE`/`DELETE`.

### Módulo Gestionar usuarios

- Ruta `/usuarios`, protegida con `RequireRole allow={['admin']}`.
- Tabla con las columnas **Usuario**, **Correo electrónico**, **Rol** y **Acciones**.
- Búsqueda local por nombre, apellido o correo.
- Botón `+ Nuevo usuario`; formularios de creación y edición con RHF + Zod.
- Menú de tres puntos con **Editar usuario** y **Eliminar usuario**.
- Confirmación de eliminación con nombre y correo.
- Notificaciones Sonner en la esquina superior derecha.
- El propio Admin no puede eliminar su cuenta ni cambiar su propio rol desde la interfaz y la Edge Function lo vuelve a impedir.

## Autenticación y RBAC

### Autenticación

1. `src/lib/supabase.ts` crea el cliente con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. `AuthProvider` se monta dentro de `QueryClientProvider` y `BrowserRouter`.
3. Al montar, se suscribe a `supabase.auth.onAuthStateChange` y consulta `supabase.auth.getSession()` para restaurar la sesión persistida.
4. Con sesión, consulta el perfil propio en `public.users` con el cliente normal (RLS). El perfil determina el rol.
5. `signOut` cierra la sesión y vacía la caché. Al cambiar de usuario también se descarta la caché anterior.
6. El registro público está deshabilitado en el proyecto remoto (verificado el 2026-12-12: `disable_signup: true`). No se modificó esa configuración.

### Estados de sesión y perfil

| Estado | Significado | Respuesta de la aplicación |
|---|---|---|
| `status = loading` | Restaurando sesión | Cargador de sesión |
| `status = anonymous` | Sin sesión | Redirección a `/login` |
| `profileStatus = loading` | Sesión presente, perfil sin validar | Cargador «Verificando permisos…» |
| `profileStatus = ready` | Perfil con rol admitido | Acceso a las rutas permitidas |
| `profileStatus = missing` | Cuenta Auth sin perfil | Pantalla de acceso no autorizado + cerrar sesión |
| `profileStatus = invalid` | Rol no reconocido | Pantalla de rol no válido + cerrar sesión |
| `profileStatus = error` | Fallo al consultar el perfil | Pantalla de error + reintentar + cerrar sesión |

### Rutas y permisos

| Ruta | Admin | Manager | User | Protección |
|---|---|---|---|---|
| `/login` | Redirige al shell | Redirige al shell | Redirige al shell | `RedirectIfAuthenticated` |
| `/tallas` | Sí | Sí | Sí | `RequireAuth` |
| `/pedidos`, `/cuentas`, `/productos`, `/tipos-de-prenda` | Sí | Sí | No (redirige a `/tallas`) | `RequireRole` con `BUSINESS_ROLES` |
| `/usuarios` | Sí | No (redirige a `/tallas`) | No (redirige a `/tallas`) | `RequireRole` con `ADMIN_ROLES` |

La navegación se filtra con `getNavItemsForRole()`. Ocultar un enlace es solo presentación: la ruta y la base de datos vuelven a comprobar el permiso.

### Roles

| Identificador | Etiqueta | Alcance |
|---|---|---|
| `admin` | Administrador | Acceso total y gestión de cuentas |
| `manager` | Manager | CRUD de módulos empresariales; sin gestión de usuarios |
| `user` | Usuario | Lectura de Tallas; sin acceso al resto de módulos |

La lista de roles admitidos vive en `src/features/auth/roles.ts` y en la restricción `users_role_check`. Un valor distinto no es válido en la base de datos y, si existiera, el cliente lo trata como `invalid` sin conceder acceso.

## Modelo de datos

| Tabla | Propósito | Clave | Restricciones principales | RLS |
|---|---|---|---|---|
| `public.users` | Perfil y rol de cada cuenta Auth | `id` → `auth.users(id)` `ON DELETE CASCADE` | `role IN ('admin','manager','user')`, email único, email normalizado y con formato, nombres no vacíos (≤80), `updated_at` | Habilitado; SELECT propio o Admin; sin escrituras de cliente |
| `public.tallas` | Catálogo de tallas | `id uuid` | `nombre` único y no vacío | Habilitado; SELECT admin/manager/user; escritura admin/manager |
| `public.empresas` | Instituciones afiliadas | No verificada | Estructura real no verificable sin acceso administrativo | Migración condicional por rol; DDL base pendiente |

### DDL de referencia de `public.users`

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

### Diagrama entidad-relación

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
        text email
    }
    USERS {
        uuid id PK
        text role
        text nombre
        text apellido
        text email UK
        timestamptz created_at
        timestamptz updated_at
    }
    TALLAS {
        uuid id PK
        text nombre UK
        timestamptz created_at
    }
    EMPRESAS {
        uuid id PK
        text nombre
        timestamptz created_at
    }

    AUTH_USERS ||--o| USERS : "perfil (ON DELETE CASCADE)"
```

`public.users` no tiene claves foráneas desde tablas empresariales. Cuando se creen pedidos o pagos, sus referencias al usuario deben usar `ON DELETE RESTRICT` o `ON DELETE SET NULL`, nunca `CASCADE`, para no borrar historial.

### Funciones y triggers

| Objeto | Tipo | Responsabilidad |
|---|---|---|
| `public.current_app_role()` | Función SQL `STABLE SECURITY DEFINER` | Devuelve el rol de `auth.uid()`; sin parámetros; `search_path = ''`; EXECUTE solo `authenticated` |
| `public.set_users_updated_at()` | Función de trigger | Actualiza `updated_at` |
| `public.enforce_last_admin()` | Función de trigger `SECURITY DEFINER` | Impide eliminar o degradar al último Admin; usa `pg_advisory_xact_lock` para serializar operaciones concurrentes |
| `users_enforce_last_admin` | Trigger `BEFORE UPDATE OR DELETE` | Aplica la protección anterior |
| `users_set_updated_at` | Trigger `BEFORE UPDATE` | Mantiene la marca de actualización |

> No debe ejecutarse `ALTER TABLE public.users FORCE ROW LEVEL SECURITY`: la función `current_app_role()` es `SECURITY DEFINER` y depende de que el propietario (postgres) no quede sujeto a RLS al leer la tabla.

### Políticas RLS

`public.users`:

| Política | Operación | Rol | Regla |
|---|---|---|---|
| `users_select_own_or_admin` | SELECT | `authenticated` | `id = auth.uid()` o `current_app_role() = 'admin'` |

No existen políticas de INSERT/UPDATE/DELETE. `authenticated` solo tiene `SELECT`; `anon` no tiene privilegios.

`public.tallas`:

| Política | Operación | Regla |
|---|---|---|
| `tallas_select_roles` | SELECT | `current_app_role() IN ('admin','manager','user')` |
| `tallas_insert_roles` | INSERT | `current_app_role() IN ('admin','manager')` |
| `tallas_update_roles` | UPDATE | `USING` y `WITH CHECK` con `admin` o `manager` |
| `tallas_delete_roles` | DELETE | `current_app_role() IN ('admin','manager')` |

La migración elimina **todas** las políticas previas de `tallas` antes de crear estas cuatro, para no dejar reglas residuales. Los privilegios de tabla (`SELECT/INSERT/UPDATE/DELETE` para `authenticated`) se mantienen porque PostgreSQL no distingue roles de aplicación; la autorización real la aplica RLS. `anon` no tiene privilegios.

`public.empresas`: migración condicional (`to_regclass`) con la misma matriz (Admin y Manager CRUD, User sin acceso). No referencia columnas, por lo que no inventa estructura; su aplicación remota requiere revisar antes las políticas existentes.

## Edge Function `admin-users`

Ubicación: `supabase/functions/admin-users/`. Es la única vía de administración de cuentas desde la aplicación.

| Acción | Datos admitidos | Resultado |
|---|---|---|
| `list` | Ninguno | Lista de perfiles ordenada por apellido y nombre |
| `create` | `nombre`, `apellido`, `email`, `password`, `role` | Perfil creado (sin contraseña) |
| `update` | `id` y, opcionalmente, `nombre`, `apellido`, `email`, `password`, `role` | Perfil actualizado |
| `delete` | `id` | Identificador eliminado |

El listado se construye desde `public.users`, no desde `auth.users`. Una cuenta Auth creada fuera de la función y sin perfil no aparece en el listado y no tiene acceso efectivo; debe corregirse con el procedimiento de bootstrap o SQL autorizado.

Validación y seguridad:

1. Exige `Authorization: Bearer <jwt>` y valida el token con `supabase.auth.getUser()`.
2. Consulta el perfil del solicitante con el cliente de servidor, filtrando por el UUID validado, y exige exactamente `role === 'admin'`. La autorización no depende de RLS ni de datos enviados por el frontend.
3. Valida el cuerpo con Zod (`.strict()`): rechaza acciones y campos no permitidos.
4. Normaliza nombre, apellido y correo; el correo se guarda en minúsculas.
5. Usa el cliente `service_role` solo en el servidor. Después de autorizar, ese mismo cliente ejecuta las operaciones administrativas. Las claves nuevas (`sb_secret_...`) no son JWT: el cliente las envía solo en `apikey`, porque un `Authorization: Bearer` con esa clave haría que PostgREST ejecutara la consulta como `anon` (error `42501`). Si la clave secreta coincide con la publicable, la función rechaza la operación.
6. No devuelve claves, tokens, contraseñas ni detalles internos.
7. Los errores de Auth se traducen a mensajes controlados.

Aprovisionamiento y confirmación de correo:

- `createUser` usa `email_confirm: true` porque el administrador verifica previamente que la dirección pertenece al usuario. Esta decisión es explícita y **no** cambia la configuración global de confirmaciones del proyecto.
- La contraseña inicial nunca se almacena en `public.users` ni se registra en logs.

Compensación de fallos parciales:

- Si falla el perfil tras crear la cuenta Auth, se intenta eliminar la cuenta. Si la compensación falla, se informa de un estado parcial, no de éxito.
- Si falla el perfil tras cambiar el correo en Auth, se intenta revertir el correo. Si la reversión falla, se informa de que requiere reconciliación manual.
- Si se cambió la contraseña y falla el perfil, se informa de que la contraseña sí se actualizó (no es reversible porque no se almacena).

Eliminación:

- No permite eliminar la propia cuenta.
- Comprueba el último Admin antes de llamar a Auth y la base de datos lo protege transaccionalmente.
- `auth.admin.deleteUser()` elimina la cuenta; la FK `ON DELETE CASCADE` elimina el perfil. No se borran registros empresariales.
- Si una relación impide la eliminación, se devuelve un error controlado.

Sesiones vigentes:

- `@supabase/supabase-js` 2.120.0 no expone una revocación de sesiones por UUID de usuario (`admin.signOut` requiere el JWT del afectado). Un JWT ya emitido puede seguir siendo válido hasta expirar, como advierte Supabase.
- La autorización efectiva no depende del JWT: el rol se consulta en `public.users` en cada operación RLS. Si el rol cambia, el nuevo rol se aplica de inmediato. Si la cuenta o el perfil desaparecen, `current_app_role()` devuelve `NULL` y el usuario queda sin acceso; el frontend detecta el perfil inexistente y bloquea la interfaz.

## TanStack Query

| Clave | Uso | Invalidación |
|---|---|---|
| `['current-user-profile', userId]` | Perfil autenticado (RLS) | Cambios propios, cierre de sesión, cambio de usuario |
| `['admin-users']` | Lista de usuarios (solo Admin, vía Edge Function) | Crear, editar y eliminar |
| `['tallas', userId]` | Catálogo de tallas | Mutaciones de tallas |

- El perfil se refresca al volver a la pestaña (`refetchOnWindowFocus: true`) para detectar cambios de rol o cuentas eliminadas.
- Al cerrar sesión o cambiar de usuario se limpia la caché; no quedan datos privados del usuario anterior.
- No se usan actualizaciones optimistas para permisos: la UI espera la confirmación del servidor.
- Tras crear/editar un usuario se invalida la lista; tras editar se invalida también el perfil propio (nombre o correo pueden cambiar). Tras eliminar se retira el registro de la caché y se refresca.

## Seguridad

| Capa | Estado |
|---|---|
| Supabase Auth | Email y contraseña; registro público deshabilitado (`disable_signup: true`, verificado el 2026-12-12) |
| Sesión en cliente | Persistida por `supabase-js`; limpieza de caché al cerrar sesión o cambiar de usuario |
| Autorización en SPA | Perfil validado + rutas con `RequireRole` + navegación filtrada |
| RLS | `public.users`, `public.tallas`; políticas por rol; `anon` sin privilegios |
| Privilegios PostgreSQL | `users`: solo `SELECT` a `authenticated`; `tallas`: CRUD a `authenticated`; escrituras de perfiles solo con `service_role` |
| Funciones SQL | `current_app_role()` sin parámetros, `SECURITY DEFINER`, `search_path = ''`, EXECUTE restringido |
| Triggers | Protección del último Admin y `updated_at` |
| Edge Functions | `admin-users`: JWT + rol Admin; `service_role` solo en servidor; cuerpo validado con Zod |
| Secretos | El frontend solo usa la clave publicable. `service_role` la inyecta el entorno de Edge Functions |
| Validación | Zod en cliente y servidor; restricciones CHECK, UNIQUE y FK en PostgreSQL |
| Datos históricos | Sin FK en cascada desde tablas empresariales; la cascada solo afecta a `auth.users` → `public.users` |

### Riesgos residuales

- **Validación remota pendiente:** las migraciones y la Edge Function se validaron en local, pero **no se aplicaron ni desplegaron en el proyecto remoto**. Hasta hacerlo, el remoto conserva las políticas anteriores de `tallas` y no tiene `public.users`.
- **`public.empresas`:** no existe en el esquema local creado por las migraciones; su migración condicional fue un no-op y **sus políticas no se validaron sobre una tabla real**. Tampoco se verificó su estructura remota.
- **Revocación de sesiones:** al eliminar la cuenta Auth, Supabase invalida el token y la función responde 401; con un perfil eliminado pero la cuenta Auth vigente, la función responde 403. En ambos casos la sesión queda sin autorización efectiva.
- **Bootstrap del primer Admin:** requiere un procedimiento manual autorizado (ver más abajo). El entorno local conserva `rbac-local-admin@prismar.test` para pruebas.
- **Acceso bloqueado hasta migrar:** el frontend exige un perfil válido. Si se despliega esta versión antes de aplicar `20261212000000_create_users_rbac.sql` y crear el primer perfil Admin, todas las cuentas verán la pantalla de acceso no autorizado. Aplica la migración y ejecuta el bootstrap en la misma ventana de despliegue.
- **Caché de esquema de PostgREST:** tras aplicar el DDL, si la API no reconoce `public.users`, fuerza la recarga con `notify pgrst, 'reload schema';` o espera la recarga automática.
- **Cabeceras de seguridad, CI/CD, recuperación de contraseña, MFA y suite de frontend:** siguen pendientes (ver `MEJORAS.md`).

## Pruebas y verificación

### Entorno local utilizado

| Dato | Valor |
|---|---|
| Node.js / npm | v22.22.3 · 10.9.8 |
| Supabase CLI | 3.6.0 (devDependency) |
| Docker | 29.10.1 |
| API / DB local | `http://127.0.0.1:54321` · `127.0.0.1:54322` |
| Comandos | `supabase start`, `supabase status`, `supabase db reset --local`, `supabase test db` |

La CLI 3.6 avisa de que `--local` es redundante y se eliminará en v4; se mantuvo para dejar explícito que el destino era local. No se ejecutó `link`, `db push`, `migration up`, `functions deploy` ni ningún comando contra el proyecto remoto.

### Pruebas pgTAP ejecutadas

| Archivo | Contenido | Aserciones | Resultado |
|---|---|---|---|
| `01_users_schema.test.sql` | Tabla, tipos, PK, FK y cascada, restricciones, índices, funciones, triggers, RLS, políticas y privilegios | 41 | PASS |
| `02_rls_users.test.sql` | Lectura propia, lectura global de Admin, denegación para Manager/User, cuenta sin perfil, escrituras denegadas, `anon` | 17 | PASS |
| `03_rls_tallas.test.sql` | CRUD por rol, 0 filas en escrituras de User, catálogo intacto, `anon` y privilegios | 17 | PASS |
| `04_admin_guardrails.test.sql` | Unicidad y formato del correo, roles inválidos, último Admin (borrar/degradar), cascada desde Auth | 15 | PASS |

**Resultado real:** `Files=4, Tests=90`, **90 aprobadas, 0 fallidas**, `Result: PASS`.

Las pruebas aíslan los datos dentro de la transacción y terminan en `rollback`: pueden ejecutarse después de la integración de `admin-users` sin que el Admin local altere los conteos. El trigger del último Admin se desactiva solo durante la limpieza del setup y se reactiva antes de las aserciones; no se reduce ninguna comprobación. Secuencia final ejecutada: integración **41 PASS** → pgTAP **90 PASS**.

Verificación directa del esquema local:

- `public.users` y `public.tallas` existen.
- `public.empresas` **no existe** en local: la migración condicional fue un no-op y sus políticas no se validaron sobre una tabla real.
- Políticas presentes: 4 en `tallas` y 1 en `users`.
- Triggers: `users_enforce_last_admin`, `users_set_updated_at`.
- `current_app_role`: `SECURITY DEFINER` y `search_path=""`.
- Grants: `authenticated` puede `SELECT` en `users` y CRUD en `tallas`, pero no `INSERT` en `users`; `anon` no tiene acceso.

### Integración de la Edge Function `admin-users`

Script reproducible sin dependencias: `supabase/tests/edge/admin-users.local.mjs` (`npm run test:functions:local`). Solo se ejecuta si `SUPABASE_URL` es `127.0.0.1:54321`/`localhost`; crea cuentas temporales y las elimina al final. Conserva un único Admin local (`rbac-local-admin@prismar.test`) para pruebas posteriores.

Para elegir una contraseña local con la que probar la interfaz, exporta `PRISMAR_LOCAL_ADMIN_PASSWORD` antes de ejecutar el script; si no se define, se genera una aleatoria. No se versiona ninguna contraseña:

```powershell
$env:PRISMAR_LOCAL_ADMIN_PASSWORD = '<clave-local-elegida>'
npm run test:functions:local
```

**Resultado real: 41 PASS, 0 FAIL.** Casos comprobados:

| Caso | Resultado |
|---|---|
| Solicitud sin `Authorization` | 401 del relay (`UNAUTHORIZED_NO_AUTH_HEADER`) |
| Login local de Admin, Manager y User | Correcto |
| Manager/User listan, crean o eliminan usuarios | 403 |
| Admin lista, crea, edita y elimina usuarios | Correcto (200/201) |
| Correo duplicado | 409 `email_taken` |
| Rol desconocido, campo extra o acción inválida | 400 |
| Cambio de nombre, correo, rol y contraseña | Correcto; sin exponer la contraseña |
| Contraseña anterior tras el cambio | Rechazada |
| Login con correo y contraseña nuevos | Correcto |
| Edición sin contraseña | Conserva la contraseña actual |
| Degradar un Admin y reutilizar su JWT | 403: el rol de BD manda, no el JWT |
| Eliminar la cuenta Auth y reutilizar su JWT | 401/403: sin autorización efectiva |
| Eliminar solo el perfil y reutilizar un JWT válido | 403 |
| Admin intenta eliminar su cuenta / cambiar su propio rol | 403 `self_delete` / `self_role_change` |
| Limpieza de cuentas temporales | Correcta |

El runtime local confirma `verifyJWT: true` para `admin-users`; no se usó `--no-verify-jwt`. Las compensaciones de creación y cambio de correo se revisaron en código, pero **no se inyectaron fallos parciales** para forzarlas; quedan pendientes de una prueba de fault injection.

### Lint, TypeScript y build

| Comprobación | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | Correcto (exit code 0) |
| Typecheck | `npx tsc -b` | Correcto (exit code 0) |
| Build | `npm run build` | Correcto. 2.510 módulos; JS 710,80 kB (gzip 206,60 kB); CSS 18,34 kB. Aviso de chunk > 500 kB |

### Verificación manual de interfaz

**No realizada**: no se automatizó un navegador ni se probó el login visual. Quedan pendientes: login, restauración de sesión, menú por rol, rutas protegidas, Tallas de solo lectura para User, CRUD para Manager/Admin, Gestionar usuarios solo para Admin, modales, caché y cierre de sesión.

## Instalación y configuración

### Requisitos

- Node.js `>= 22.12.0` (verificado con v22.22.3).
- npm 10.x.
- Proyecto de Supabase con Email habilitado y registro público deshabilitado.
- Supabase CLI y Docker para el entorno local y las pruebas pgTAP.

### Variables de entorno

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

`VITE_SUPABASE_PUBLISHABLE_KEY` es la clave pública. **Nunca** debe usarse `service_role` ni `sb_secret` en variables `VITE_*`. La Edge Function resuelve `SUPABASE_URL` y, en este orden, la clave publicable desde `SUPABASE_PUBLISHABLE_KEYS` (JSON, clave `default`), `SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEY`; y la clave secreta desde `SUPABASE_SECRET_KEYS` (JSON, clave `default`) o `SUPABASE_SERVICE_ROLE_KEY`. Los secretos solo existen en el entorno del servidor.

Para desarrollo local se creó un `.env.local` ignorado por Git (`*.local`) con la URL local y la clave **publishable** del stack local. Vite le da prioridad sobre `.env`, de modo que las credenciales remotas del `.env` no se reemplazan ni se versionan. El build de validación usó esas credenciales locales.

### Scripts

| Script | Comando | Uso |
|---|---|---|
| `npm run dev` | `vite` | Desarrollo |
| `npm run build` | `tsc -b && vite build` | Typecheck y build |
| `npm run lint` | `eslint .` | Lint |
| `npm run preview` | `vite preview` | Servir el build |
| `npm run test:db` | `supabase test db` | Pruebas pgTAP (requiere Supabase local) |
| `npm run test:functions:local` | `node supabase/tests/edge/admin-users.local.mjs` | Integración local de `admin-users`; requiere las variables del stack local |

### Supabase local

`supabase/config.toml` define un entorno local con registro cerrado (`enable_signup = false`), confirmaciones activas y `verify_jwt = true` para `admin-users`. No modifica el proyecto remoto. La CLI 3.6 renombró `[inbucket]` a `[local_smtp]` y movió las opciones de signup; se ajustó solo lo necesario para el esquema nuevo.

Comandos ejecutados:

```bash
npx supabase start
npx supabase status
npx supabase db reset --local
npx supabase test db
```

El stack quedó en `127.0.0.1:54321` (API), `127.0.0.1:54322` (PostgreSQL), Studio en `127.0.0.1:54323` y Mailpit en `127.0.0.1:54324`. `supabase start` sirvió la Edge Function sin necesidad de un `functions serve` separado; el runtime confirma `verifyJWT: true`.

### Migraciones

| Migración | Contenido | Estado |
|---|---|---|
| `20261211000000_create_tallas.sql` | DDL original de `tallas` y políticas provisionales | Aplicada en local; no se editó |
| `20261212000000_create_users_rbac.sql` | `public.users`, `current_app_role()`, triggers, RLS y privilegios | Aplicada y probada en local; **no aplicada en remoto** |
| `20261212000100_secure_tallas_rls.sql` | Reemplaza todas las políticas de `tallas` por la matriz por rol | Aplicada y probada en local; **no aplicada en remoto** |
| `20261212000200_secure_empresas_rls.sql` | Políticas por rol para `empresas` si la tabla existe | Aplicada en local como no-op (`empresas` no existe); **no validada sobre tabla real ni en remoto** |

No se editó ninguna migración preexistente, no se ejecutó `supabase db push`, no se hizo `db reset` contra un proyecto remoto y no se desplegaron Edge Functions.

## Bootstrap del primer administrador

La aplicación deniega el acceso a cualquier cuenta sin perfil válido. Por eso el primer Admin se crea con un procedimiento manual autorizado, nunca mediante registro público ni enviando `role: 'admin'` desde React.

1. Crear o localizar la cuenta en Supabase Auth desde el panel administrativo o con la API administrativa (correo y contraseña definidos por el responsable; no se versionan credenciales).
2. Recuperar su UUID real desde `auth.users` en el SQL Editor autorizado.
3. Insertar el perfil con rol `admin` (sustituir los valores entre `<>` por datos reales; el correo debe ir en minúsculas).
4. Verificar que el perfil y el UUID coinciden.
5. Iniciar sesión y comprobar el App Shell y **Gestionar usuarios**.

```sql
-- 1) Cuenta Auth real (usar el correo del administrador)
select id, email from auth.users where email = '<correo-del-administrador>';

-- 2) Perfil inicial (el UUID debe coincidir con auth.users.id)
insert into public.users (id, role, nombre, apellido, email)
values ('<uuid-de-auth>', 'admin', '<nombre>', '<apellido>', '<correo-del-administrador>');

-- 3) Verificación
select u.id, u.role, u.nombre, u.apellido, u.email, a.email as auth_email
from public.users u
join auth.users a on a.id = u.id;
```

Si el perfil no se inserta, la cuenta no obtiene acceso. Si se inserta con un rol distinto de `admin`, la aplicación lo trata según ese rol. No se incluyen UUID, correos ni contraseñas reales en migraciones, seeds o scripts versionados.

## Limitaciones actuales

- **Aplicación remota pendiente:** las migraciones y la Edge Function se validaron en local, pero no se aplicaron/desplegaron en el proyecto remoto. Hasta hacerlo, `public.users` no existe en remoto y `tallas` conserva las políticas anteriores.
- **`public.empresas`:** no existe en local; su migración condicional fue un no-op y sus políticas no se validaron sobre una tabla real. Tampoco se verificó su estructura remota.
- **Interfaz:** lint, TypeScript y build correctos, pero **no se realizó una prueba manual visual** con navegador y cuentas de los tres roles.
- **Funcionalidad:** pedidos, cuentas, productos, tipos de prenda, precios, pagos, comprobantes y dashboard no existen.
- **Autenticación:** sin recuperación de contraseña en la aplicación, sin MFA y sin política de contraseñas configurable.
- **Sesiones:** sin revocación global inmediata por usuario; al eliminar la cuenta Auth el token deja de servir (401) y al eliminar solo el perfil la función responde 403.
- **Operación:** sin CI/CD, sin configuración de hosting, sin cabeceras de seguridad y sin `.env.example`.
- **Rendimiento:** bundle único de 710,80 kB; sin división por rutas.
- **Documentación:** `memory-bank/` y `.clinerules/` no se versionan.
- **Entorno local:** el Admin `rbac-local-admin@prismar.test` permanece en la base local para futuras pruebas; no existe en remoto.

## Documentos relacionados

| Documento | Contenido |
|---|---|
| [`MEJORAS.md`](./MEJORAS.md) | Hallazgos con severidad, estado, evidencia y pruebas relacionadas |
| `supabase/migrations/*` | Migraciones versionadas (tallas original, RBAC, RLS de tallas y empresas) |
| `supabase/functions/admin-users/*` | Edge Function de administración de cuentas |
| `supabase/tests/database/*` | Pruebas pgTAP de esquema, RLS y protecciones |
| `supabase/tests/edge/admin-users.local.mjs` | Integración local de `admin-users` con cuentas temporales |
| `supabase/config.toml` | Configuración local (registro cerrado, JWT, Edge Runtime) |
| `src/features/auth/*` | Sesión, perfil, roles y guardias |
| `src/features/users/*` | Módulo Gestionar usuarios |
| `memory-bank/` | Memoria técnica local (no versionada) |
