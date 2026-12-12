# Prismar Suite

Aplicación web interna de gestión administrativa para **PRISMAR CONFECCIONES**. Es una SPA (React + Vite) que usa Supabase para autenticación, base de datos PostgreSQL con RLS, PostgREST y una Edge Function administrativa.

Este documento describe el estado verificable del repositorio al **2026-12-12** (rama `development`, base `5b2090c`, con la implementación del módulo Productos en el árbol de trabajo, aún sin commit).

| Elemento | Estado |
|---|---|
| Código y documentación | Revisados en la rama `development` (base `5b2090c` + Productos sin commit) |
| Lint, TypeScript y build | **Correctos** (`npm run lint`, `npx tsc -b`, `npm run build`) |
| Pruebas pgTAP locales | **328/328 PASS** (9 archivos; 238 previas + 78 de Productos + 12 del límite de medidas) |
| Integración local `admin-users` | **41/41 PASS** |
| Integración local Tallas/Empresas/Tipos de prenda (RLS, orden, normalización, límite) | **42/42 PASS** |
| Integración local Productos (RPC, RLS, invariantes) | **37/37 PASS** |
| Dependencias | `npm audit`: **0 vulnerabilidades** (269 dependencias) |
| Proyecto remoto de Supabase | **No verificado** desde este entorno |
| Migraciones y snippets en remoto | **No verificados**; la migración de Productos solo se aplicó en local |
| Prueba visual en navegador | **No realizada** |
| Secretos en archivos versionados | No hay archivos de entorno versionados y `.env` está ignorado por Git; no se reprodujo un escaneo completo del historial en esta revisión |

## 1. Descripción general

| Dato | Valor |
|---|---|
| Nombre | Prismar Suite (`prismar-suite`, versión `0.0.0`, privada) |
| Tipo | SPA empresarial + Supabase (Auth, PostgREST, PostgreSQL y Edge Functions) |
| Propósito | Centralizar la gestión administrativa de PRISMAR CONFECCIONES |
| Rama de trabajo | `development` |
| Estado general | Autenticación, RBAC, catálogos (Tallas, Empresas, Tipos de prenda), administración de usuarios y módulo Productos con variantes implementados; Pedidos y Cuentas pendientes |

Prismar Suite **no es un producto terminado**. La implementación actual cubre acceso, autorización por roles, tres catálogos maestros, la administración de cuentas y el módulo Productos (producto general + variantes por talla). Pedidos, clientes, cuentas y pagos todavía no existen.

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
- Módulo **Gestionar usuarios** (solo Admin) a través de la Edge Function `admin-users`.
- RLS y privilegios SQL por rol en `public.users`, en los tres catálogos y en las dos tablas de Productos.
- Controles para mostrar u ocultar contraseñas en el login y en el formulario de usuarios.
- Pruebas pgTAP e integraciones locales.

**Fuera del alcance actual:**

- Pedidos, clientes, cuentas bancarias, pagos, comprobantes, dashboard y reportes.
- Medidas personalizadas por cliente y copias históricas de precios/tallas en pedidos (el modelo de Productos queda preparado para esa relación).
- Recuperación de contraseña, cambio de contraseña por el propio usuario, MFA, auditoría funcional y notificaciones por correo.
- Inventario, movimientos de stock e historial de precios.
- Integración de Storage desde la aplicación.
- Configuración de hosting y CI/CD.

## 3. Módulos y funcionalidades

| Módulo | Ruta | Estado real | Admin | Manager | User |
|---|---|---|---|---|---|
| Iniciar sesión | `/login` | Implementado | — | — | — |
| Tallas | `/tallas` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Empresas | `/empresas` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Tipos de prenda | `/tipos-de-prenda` | CRUD completo; lectura para todos | CRUD | CRUD | Lectura |
| Gestionar usuarios | `/usuarios` | Implementado solo para Admin; usa `admin-users` | CRUD | Sin acceso | Sin acceso |
| Pedidos | `/pedidos` | Placeholder informativo | Acceso | Acceso | Redirige a `/tallas` |
| Cuentas | `/cuentas` | Placeholder informativo | Acceso | Acceso | Redirige a `/tallas` |
| Productos | `/productos` | Implementado; Admin y Manager gestionan, solo Admin elimina | CRUD + eliminar | Crear, editar, desactivar, reactivar | Sin acceso |

La ruta raíz y las rutas desconocidas redirigen a `/tallas` (`DEFAULT_ROUTE` en `src/features/auth/RouteGuards.tsx`).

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

## 4. Roles y permisos reales

| Rol | Etiqueta | Alcance |
|---|---|---|
| `admin` | Administrador | Todo el sistema y administración de cuentas |
| `manager` | Manager | Catálogos (Tallas, Empresas, Tipos de prenda) y módulos provisionales; sin usuarios |
| `user` | Usuario | Lectura de los tres catálogos; sin módulos provisionales ni usuarios |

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
| Pedidos y Cuentas | Placeholder | Placeholder | No |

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
| `date-fns` | 4.4.0 | Declarada; **sin uso actual** |
| `libphonenumber-js` | 1.13.18 | Declarada; **sin uso actual** |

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
| `@types/node` | 26.6.12 |
| `@types/react` | 19.3.3 |
| `@types/react-dom` | 19.3.0 |
| `@vitejs/devtools*` | 0.8.3 |
| `@eslint/js` | 10.0.1 |
| `globals` | 17.15.0 |

No hay framework de pruebas de frontend (Vitest, Jest, Testing Library o Playwright), no está instalado `@hookform/resolvers` y no existe configuración de CI/CD en el repositorio.

## 6. Arquitectura general

La SPA habla directamente con Supabase para las lecturas y escrituras sujetas a RLS. Las operaciones privilegiadas de administración de cuentas pasan por la Edge Function `admin-users`, que valida el JWT y el rol antes de usar la clave secreta de servidor.

```mermaid
flowchart LR
    U[Usuario] --> SPA[Prismar Suite<br/>React 19 + Vite 8]
    SPA -->|Auth| AUTH[Supabase Auth]
    SPA -->|PostgREST + JWT| REST[PostgREST]
    SPA -->|functions.invoke| FN[Edge Function<br/>admin-users]
    FN -->|getUser JWT| AUTH
    FN -->|clave secreta solo en servidor| REST
    REST --> RLS[RLS + privilegios SQL]
    RLS --> PG[(PostgreSQL)]
```

Puntos clave:

- El cliente Supabase se crea una vez en `src/lib/supabase.ts` con la clave publicable.
- La clave `service_role`/`sb_secret_*` no existe en el frontend, en variables `VITE_*` ni en archivos versionados. Solo está disponible en el entorno de la Edge Function.
- El rol se obtiene de `public.users`; nunca de `user_metadata`.
- Los catálogos se leen y escriben directamente con RLS. La administración de cuentas pasa siempre por la Edge Function.
- El repositorio versiona migraciones, pero **el estado remoto no se puede reconstruir ni verificar solo con los archivos locales**.

## 7. Estructura de carpetas relevante

```text
src/
├── components/            AppShell, Modal, ModulePlaceholder, RowActionsMenu,
│                          PasswordInput y configuración de navegación
├── features/
│   ├── auth/              AuthProvider, LoginPage, RouteGuards, profile-api,
│   │                      roles, use-profile y contexto
│   ├── empresas/          página, tabla, modales, API, hooks y esquema Zod
│   ├── productos/         página agrupada, fila expandible, modales, selectores,
│   │                      API, hooks y esquema Zod
│   ├── tallas/            página, tabla, modales, API, hooks y esquema Zod
│   ├── tipos-prenda/      página, tabla, modales, API, hooks y esquema Zod
│   └── users/             página, tabla, modales, API, hooks y esquema Zod
├── lib/                   supabase, query-client, adaptador Zod–RHF y texto
├── styles/                base, shell, auth, overlays, content-gutters y módulos
├── types/database.ts      tipos manuales de las tablas y RPC
├── App.tsx                rutas explícitas y guardias
└── main.tsx               QueryClientProvider, BrowserRouter y AuthProvider

supabase/
├── config.toml            configuración local (no modifica el remoto)
├── migrations/            6 migraciones SQL
├── snippets/              2 scripts manuales para bases existentes
├── functions/admin-users/ Edge Function (index, http, operations, validation)
└── tests/
    ├── database/          9 archivos pgTAP (328 aserciones)
    └── edge/              integraciones locales (41 + 42 + 37 comprobaciones)
```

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

No existe ninguna tabla de pedidos, clientes, cuentas, pagos o comprobantes. Los catálogos Tallas, Empresas y Tipos de prenda son independientes entre sí; **Productos es el primer módulo que los relaciona**: `productos.tipo_prenda_id → tipo_prenda.id`, `productos.empresa_id → empresas.id` y `producto_variantes.talla_id → tallas.id`.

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

`medidas` en `public.tipo_prenda` se valida con la función inmutable `public.tipo_prenda_medidas_canonical(jsonb)` y se normaliza con el trigger `tipo_prenda_normalize_medidas`. Solo admite un array JSON de textos en MAYÚSCULAS, sin espacios externos, sin vacíos, sin duplicados y de 1–60 caracteres por elemento. El orden de ingreso se conserva. La migración `20261213000400_limit_tipo_prenda_medidas.sql` añade la restricción `tipo_prenda_medidas_max_check` (`jsonb_array_length(medidas) <= 10`) y refuerza la normalización para rechazar la undécima medida con `23514`, incluso en solicitudes directas a PostgREST o SQL. La migración se aplicó **solo en local** y verifica previamente que ningún registro existente supere el límite, sin truncar datos.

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

Todas las políticas se aplican al rol `authenticated`. `anon` no tiene privilegios de tabla, por lo que PostgREST responde `42501` antes de evaluar RLS.

### Privilegios SQL (según migraciones y validación local documentada)

| Tabla | `anon` | `authenticated` | `service_role` |
|---|---|---|---|
| `public.users` | Sin privilegios | `SELECT` | Privilegios por defecto de Supabase en local, incluido `DELETE` |
| `public.tallas` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.empresas` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.tipo_prenda` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Todos los privilegios de tabla |
| `public.productos` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Privilegios por defecto de Supabase en local |
| `public.producto_variantes` | Sin privilegios | `SELECT, INSERT, UPDATE, DELETE` | Privilegios por defecto de Supabase en local |

En PostgreSQL, los privilegios de tabla y RLS son controles distintos. `authenticated` necesita privilegios para que PostgREST llegue a la tabla; RLS decide qué filas puede leer o modificar. `service_role` tiene `BYPASSRLS` en Supabase, por lo que sus privilegios SQL son el control efectivo.

En Productos, `authenticated` conserva el privilegio SQL `DELETE` porque PostgREST necesita poder solicitar el borrado; **el control efectivo de la eliminación es la política RLS `*_delete_admin`**. La prueba HTTP confirma que Manager obtiene 0 filas al intentar borrar productos o variantes.

### Privilegios manuales de `service_role` en remoto (no reproducidos en migraciones)

Según el registro documental del proyecto, el 2026-12-12 se ejecutaron manualmente en el SQL Editor:

```sql
GRANT SELECT ON TABLE public.users TO service_role;
GRANT INSERT, UPDATE ON TABLE public.users TO service_role;
```

No se concedió `DELETE`. La Edge Function no lo necesita: la eliminación se hace con `auth.admin.deleteUser()` y la FK `ON DELETE CASCADE` elimina el perfil.

Estos permisos **no están versionados en una migración** y **no se verificaron desde este entorno**. Además, el entorno local conserva los privilegios por defecto de Supabase (incluido `DELETE`), por lo que local y remoto no son idénticos. El detalle y las recomendaciones están en [`mejoras.md`](./mejoras.md) (CFG-01 y DB-02).

### Detalle relevante de `tipo_prenda_medidas_canonical`

La migración concede EXECUTE a `authenticated`, pero **no revoca el privilegio por defecto de `PUBLIC`**. En consecuencia, `anon` podría invocar directamente esa función de validación (una función pura que solo evalúa el JSON recibido). No concede acceso a datos, pero rompe la coherencia con el resto de funciones, cuyos EXECUTE se revocan explícitamente. Se registra como hallazgo en `mejoras.md` (SEC-07).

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
- El despliegue remoto, su versión activa y su configuración efectiva **no se verificaron en esta revisión**. La memoria del proyecto indica que la función estuvo desplegada y que una corrección de autorización quedó pendiente de redespliegue; **no se asume que el remoto ejecute exactamente este código**.

## 11. Validaciones importantes

La validación se aplica en varias capas de forma intencional (defensa en profundidad):

| Capa | Implementación | Ejemplos |
|---|---|---|
| Formulario (Zod + RHF) | Esquemas por módulo en `src/features/*/*-schema.ts` | Correo válido, longitudes, rol admitido, medidas sin vacíos ni duplicados |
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
| Nombre/apellido de usuario | 80 | 80 |
| Correo de usuario | 254 | 254 |
| Contraseña de usuario | 8–72 | Validada por Supabase Auth; Zod aplica 8–72 |

El formulario de Tipos de prenda permite guardar sin medidas (`[]`). Si se agrega una medida, no puede estar vacía, no puede repetirse, se normaliza a MAYÚSCULAS y se admiten hasta 10 medidas: al llegar al máximo se deshabilita «Agregar medida» y se muestra un aviso, sin recortar nunca el array. Las medidas son solo nombres: **no se almacenan valores de medidas de clientes** en esta etapa.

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
- `public.users` no permite escrituras a `authenticated`; solo la Edge Function escribe con la clave de servidor.
- Los catálogos aplican una matriz RLS por rol, cubierta por pruebas pgTAP e integraciones HTTP locales.
- `current_app_role()` es `SECURITY DEFINER`, sin parámetros, con `search_path = ''` y EXECUTE restringido.
- La Edge Function valida el JWT, exige rol Admin y usa la clave secreta solo en el servidor.
- Las claves nuevas `sb_secret_*` se envían solo en `apikey`, no en `Authorization: Bearer`.
- No hay archivos de entorno versionados y `.env` está ignorado por Git. La auditoría anterior no encontró claves reales en el historial revisado; **no se repitió un escaneo completo del historial en esta revisión**.
- `npm audit` no reporta vulnerabilidades conocidas (269 dependencias).
- El último Admin está protegido por la Edge Function y por un trigger transaccional.
- React escapa el contenido por defecto; no se encontró `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` ni `window.open`.
- Los formularios y las RPC no concatenan SQL: PostgREST parametriza filtros y argumentos.

Debilidades y riesgos principales (detalle en [`mejoras.md`](./mejoras.md)):

- El estado remoto de migraciones, RLS, privilegios y Edge Function **no se verificó**.
- Los privilegios de `service_role` sobre `public.users` son manuales y no reproducibles con las migraciones.
- CORS comodín en `admin-users` y ausencia de `Cache-Control: no-store`.
- Sin CSP ni cabeceras de seguridad en el repositorio.
- Sin manejo global de sesión expirada ni recuperación de contraseña.
- Sin auditoría de acciones administrativas.
- Posible acceso residual con un JWT vigente tras deshabilitar o banear una cuenta, hasta su expiración.
- Sin pruebas de frontend, sin CI/CD y sin typecheck de las Edge Functions en `tsc -b`.
- Bundle único superior a 500 kB y sin code splitting.

## 14. Variables de entorno

Solo se documentan nombres y finalidad. **No se incluyen valores reales.**

### Frontend (archivo `.env.local`, ignorado por Git)

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

| Variable | Uso |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto de Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publicable; es la única clave que puede llegar al navegador |

Nunca debe usarse `service_role`, `sb_secret_*` ni ninguna clave privilegiada en variables `VITE_*`.

### Edge Function `admin-users`

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY` | Clave publicable para validar el JWT |
| `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta del servidor |

Las claves secretas solo existen en el entorno de la Edge Function. Si faltan, la función responde `misconfigured` sin exponer valores.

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
- Ampliar `.gitignore` para cubrir `.env.*` genéricos, no solo `.env` y `*.local`.

## 15. Instalación y ejecución local

### Requisitos

- Node.js 22.x (verificado en esta auditoría con v22.22.3); `package.json` no declara `engines`.
- npm 10.x (verificado con 10.9.8).
- Docker para el stack local de Supabase (no se re-verificó su versión en esta auditoría).
- Supabase CLI 3.6.0 (declarada como devDependency).
- Un proyecto de Supabase con Email habilitado y registro público deshabilitado para el entorno remoto.

### Pasos

1. Clonar el repositorio y entrar en la carpeta del proyecto.
2. Instalar dependencias con `npm ci` (el repositorio incluye `package-lock.json`).
3. Crear un `.env.local` con los nombres de la sección 14 y los valores del stack local. No versionar ese archivo.
4. Arrancar Supabase local: `npx supabase start`.
5. Aplicar las migraciones en local: `npx supabase db reset --local`. **Este comando borra y recrea la base de datos local**, no la remota.
6. Arrancar la SPA: `npm run dev`.
7. Ejecutar las pruebas: `npm run test:db`, `npm run test:functions:local` y `npm run test:catalogs:local`.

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

### Resultados de esta auditoría (2026-12-12)

| Comprobación | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | **Correcto**, sin errores |
| Typecheck | `npx tsc -b` | **Correcto** |
| Build | `npm run build` | **Correcto**; 2540 módulos; JS 779,49 kB (gzip 220,15 kB); CSS 31,10 kB; aviso de chunk >500 kB |
| pgTAP | `npm run test:db` | `Files=9, Tests=328`, **328/328 PASS** |
| Integración `admin-users` | `npm run test:functions:local` | **41/41 PASS** |
| Integración Tallas/Empresas/Tipos de prenda | `npm run test:catalogs:local` | **42/42 PASS** |
| Integración Productos | `npm run test:productos:local` | **37/37 PASS** |
| Dependencias | `npm audit --json` | **0 vulnerabilidades** (269 dependencias) |
| Prueba visual de la interfaz | — | **No realizada** |
| Prueba HTTP por rol para Tipos de prenda | — | No existe una matriz completa; la integración de catálogos cubre el límite de medidas y la matriz se complementa con pgTAP |

Los scripts de integración crean cuentas temporales y las eliminan al final. Conservan un Admin local (`rbac-local-admin@prismar.test`). No se ejecutaron contra el proyecto remoto.

## 17. Configuración necesaria de Supabase

### Entorno local

- `npx supabase start`.
- `npx supabase db reset --local` aplica las cuatro migraciones en orden.
- Las pruebas pgTAP y las integraciones HTTP se ejecutan contra `127.0.0.1:54321/54322`.

### Proyecto remoto

Requisitos que deben confirmarse **en el panel del proyecto remoto**, no en el repositorio:

1. Email habilitado en Auth.
2. Registro público deshabilitado (`disable_signup: true`).
3. Migraciones aplicadas o scripts manuales ejecutados con autorización.
4. `public.users`, `public.tallas`, `public.empresas` y `public.tipo_prenda` con sus políticas, triggers y RPC.
5. Privilegios de `service_role` sobre `public.users` documentados y verificados.
6. Edge Function `admin-users` desplegada con la versión revisada y `verify_jwt` activo.
7. Bootstrap manual del primer Admin.

**No se ejecutó ningún comando contra el proyecto remoto en esta auditoría.** No se usó `supabase link`, `supabase db push`, `supabase migration up --linked`, `supabase functions deploy` ni SQL remoto.

## 18. Aplicación manual de SQL

El repositorio contiene dos scripts que **no son migraciones** y que se ejecutan manualmente en el SQL Editor para bases ya existentes:

| Script | Contenido | Estado |
|---|---|---|
| `supabase/snippets/20261213_add_catalog_order.sql` | Añade `"order"` a `tallas` y `empresas`, inicializa posiciones, crea restricciones, triggers y RPC, y normaliza las políticas RLS | Validado en local; **no aplicado en remoto** |
| `supabase/snippets/20261213_add_tipos_prenda.sql` | Crea o completa `public.tipo_prenda`, sus medidas, `"order"`, RPC, RLS y permisos | Validado en local; **no aplicado en remoto** |

Características de los snippets:

- No eliminan tablas, columnas ni datos.
- Son idempotentes: pueden ejecutarse de nuevo sin recrear objetos existentes.
- Inicializan `"order"` solo en filas con valor `NULL`, usando `created_at ASC, id ASC`.
- El snippet de catálogos **elimina todas las políticas actuales** de `tallas` y `empresas` antes de crear las cuatro del proyecto. Debe revisarse si otra aplicación depende de políticas personalizadas.

Procedimiento recomendado (manual y autorizado):

1. Revisar el script completo y el estado real de las tablas.
2. Hacer una copia de seguridad o confirmar el punto de restauración.
3. Ejecutarlo dentro de su bloque `begin; … commit;` en el SQL Editor.
4. Verificar `pg_policies`, restricciones, triggers y funciones con consultas de solo lectura.
5. Probar los tres roles antes de considerarlo aplicado.

**No se afirma que la base de datos remota esté actualizada.** La existencia de un archivo SQL en el repositorio no demuestra su ejecución remota.

## 19. Despliegue e infraestructura

- El repositorio **no incluye configuración de hosting** (`vercel.json`, `netlify.toml`, `_redirects`, `Dockerfile` ni workflows).
- La SPA usa `BrowserRouter`, por lo que el hosting debe reescribir las rutas a `/index.html`. Sin esa regla, los enlaces profundos y las recargas pueden devolver 404.
- No hay cabeceras de seguridad ni CSP definidas en el repositorio.
- No hay CI/CD. Las verificaciones se ejecutan manualmente.
- No hay una separación formal de entornos (desarrollo, pruebas, producción) documentada en el repositorio.
- **No se ejecutó ningún despliegue** en esta auditoría. El procedimiento de despliegue de la SPA y de la Edge Function no está documentado en el repositorio; solo se conoce el uso de Supabase CLI como herramienta disponible.

Recomendaciones de despliegue (no ejecutadas):

1. Verificar en modo lectura el estado remoto de migraciones, RLS, privilegios y Edge Functions.
2. Aplicar las migraciones o snippets pendientes con autorización explícita.
3. Desplegar `admin-users` con la versión revisada y `verify_jwt` activo.
4. Definir hosting, rewrite SPA y cabeceras de seguridad.
5. Añadir un workflow de CI que ejecute lint, typecheck, build, pruebas y `npm audit`.
6. Documentar la separación de entornos y el bootstrap del primer Admin.

## 20. Limitaciones actuales

### Verificación y despliegue

- El estado remoto de Supabase **no se verificó**: migraciones aplicadas, políticas RLS efectivas, privilegios SQL, configuración de Auth, Storage y versión desplegada de `admin-users`.
- Las migraciones y la Edge Function están validadas en local, pero no se aplicaron ni desplegaron en remoto desde este entorno.
- El cambio manual de permisos de `service_role` no está registrado en una migración reproducible.
- No se realizó una prueba visual con navegador y cuentas de los tres roles.
- No se realizó una prueba visual del módulo Productos (escritorio, tablet y móvil).
- No existe prueba HTTP por rol para Tipos de prenda; su matriz se valida con pgTAP.

### Autenticación y cuentas

- Sin recuperación de contraseña ni cambio de contraseña por el propio usuario.
- Sin MFA ni política de contraseñas verificada en la aplicación.
- Sin auditoría de altas, bajas, cambios de rol o restablecimientos de contraseña.
- Posible acceso con un JWT vigente tras deshabilitar o banear una cuenta hasta que el token expire.
- El correo de `public.users` puede desincronizarse si se cambia fuera de la Edge Function.

### Seguridad y operación

- CORS comodín en `admin-users`.
- Sin CSP ni cabeceras de seguridad en el repositorio.
- Los privilegios por defecto de `PUBLIC` no se revocan para `tipo_prenda_medidas_canonical`.
- Las funciones trigger `enforce_last_admin` y `set_users_updated_at` conservan EXECUTE por defecto para roles de API; se recomienda revisarlo.
- Sin CI/CD, sin pruebas de frontend y sin typecheck de las Edge Functions dentro de `tsc -b`.
- Sin rate limiting propio ni WAF verificados.
- Sin política de backups, retención o respuesta a incidentes documentada en el repositorio.

### Funcionalidad

- Pedidos, clientes, cuentas bancarias, pagos, comprobantes, dashboard y reportes no existen.
- Los módulos de Pedidos y Cuentas siguen siendo placeholders; **Productos ya está implementado**.
- Productos relaciona los catálogos (tipo de prenda, empresa y tallas). No existen todavía pedidos, medidas por cliente ni copias históricas de precios.
- No hay inventario ni movimientos de stock: el stock es un valor informativo por talla.
- La eliminación definitiva de un producto está reservada a Admin y no tiene papelera ni deshacer.
- No hay notificaciones por correo ni integración de Storage.

### Calidad y rendimiento

- `"order"` puede quedar desordenado o con huecos si un Admin/Manager autorizado actualiza la columna directamente por API; no hay trigger de protección en UPDATE (DB-10).
- No existe `.env.example` y, si faltan variables, `supabase.ts` lanza un error genérico que deja la aplicación en blanco.
- Bundle único de 744,39 kB; sin división por rutas.
- Catálogos y usuarios se cargan completos, sin paginación; la búsqueda es local.
- Los catálogos no tienen `updated_at`, autor de creación ni borrado lógico; `public.users` sí mantiene `updated_at`.
- El adaptador Zod–React Hook Form es propio y solo interpreta el primer segmento de la ruta de error; los arrays anidados se manejan de forma específica en Tipos de prenda.
- `tsconfig` no habilita `strict`.
- No hay Error Boundary global.
- `date-fns` y `libphonenumber-js` están declaradas sin uso.
- Recursos estáticos sin uso en `src/assets/` y `public/`.
- `index.html` declara `lang="en"` y no incluye metadatos descriptivos.
- `memory-bank/` y `.clinerules/` no se versionan.

### Pérdida de foco en Tipos de prenda (reporte)

El código actual de `TipoPrendaFormModal.tsx` implementa medidas para evitar el remontaje de filas: usa `useFieldArray`, `key={field.id}`, no reemplaza el array mientras se escribe y normaliza cada campo con `setValueAs`/evento. **Por inspección, el patrón que provocaba la pérdida de foco está corregido**, pero no se realizó una prueba visual en navegador, por lo que el comportamiento real queda **por verificar**.

## 21. Documentación adicional

| Documento o carpeta | Contenido |
|---|---|
| [`mejoras.md`](./mejoras.md) | Hallazgos, severidad, estado, evidencia, riesgos, recomendaciones y pruebas pendientes |
| `supabase/migrations/*` | Migraciones de RBAC, Tallas, Empresas, Tipos de prenda y Productos |
| `supabase/snippets/*` | Scripts manuales e idempotentes para bases existentes (pendientes en remoto) |
| `supabase/functions/admin-users/*` | Edge Function de administración de cuentas |
| `supabase/tests/database/*` | Pruebas pgTAP de esquema, RLS, orden, protecciones y Productos |
| `supabase/tests/edge/*` | Integraciones locales de `admin-users`, catálogos y Productos |
| `supabase/config.toml` | Configuración local de Supabase |
| `src/features/auth/*` | Sesión, perfil, roles y guardias |
| `src/features/users/*` | Módulo Gestionar usuarios |
| `src/features/tallas/*` | Módulo Tallas |
| `src/features/empresas/*` | Módulo Empresas |
| `src/features/tipos-prenda/*` | Módulo Tipos de prenda |
| `src/features/productos/*` | Módulo Productos, selectores y variantes |
| `src/styles/productos.css` | Estilos del módulo Productos |
| `src/components/PasswordInput.tsx` | Campo de contraseña con visibilidad alternable |
| `memory-bank/` | Memoria técnica local, no versionada |
| `.clinerules/` | Reglas de trabajo del agente, no versionadas |

## 22. Desarrollador

Desarrollado para **PRISMAR CONFECCIONES**. Mantenimiento: equipo de desarrollo de Prismar Suite.

Última revisión documental: **2026-12-12**. Rama `development`, base `5b2090c`; módulo Productos implementado en el árbol de trabajo sin commit y validado solo en local.
