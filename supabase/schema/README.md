# Esquema final consolidado de Prismar Suite

Esta carpeta describe el **estado final del esquema `public`** reconstruido a partir de
las migraciones aplicadas y de sus correcciones incrementales. Es una referencia de
consulta y de reconstrucción, **no forma parte del historial de Supabase CLI** y no se
ejecuta automáticamente con `supabase db push`, `supabase migration list` ni
`supabase db reset`.

- **Historial de migraciones:** `supabase/migrations/` se conserva intacto y sigue siendo
  la fuente que aplica Supabase CLI. No se deben borrar ni editar migraciones ya
  aplicadas porque romperían la comparación con `supabase_migrations.schema_migrations`.
- **Referencia consolidada:** esta carpeta contiene un archivo por tabla con su definición
  final (tabla, restricciones, índices, triggers, funciones propias, RLS y privilegios) y
  archivos para las RPC que cruzan varias tablas.

## Orden de aplicación

Los archivos están numerados y deben ejecutarse en orden ascendente sobre una base
Supabase nueva (esquema `auth` disponible):

| Archivo | Contenido |
|---|---|
| `01_users.sql` | `public.users`, `current_app_role()`, protección del último Admin y RLS. |
| `02_tallas.sql` | Catálogo de tallas, normalización, orden y RLS. |
| `03_empresas.sql` | Catálogo de empresas, normalización, orden y RLS. |
| `04_tipo_prenda.sql` | Catálogo de tipos de prenda con plantilla `medidas` y límite de 10. |
| `05_productos.sql` | `public.productos`, validaciones, fechas y RLS. |
| `06_producto_variantes.sql` | `public.producto_variantes`, invariantes, RPC transaccionales y RLS. |
| `07_pedidos.sql` | `public.pedidos`, numeración, entrega, bloqueos, consultas y RLS. |
| `08_pedido_items.sql` | `public.pedido_items`, medidas, cantidad, normalización y RLS. |
| `09_cuentas_bancarias.sql` | `public.cuentas_bancarias`, EFECTIVO protegido, orden y RLS. |
| `10_pagos.sql` | `public.pagos`, integridad financiera, `pagos_payload`, `update_pedido_pagos` y RLS. |
| `11_notas.sql` | `public.notas`, RPC de notas y RLS. |
| `12_rpc_pedidos_pagos.sql` | `pedido_items_payload`, `pedido_item_catalogo`, `create_pedido_with_items` y `update_pedido_with_items`. |

Cada archivo está envuelto en `begin; ... commit;`. La carga completa se probó en orden
sobre una base PostgreSQL 17 temporal con un esquema `auth` mínimo (verificación local,
sin tocar la base remota).

## Relación con las migraciones

Cada archivo indica en su cabecera qué migraciones consolida. Las migraciones aplicadas
se mantienen como historial inmutable; esta carpeta no reemplaza ese historial ni debe
añadirse a `supabase/migrations/` como una migración nueva.

- Para **consultar** el esquema final: leer los archivos de esta carpeta.
- Para **reconstruir una base local** con Supabase CLI: usar `npx supabase db reset`
  (aplica `supabase/migrations/` en orden).
- Para **instalar en una base nueva** fuera del CLI: ejecutar los archivos en el orden
  indicado, con el esquema `auth` de Supabase y los roles `authenticated`, `anon` y
  `service_role` disponibles, y aplicar después los `GRANT` manuales de `service_role`
  sobre `public.users` documentados en `README.md` §9.
- El **primer Admin** no se crea con SQL: se aprovisiona con la Edge Function
  `admin-users` o el procedimiento administrativo documentado.

## Cuenta EFECTIVO

`09_cuentas_bancarias.sql` incluye la siembra idempotente de la fila especial
`EFECTIVO`. La recuperación manual de esa fila en una base existente sigue siendo una
tarea independiente: `supabase/snippets/20261214_recrear_cuenta_efectivo.sql`.
