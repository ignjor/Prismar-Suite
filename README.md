# Prismar Suite

Aplicación web empresarial para la gestión administrativa de **PRISMAR CONFECCIONES**. Este documento describe el estado **real y verificado** del repositorio en la fecha de auditoría; distingue de forma explícita lo implementado, lo parcial y lo pendiente. Los riesgos y las correcciones pendientes se detallan en [`MEJORAS.md`](./MEJORAS.md).

## Información general

| Dato | Valor |
|---|---|
| Nombre | Prismar Suite (`prismar-suite`, versión `0.0.0`, privada) |
| Tipo | Aplicación web empresarial (SPA) |
| Propósito | Gestión administrativa de PRISMAR CONFECCIONES: catálogos, pedidos, cuentas y finanzas |
| Frontend | React 19.3.1 + TypeScript 6.0.3 + Vite 8.4.2 |
| Backend | Supabase (Auth + PostgREST sobre PostgreSQL). No hay backend propio ni Edge Functions |
| Base de datos | PostgreSQL gestionado por Supabase. Tablas existentes: `public.empresas` y `public.tallas` |
| Autenticación | Supabase Auth (email + contraseña). Registro público habilitado en el proyecto remoto (ver `MEJORAS.md` SEC-01) |
| Autorización | Solo comprobación de sesión. **El RBAC por roles no está implementado** |
| Estado | Esqueleto funcional: login, shell de navegación y CRUD de Tallas. El resto de módulos son placeholders |
| Rama auditada | `development` |
| Commit auditado | `55934b3a9a8c6757d6cf015960c9f05dc9d5290b` (2026-12-11) |
| Fecha de auditoría | 2026-12-12 |
| Node.js / npm verificados | Node v22.22.3 · npm 10.9.8 |

> El árbol de trabajo contenía cambios sin commitear en `src/main.tsx` y `src/features/tallas/TallasPage.tsx` (posición de los avisos y textos de la pantalla de Tallas). Este README describe el código tal como está en el árbol de trabajo, no solo el commit.

## Descripción general

Prismar Suite busca centralizar los procesos administrativos de PRISMAR CONFECCIONES: catálogo de prendas y tallas, pedidos de clientes con medidas personalizadas, control de entregas y registro financiero de pagos asociados a cuentas bancarias. El objetivo funcional completo proviene de la documentación previa del proyecto; **no todo está construido**.

Lo que existe hoy:

- Autenticación con Supabase Auth y sesión persistida por el cliente oficial.
- Protección de rutas basada en la existencia de sesión.
- Shell de aplicación con navegación lateral, cierre de sesión y adaptación móvil.
- Módulo **Tallas** con listado, búsqueda local, alta, edición y borrado, usando TanStack Query, React Hook Form y Zod.
- Páginas provisionales para **Pedidos**, **Cuentas**, **Productos** y **Tipos de Prenda**.

Lo que **no** existe: pedidos, clientes, medidas, tipos de prenda, productos, precios por talla, cuentas bancarias, pagos, transacciones, comprobantes, dashboard, notificaciones, roles y permisos. La tabla `empresas` existe en la base de datos remota, pero no tiene interfaz ni módulo asociado.

## Stack tecnológico

### Dependencias de ejecución

Versiones resueltas verificadas con `npm ls --depth=0`.

| Tecnología | Versión | Responsabilidad real en el proyecto |
|---|---|---|
| `react` / `react-dom` | 19.3.1 | Renderizado de la SPA, contexto de autenticación, componentes |
| `react-router` | 8.5.4 | Enrutado declarativo con `<Routes>`, `<NavLink>` y guards de layout |
| `@supabase/supabase-js` | 2.120.0 | Cliente único de Supabase: `signInWithPassword`, `signOut`, `onAuthStateChange`, consultas PostgREST |
| `@tanstack/react-query` | 5.108.7 | Caché de servidor, estados de carga/error, mutaciones e invalidación |
| `react-hook-form` | 7.93.0 | Estado y envío de los formularios de acceso y de talla |
| `zod` | 4.6.7 | Esquemas de validación de los formularios |
| `sonner` | 2.0.8 | Notificaciones de éxito y error (`toast`) |
| `lucide-react` | 1.90.0 | Iconografía de navegación y acciones |
| `date-fns` | 4.4.0 | **Declarada, sin uso en el código actual** |
| `libphonenumber-js` | 1.13.18 | **Declarada, sin uso en el código actual** |

No se usa ninguna librería de estado global (Redux, Zustand, Jotai) ni de componentes UI: el estado vive en React Query, en el contexto de autenticación y en el estado local de cada página.

### Dependencias de desarrollo y herramientas

| Tecnología | Versión | Responsabilidad |
|---|---|---|
| `vite` | 8.4.2 | Servidor de desarrollo y build de producción |
| `@vitejs/plugin-react` | 6.3.1 | Transformación JSX y Fast Refresh |
| `typescript` | 6.0.3 | Tipado estático, configuración de proyecto (`tsc -b`) |
| `eslint` | 10.17.0 | Lint con configuración plana |
| `typescript-eslint` | 8.75.0 | Reglas de TypeScript |
| `eslint-plugin-react-hooks` | 7.1.1 | Reglas de hooks |
| `eslint-plugin-react-refresh` | 0.5.8 | Compatibilidad de Fast Refresh |
| `@eslint/js` / `globals` | 10.0.1 / 17.15.0 | Configuración base y globales del navegador |
| `@types/react` / `@types/react-dom` / `@types/node` | 19.3.3 / 19.3.0 / 26.6.12 | Tipos |
| `@vitejs/devtools`, `-rolldown`, `-vite` | 0.8.3 | Devtools de Vite, activas solo en `serve` |

No hay framework de pruebas, ni `@hookform/resolvers`, ni herramientas de CI instaladas.

## Arquitectura general

La aplicación es una **SPA** que habla directamente con Supabase. No hay servidor intermedio propio, capa BFF ni funciones serverless en el repositorio.

- **Presentación:** componentes React organizados por dominio en `src/features/` y componentes compartidos en `src/components/`.
- **Enrutado:** `react-router` 8 con `<Routes>` declarativas. `App.tsx` define `/login`, `/tallas` y una ruta de placeholder por cada elemento de `NAV_ITEMS` que no sea la ruta por defecto.
- **Estado de sesión:** `AuthProvider` mantiene `session` y `status` (`loading`, `authenticated`, `anonymous`) y los expone por contexto.
- **Acceso a datos:** cada feature encapsula sus llamadas en un archivo `*-api.ts` (`src/features/tallas/tallas-api.ts`). No existe una carpeta global `src/services/`.
- **Caché de servidor:** TanStack Query, con un `QueryClient` único creado en `src/lib/query-client.ts`.
- **Persistencia:** Supabase PostgreSQL a través de PostgREST, protegido por RLS y por los privilegios de los roles `anon` y `authenticated`.
- **Estilos:** CSS global con tokens en `src/styles/base.css`, clases tipo BEM y hojas por área (`app-shell.css`, `auth.css`, `overlays.css`, `tallas.css`).

```mermaid
flowchart TD
    U[Usuario] -->|HTTPS| SPA

    subgraph SPA["Prismar Suite · SPA React 19 + Vite 8"]
        direction TB
        R[React Router 8]
        subgraph PROVIDERS["Proveedores globales"]
            QC[QueryClientProvider]
            AP[AuthProvider]
        end
        GUARD[RouteGuards: RequireAuth / RedirectIfAuthenticated]
        SHELL[AppShell + NAV_ITEMS]
        PAGES["TallasPage · LoginPage · ModulePlaceholder"]
        HOOKS["use-tallas.ts (useQuery / useMutation)"]
        API["tallas-api.ts"]
    end

    API -->|"@supabase/supabase-js 2.120"| SDK[Cliente Supabase]
    SDK --> AUTH[Supabase Auth · GoTrue]
    SDK --> REST[Supabase PostgREST]
    REST --> RLS{RLS + privilegios PostgreSQL}
    RLS --> DB[("PostgreSQL<br/>public.empresas<br/>public.tallas")]
    AUTH --> USERS[("auth.users")]
```

Observaciones verificadas:

- El cliente Supabase se instancia una sola vez en `src/lib/supabase.ts` y se importa desde los módulos que lo necesitan.
- No hay llamadas a `fetch` propias ni un cliente HTTP alternativo.
- No existen Edge Functions (`supabase/functions/` no existe), funciones RPC, vistas ni triggers en el repositorio.
- No se usa Supabase Storage desde el código; la consulta a `/storage/v1/bucket` con la clave publicable devuelve una lista vacía.

## Diagramas técnicos

### Flujo de autenticación

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant L as LoginPage
    participant A as AuthProvider
    participant S as Supabase Auth
    participant R as RouteGuards

    U->>L: correo y contraseña
    L->>L: validación Zod
    L->>A: signIn(email, password)
    A->>S: signInWithPassword()
    S-->>A: Session o AuthError
    A-->>L: { error: string | null }
    alt credenciales válidas
        S-->>A: onAuthStateChange(SIGNED_IN)
        A->>A: status = authenticated
        R-->>U: redirección a /tallas
    else error
        L-->>U: mensaje traducido por describeAuthError
    end
    Note over A,S: Al arrancar se combinan onAuthStateChange<br/>y getSession() (ver MEJORAS.md AUTH-02)
```

### Autorización real frente a la matriz prevista

```mermaid
flowchart TD
    P[Petición de ruta] --> S{status de AuthProvider}
    S -->|loading| L[SessionLoader]
    S -->|anonymous| LOGIN["/login"]
    S -->|authenticated| OK[Acceso a cualquier ruta del shell]
    OK --> CRUD[CRUD de tallas según políticas de la migración]
```

El código solo distingue sesión presente o ausente. La matriz de roles que aparecía en la documentación anterior (Admin, Manager, Tienda, Contabilidad) **no está implementada** ni en la interfaz ni en la base de datos.

### Flujo de datos entre frontend y Supabase

```mermaid
sequenceDiagram
    autonumber
    participant C as TallasPage
    participant H as use-tallas.ts
    participant Q as TanStack Query
    participant API as tallas-api.ts
    participant P as PostgREST
    participant D as PostgreSQL

    C->>H: useTallasQuery(userId)
    H->>Q: useQuery(['tallas', userId])
    Q->>API: fetchTallas()
    API->>P: from('tallas').select('id, nombre').order('nombre')
    P->>D: SELECT con RLS
    D-->>P: filas permitidas
    P-->>API: data o PostgrestError
    API-->>Q: Talla[] o Error traducido
    Q-->>C: data / isPending / isError

    C->>H: useCreateTalla(userId).mutateAsync(nombre)
    H->>API: createTalla(nombre)
    API->>P: insert({ nombre })
    P-->>API: error o éxito
    API-->>H: void
    H->>Q: invalidateQueries(['tallas', userId])
    Q->>API: refetch de la lista
```

### Funcionamiento de la caché

```mermaid
flowchart LR
    M[Montaje de TallasPage] --> Q{¿Datos en caché<br/>y frescos?}
    Q -->|sí, menos de 60 s| USE[Usar datos cacheados]
    Q -->|no| FETCH[fetchTallas]
    FETCH --> STORE[Guardar en caché]
    STORE --> USE
    USE --> IDLE[Inactividad]
    IDLE -->|5 min sin observadores| GC[Eliminar del garbage collector]
    MUT[Mutación create/update/delete] --> INV[invalidateQueries(tallasKeys.all)]
    INV --> FETCH
    OUT[signOut o sesión ausente] --> CLEAR[queryClient.clear]
    CLEAR --> Q
```

### Ciclo de vida del módulo Tallas

```mermaid
flowchart TD
    A[Abrir /tallas] --> B[fetchTallas]
    B -->|error| E1[Banner de error + Reintentar]
    B -->|vacío| E2[Estado vacío + Nueva talla]
    B -->|datos| T[Tabla + búsqueda local]
    T --> N[Nueva talla]
    T --> M[Menú de fila]
    M --> ED[Editar talla]
    M --> DE[Eliminar talla]
    N --> F[Modal con formulario Zod]
    ED --> F
    F -->|guardar| S[Mutación + invalidación]
    DE --> C[Modal de confirmación]
    C -->|confirmar| S
    S -->|éxito| TO[toast.success]
    S -->|error| TE[toast.error]
    TO --> B
    TE --> T
```

## Estructura del proyecto

```text
prismar-suite/
├── .clinerules/                  # Reglas de desarrollo de Cline (no versionadas)
│   ├── 01-engineering-standards.md
│   └── 02-memory-bank.md
├── memory-bank/                  # Memoria técnica local (no versionada)
│   ├── index.md
│   ├── active-context.md
│   └── progress.md
├── public/
│   ├── favicon.svg               # Único recurso público referenciado por index.html
│   └── icons.svg                 # Sin uso
├── src/
│   ├── assets/                   # hero.png, react.svg, vite.svg (sin uso)
│   ├── components/
│   │   ├── AppShell.tsx          # Layout protegido: barra lateral, topbar móvil, cierre de sesión
│   │   ├── Modal.tsx             # Modal accesible con portal, foco atrapado y Escape
│   │   ├── ModulePlaceholder.tsx # Página provisional de módulos no implementados
│   │   └── navigation.ts         # NAV_ITEMS y tipo NavItem
│   ├── features/
│   │   ├── auth/
│   │   │   ├── auth-context.ts   # Contexto y hook useAuth
│   │   │   ├── AuthProvider.tsx  # Sesión, signIn, signOut y limpieza de caché
│   │   │   ├── LoginPage.tsx     # Formulario de acceso con RHF + Zod
│   │   │   └── RouteGuards.tsx   # RequireAuth, RedirectIfAuthenticated, DEFAULT_ROUTE
│   │   └── tallas/
│   │       ├── DeleteTallaModal.tsx
│   │       ├── TallaFormModal.tsx
│   │       ├── TallaRowMenu.tsx  # Menú flotante accesible con teclado
│   │       ├── tallas-api.ts     # Consultas PostgREST y traducción de errores
│   │       ├── talla-schema.ts   # Esquema Zod y límite de longitud
│   │       ├── TallasPage.tsx    # Página: búsqueda, estados y orquestación
│   │       ├── TallasTable.tsx
│   │       └── use-tallas.ts     # Hooks de consulta y mutación
│   ├── lib/
│   │   ├── query-client.ts       # QueryClient y opciones por defecto
│   │   ├── supabase.ts           # Cliente único de Supabase
│   │   └── zod-resolver.ts       # Adaptador propio Zod → React Hook Form
│   ├── styles/
│   │   ├── app-shell.css         # Shell, navegación y encabezados de página
│   │   ├── auth.css              # Pantalla de acceso
│   │   ├── base.css              # Tokens, reset, botones, campos, tablas, formularios
│   │   ├── content-gutters.css   # Token --content-gutter
│   │   ├── overlays.css          # Modales y menú flotante
│   │   └── tallas.css            # Ajustes específicos del módulo
│   ├── types/
│   │   └── database.ts           # Tipos manuales de public.empresas y public.tallas
│   ├── App.tsx                   # Definición de rutas
│   ├── index.css                 # Reset de la plantilla (duplicado con base.css)
│   ├── main.tsx                  # Punto de entrada y proveedores
│   └── vite-env.d.ts             # Tipado de las variables VITE_*
├── supabase/
│   └── migrations/
│       └── 20261211000000_create_tallas.sql
├── .env                          # Local, ignorado por Git (solo VITE_*)
├── .gitignore
├── eslint.config.js
├── index.html
├── MEJORAS.md
├── package.json / package-lock.json
├── README.md
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
└── vite.config.ts
```

No existen `src/services/`, `src/hooks/` ni `src/layouts/`: el proyecto usa una organización por *feature* y un único layout (`AppShell`). Tampoco existen `supabase/config.toml`, `supabase/functions/` ni `.github/`.

## Funcionalidades y módulos

| Módulo | Estado | Evidencia y alcance |
|---|---|---|
| Autenticación (login/logout) | **Implementado** | `src/features/auth/*`; email y contraseña contra Supabase Auth; errores traducidos; sesión restaurada por el cliente |
| Protección de rutas | **Implementado (solo sesión)** | `RouteGuards.tsx`; `RequireAuth` y `RedirectIfAuthenticated` |
| Shell de aplicación | **Implementado** | `AppShell.tsx`; barra lateral fija en escritorio, cajón con *scrim* en móvil, cierre de sesión con `toast` de error |
| Tallas | **Implementado en código** | Listado, búsqueda local, alta, edición y borrado con RHF + Zod, TanStack Query y Sonner |
| Pedidos | **Pendiente (placeholder)** | `ModulePlaceholder` en `/pedidos` |
| Cuentas | **Pendiente (placeholder)** | `ModulePlaceholder` en `/cuentas` |
| Productos | **Pendiente (placeholder)** | `ModulePlaceholder` en `/productos` |
| Tipos de Prenda | **Pendiente (placeholder)** | `ModulePlaceholder` en `/tipos-de-prenda` |
| Empresas / Colegios | **Solo base de datos** | La tabla existe en remoto; no hay ruta, pantalla ni servicio |
| Dashboard, notificaciones, comprobantes, pagos, transacciones | **No existe** | Sin código ni tablas |

### Módulo Tallas

- **Página:** `src/features/tallas/TallasPage.tsx`. Orquesta búsqueda local, estados de carga, vacío y error, y los modales de alta/edición y borrado.
- **Tabla:** `TallasTable.tsx` muestra `nombre` y un menú de acciones por fila (`TallaRowMenu.tsx`, con roles ARIA, navegación con flechas, `Home`/`End`, cierre con `Escape` y reposicionamiento en el viewport).
- **Formulario:** `TallaFormModal.tsx` con `tallaSchema` (`min 1`, `max 40`, `trim`). Usa el `Modal` compartido, que atrapa el foco y bloquea el scroll del `body`.
- **Borrado:** `DeleteTallaModal.tsx` confirma la acción y muestra el nombre del registro.
- **Datos:** `tallas-api.ts` selecciona solo `id, nombre` y ordena por `nombre`. No hay paginación ni filtros en servidor.
- **Caché:** `use-tallas.ts` define `tallasKeys.all(userId)` y habilita la consulta solo con sesión. Toda mutación invalida esa clave.
- **Permisos:** no hay comprobación de rol; cualquier sesión válida ve el módulo.

## Autenticación y RBAC

### Autenticación

1. `src/lib/supabase.ts` crea el cliente con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Si faltan, lanza un error en la importación.
2. `AuthProvider` se monta dentro de `QueryClientProvider` y `BrowserRouter` (`src/main.tsx`).
3. Al montar, se suscribe a `supabase.auth.onAuthStateChange` y consulta `supabase.auth.getSession()` para restaurar la sesión persistida. `status` empieza en `loading`.
4. `signIn` llama a `signInWithPassword` con el correo recortado y traduce los errores conocidos (`invalid_credentials`, `email_not_confirmed`, `user_banned`, `429`, errores de red).
5. `signOut` llama a `supabase.auth.signOut()` y vacía la caché de TanStack Query.
6. `RouteGuards` decide entre mostrar el cargador, redirigir a `/login` o renderizar el `Outlet`.

La sesión la persiste y la refresca el propio `@supabase/supabase-js` (almacenamiento local del navegador). No hay backend propio que emita cookies.

### Autorización: estado real

No existe RBAC. `RequireAuth` solo comprueba que haya sesión; `AppShell` muestra todos los `NAV_ITEMS`; no se consulta ningún rol. En la base de datos no existen tablas de perfiles, usuarios ni roles (`profiles`, `perfiles`, `usuarios` y `roles` responden `PGRST205`).

| Sujeto | Rutas de la SPA | `public.tallas` | `public.empresas` |
|---|---|---|---|
| `anon` | Solo `/login` | Sin privilegios: `42501` (verificado) | Sin privilegios: `42501` (verificado) |
| `authenticated` (cualquier cuenta) | Todas las rutas del shell | `SELECT/INSERT/UPDATE/DELETE` según la migración (`using (true)`); el estado remoto no es verificable | No verificado |

La migración advierte expresamente que las políticas son provisionales hasta que exista el modelo de roles. El detalle y la corrección están en `MEJORAS.md` (AUTH-01, RLS-01, SEC-01).

### Matriz objetivo documentada (no implementada)

Esta matriz proviene de la documentación anterior del proyecto y de la nota de revisión de la migración. **No está implementada**; se conserva como referencia para el diseño del RBAC.

| Entidad | Admin | Manager | Tienda | Contabilidad |
|---|---|---|---|---|
| Usuarios | Crear, leer, editar, eliminar | — | — | — |
| Tipos de prenda | CRUD | CRUD | — | — |
| Colegios / Empresas | CRUD | CRUD | — | — |
| Productos | CRUD | CRUD | Leer, editar | — |
| Pedidos | CRUD | CRUD | Crear, leer, editar | — |
| Contabilidad (cuentas y pagos) | CRUD | CRUD | — | CRUD |

## Modelo de datos

Solo existen dos tablas en el proyecto remoto. No hay vistas, funciones, triggers ni secuencias propias declaradas en el repositorio.

| Tabla | Propósito | Columnas | Clave primaria | Restricciones | RLS | Estado |
|---|---|---|---|---|---|---|
| `public.empresas` | Instituciones afiliadas (empresas y colegios) | No verificables por falta de acceso de lectura. `src/types/database.ts` asume `id`, `nombre`, `created_at` | `id` (según tipos, no verificado) | No verificables | No verificable; `anon` recibe `42501` | Existe en remoto, sin migración en el repositorio y sin interfaz |
| `public.tallas` | Tallas disponibles para los productos | `id uuid`, `nombre text`, `created_at timestamptz` | `id` | `tallas_nombre_unique`, `tallas_nombre_not_blank` | Habilitado en la migración, cuatro políticas permisivas para `authenticated` | Existe en remoto (`anon` recibe `42501`); DDL definido solo en `20261211000000_create_tallas.sql` |

### DDL de referencia de `tallas`

```sql
create table if not exists public.tallas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now(),
  constraint tallas_nombre_unique unique (nombre),
  constraint tallas_nombre_not_blank check (length(btrim(nombre)) > 0)
);
alter table public.tallas enable row level security;
revoke all on public.tallas from anon;
grant select, insert, update, delete on public.tallas to authenticated;
```

Índices: la restricción `unique (nombre)` crea un índice único; no hay otros índices declarados. No hay claves foráneas porque no existen tablas relacionadas.

### Diagrama entidad-relación

```mermaid
erDiagram
    EMPRESAS {
        uuid id PK
        text nombre
        timestamptz created_at
    }
    TALLAS {
        uuid id PK
        text nombre UK
        timestamptz created_at
    }
```

`EMPRESAS` se representa con las columnas declaradas en `src/types/database.ts`; no fue posible verificarlas contra la base de datos. **No existe ninguna relación entre `empresas` y `tallas`** en el esquema actual, ni tablas de productos, pedidos, clientes, pagos o cuentas.

## TanStack Query y optimización

### Configuración global

`src/lib/query-client.ts` crea un `QueryClient` único con estas opciones:

| Opción | Valor | Efecto |
|---|---|---|
| `queries.staleTime` | `60_000` ms | Los datos se consideran frescos durante un minuto; no se refetch al remontar dentro de ese periodo |
| `queries.gcTime` | `5 * 60_000` ms | La caché inactiva se elimina a los cinco minutos |
| `queries.retry` | `1` | Un reintento ante fallo de consulta |
| `queries.refetchOnWindowFocus` | `false` | No se refetch al recuperar el foco |
| `mutations.retry` | `0` | Las mutaciones no se reintentan |
| `refetchOnReconnect` | Valor por defecto (`true`) | Se refetch al recuperar la conexión |

### Claves y ciclo de vida

- Clave única del módulo: `tallasKeys.all(userId)` → `['tallas', userId ?? 'sin-sesion']` (`src/features/tallas/use-tallas.ts`).
- Incluir el `userId` separa la caché entre cuentas y evita mostrar datos de otra sesión.
- `useTallasQuery` solo se ejecuta con `enabled: Boolean(userId)`.
- Las tres mutaciones (`create`, `update`, `delete`) invalidan `tallasKeys.all(userId)` en `onSuccess`, lo que provoca un refetch de la lista.
- `AuthProvider` ejecuta `queryClient.clear()` cuando no hay sesión y tras `signOut`.
- No hay actualizaciones optimistas, ni `setQueryData`, ni paginación infinita.

### Consultas realizadas

| Operación | Tabla | Columnas | Filtros | Orden |
|---|---|---|---|---|
| `fetchTallas` | `tallas` | `id, nombre` | Ninguno | `nombre` ascendente |
| `createTalla` | `tallas` | — | — | — |
| `updateTalla` | `tallas` | — | `id =` | — |
| `deleteTalla` | `tallas` | — | `id =` | — |

No hay consultas en otros módulos. No se detectaron patrones N+1 ni consultas por pulsación: la búsqueda del módulo Tallas es local sobre los datos ya cargados. La lista completa se descarga sin paginación, lo cual es aceptable para un catálogo pequeño, pero deberá revisarse cuando existan pedidos y productos.

## Seguridad

### Capas existentes

| Capa | Estado verificado |
|---|---|
| Supabase Auth | Email y contraseña habilitados; OAuth y usuarios anónimos deshabilitados; confirmación de correo activa; **registro público habilitado** |
| Sesión en el cliente | Persistida por `supabase-js`; restaurada al arrancar; limpieza de caché al cerrar sesión |
| Autorización en la SPA | Solo existencia de sesión; sin roles |
| RLS | Habilitado en la migración de `tallas`; políticas `using (true)` para `authenticated`; `anon` sin privilegios |
| Privilegios PostgreSQL | `revoke all ... from anon` y `grant select, insert, update, delete ... to authenticated` para `tallas`; `empresas` no verificable |
| Funciones SQL / RPC | No existen |
| Triggers | No existen |
| Storage | No se usa desde el código; sin buckets visibles para `anon` |
| Edge Functions | No existen |
| Secretos | Solo la clave publicable en `.env` (ignorado por Git). No hay `service_role` ni credenciales administrativas en el repositorio |
| Validación | Zod en los formularios; sin validación de servidor más allá de las restricciones SQL |
| Protección de rutas | `RequireAuth` por sesión; rutas desconocidas redirigen a `/tallas` |

### Riesgos identificados

Los riesgos **no están resueltos**. El detalle, la severidad y el procedimiento de corrección están en [`MEJORAS.md`](./MEJORAS.md):

- **SEC-01** registro público de cuentas.
- **AUTH-01** ausencia de RBAC.
- **RLS-01** políticas permisivas en `tallas`.
- **SEC-02** ausencia de cabeceras de seguridad y CSP.
- **AUTH-02 / AUTH-03** inicialización de sesión y flujos de recuperación.
- **DATA-02 / DATA-03** integridad y validación en la base de datos.

No se identificaron usos de `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `console.log`, `@ts-ignore` ni `any` explícito en `src/`.

## Pruebas y verificación

No existe suite de pruebas. Los scripts disponibles son `dev`, `build` (que incluye `tsc -b`), `lint` y `preview`.

| Comprobación | Comando | Resultado real (2026-12-12) |
|---|---|---|
| Lint | `npm run lint` | Correcto, exit code 0, sin avisos |
| Typecheck + build | `npm run build` | Correcto, exit code 0. 2.498 módulos transformados. JS 688,61 kB (gzip 201,47 kB); CSS 16,67 kB. Aviso de chunk > 500 kB |
| Typecheck aislado | `npx tsc -b` | Correcto, exit code 0 |
| Dependencias | `npm ls --depth=0` | 28 paquetes directos resueltos sin conflictos |
| Vulnerabilidades | `npm audit --json` | 0 vulnerabilidades sobre 254 dependencias |
| Pruebas unitarias | — | No existen |
| Pruebas de integración / E2E | — | No existen |
| Pruebas de RLS | — | No existen |
| Verificación manual del login y CRUD | — | **No realizada**: no se dispone de credenciales de una cuenta autorizada en este entorno |

Las comprobaciones contra Supabase fueron de solo lectura (API REST y `/auth/v1/settings`). No se ejecutaron migraciones ni escrituras.

## Instalación y configuración

### Requisitos

- Node.js `>= 22.12.0` (verificado con v22.22.3). El proyecto no declara `engines` ni `.nvmrc` (ver `MEJORAS.md` DEP-02).
- npm 10.x (verificado con 10.9.8).
- Un proyecto de Supabase con Email habilitado.

### Instalación

```bash
git clone <repositorio>
cd prismar-suite
npm ci
```

### Variables de entorno

Crear un `.env` en la raíz con **solo estos nombres** (los valores se obtienen del panel de Supabase, en Project Settings → API):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

`VITE_SUPABASE_PUBLISHABLE_KEY` es la clave pública del cliente. **Nunca** debe usarse `service_role` en variables `VITE_*`: se expondría en el navegador. No existe `.env.example` en el repositorio (ver `MEJORAS.md` OPS-03).

### Scripts

| Script | Comando | Uso |
|---|---|---|
| `npm run dev` | `vite` | Servidor de desarrollo con HMR |
| `npm run build` | `tsc -b && vite build` | Typecheck y build de producción en `dist/` |
| `npm run lint` | `eslint .` | Lint de todo el proyecto |
| `npm run preview` | `vite preview` | Servir localmente el build |

### Base de datos

El repositorio contiene una única migración sin aplicar por un flujo automatizado: `supabase/migrations/20261211000000_create_tallas.sql`. Su ejecución debe revisarse y realizarse manualmente en el SQL Editor de Supabase con un rol administrativo. **No se ejecutó durante esta auditoría.**

No hay Supabase CLI instalado, ni `supabase/config.toml`, ni proyecto local, ni historial de migraciones verificable. La tabla `empresas` existe en remoto sin migración en el repositorio.

### Build y despliegue

`npm run build` genera `dist/` (ignorado por Git). No hay configuración de hosting ni rewrite SPA en el repositorio; con `BrowserRouter`, el hosting debe devolver `index.html` para cualquier ruta (ver `MEJORAS.md` OPS-02). No existe CI/CD (OPS-01).

## Limitaciones actuales

- **Funcionales:** pedidos, clientes, productos, tipos de prenda, medidas, cuentas, pagos, transacciones, comprobantes, dashboard y notificaciones no existen. Cuatro de los cinco elementos de navegación abren un placeholder.
- **Autorización:** no hay RBAC. Cualquier cuenta autenticada accede a todo; el registro público está habilitado.
- **Base de datos:** solo `empresas` y `tallas`; no hay claves foráneas, vistas, funciones ni triggers declarados en el repositorio. `empresas` no tiene DDL versionado y sus columnas no se pudieron verificar.
- **RLS:** las políticas de `tallas` son permisivas por diseño provisional; no fue posible auditarlas en remoto.
- **Autenticación:** sin recuperación de contraseña, sin MFA y sin gestión de usuarios desde la aplicación.
- **Pruebas:** sin pruebas unitarias, de integración, E2E ni de RLS.
- **Operación:** sin CI/CD, sin configuración de despliegue, sin `.env.example` y sin versión de Node fijada.
- **Rendimiento:** un único bundle de 688,61 kB; sin división por rutas.
- **Documentación:** el Memory Bank y las reglas de Cline no están versionados; este README y `MEJORAS.md` son la referencia versionada.
- **No verificable desde este entorno:** políticas RLS efectivas, privilegios de `authenticated`, historial de migraciones, configuración completa de Auth, buckets privados de Storage, cabeceras del hosting y separación de entornos. El detalle está en `MEJORAS.md`, sección 8.

## Documentos relacionados

| Documento | Contenido |
|---|---|
| [`MEJORAS.md`](./MEJORAS.md) | Auditoría completa: 39 hallazgos con severidad, evidencia, impacto y corrección propuesta |
| `supabase/migrations/20261211000000_create_tallas.sql` | DDL de referencia de `tallas`, con políticas RLS provisionales |
| `memory-bank/` | Memoria técnica local (no versionada): `index.md`, `active-context.md`, `progress.md` |
| `.clinerules/01-engineering-standards.md` | Estándares de ingeniería aplicados en la auditoría (no versionado) |
| `.clinerules/02-memory-bank.md` | Reglas de mantenimiento de la memoria (no versionado) |
| `src/types/database.ts` | Tipos manuales del esquema; deben regenerarse desde Supabase |

