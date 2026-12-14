# PRISMAR SUITE · Sistema de diseño visual

Documento de referencia de la identidad visual **real** de Prismar Suite. Todos los valores provienen del código versionado (`src/styles/`, `src/components/` y `src/features/`). Este documento no define un sistema nuevo: documenta el existente y señala los componentes que deben reutilizarse en trabajos futuros.

## 1. Principios visuales

- Superficie blanca sobre fondo gris claro (`--paper`), bordes finos y una única tinta oscura para texto.
- Tipografía **Albert Sans** (Google Fonts, pesos 400, 500 y 600) cargada en `src/styles/base.css`.
- Tamaños compactos: cuerpo 13 px, títulos de modal 15 px, encabezados de página 21 px, metadatos 11–12 px.
- Densidad de tabla alta pero legible; encabezados de tabla en MAYÚSCULAS con `letter-spacing: 0.06em`.
- Un único acento azul (`--accent: #2563eb`) para foco y selección; el rojo (`--danger: #b42318`) se reserva para acciones destructivas y validaciones.
- Radio principal `--r-md: 8px` (tarjetas y botones), `--r-lg: 10px` (contenedores y modales), `--r-sm: 6px` (filas de menú y elementos internos).
- Sombra flotante única: `--shadow-menu: 0 8px 24px rgba(24, 24, 27, 0.1), 0 2px 6px rgba(24, 24, 27, 0.06)`.
- Transiciones cortas (0.12–0.18 s) y respeto a `prefers-reduced-motion`.
- Sin gradientes, sombras decorativas ni colores de marca ajenos. No se usan iconos de otros sistemas: solo **Lucide React** (`lucide-react`).

## 2. Archivos de referencia

| Archivo | Contenido |
|---|---|
| `src/styles/base.css` | Tokens `:root`, reset, botones, campos, tarjetas, banners, tablas, skeletons, formularios, toolbar |
| `src/styles/content-gutters.css` | Margen lateral fluido `--content-gutter` |
| `src/styles/app-shell.css` | Shell, barra lateral, navegación, topbar móvil, encabezado de página |
| `src/styles/overlays.css` | Overlay, modal, menú contextual `.menu`, confirmaciones |
| `src/styles/tallas.css` | Tabla de catálogo y botón de tres puntos `.row-actions` |
| `src/styles/empresas.css` / `tipos-prenda.css` | Variantes de tabla de catálogos |
| `src/styles/productos.css` | Agrupaciones, detalle expandible, selectores `.selector*`, `.selector-field*` |
| `src/styles/pedidos.css` | Listado, paginación, skeleton, formulario, editor de líneas, resumen |
| `src/styles/pedidos-pagos.css` | Panel flotante de pagos y resumen de abonos (módulo nuevo) |
| `src/styles/cuentas-bancarias.css` | Tabla y casilla de estado de Cuentas Bancarias (módulo nuevo) |
| `src/styles/pedido-impresion.css` | Modal y vista previa del ticket térmico |
| `src/styles/auth.css`, `users.css`, `site-footer.css` | Login, usuarios y pie institucional |
| `src/components/Modal.tsx` | Modal compartido con foco atrapado y bloqueo de scroll |
| `src/components/RowActionsMenu.tsx` | Menú contextual de acciones por fila (referencia oficial) |
| `src/components/AppShell.tsx` | Estructura y navegación |
| `src/components/navigation.ts` | Elementos, iconos, rutas y roles del menú |

## 3. Tokens (`src/styles/base.css`)

### Superficies y líneas

| Token | Valor | Uso |
|---|---|---|
| `--paper` | `#f6f6f7` | Fondo del documento |
| `--surface` | `#ffffff` | Tarjetas, modales, menús, tablas |
| `--surface-2` | `#f4f4f5` | Hover de menús, botones fantasma, encabezados agrupados, pills neutras |
| `--line` | `#e5e5e8` | Bordes y divisores |
| `--line-strong` | `#d4d4d8` | Bordes de campos y botón secundario |

### Tinta

| Token | Valor | Uso |
|---|---|---|
| `--ink` | `#18181b` | Texto principal y botón primario |
| `--ink-2` | `#3f3f46` | Texto secundario, filas de menú |
| `--ink-3` | `#52525b` | Navegación inactiva |
| `--ink-4` | `#71717a` | Metadatos, iconos, encabezados de tabla |

### Acento y señales

| Token | Valor | Uso |
|---|---|---|
| `--accent` | `#2563eb` | Foco (`:focus-visible`), enlace/acento, `accent-color` de casillas |
| `--accent-strong` | `#1d4ed8` | Estados activos del acento |
| `--focus-ring` | `0 0 0 3px rgba(37, 99, 235, 0.18)` | Sombra de foco en campos |
| `--danger` / `--danger-strong` | `#b42318` / `#912018` | Errores, acción destructiva |
| `--danger-surface` / `--danger-line` | `#fef3f2` / `#fecdca` | Banners de error y hover destructivo |
| `--warning-surface` / `--warning-line` / `--warning-ink` | `#fffaeb` / `#fedf89` / `#93370d` | Banners de advertencia |
| `--success-surface` / `--success-line` / `--success-ink` | `#ecfdf3` / `#abefc6` / `#05603a` | Banners de éxito y textos positivos |

### Tipografía

| Token | Valor |
|---|---|
| `--font` | `'Albert Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` |
| `--font-mono` | `ui-monospace, SFMono-Regular, 'SF Mono', Consolas, 'Liberation Mono', Menlo, monospace` |
| `--fs-h1` | `21px` |
| `--fs-h2` | `15px` |
| `--fs-body` | `13px` |
| `--fs-sm` | `12px` |
| `--fs-xs` | `11px` |

Pesos utilizados: 400 (texto), 500 (controles, celdas principales), 600 (títulos, etiquetas de tabla, encabezados de grupo, botón primario).

### Formas y espaciado

| Token | Valor |
|---|---|
| `--r-sm` / `--r-md` / `--r-lg` / `--r-pill` | `6px` / `8px` / `10px` / `4px` |
| `--sp-1` … `--sp-8` | `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px` |
| `--content-gutter` | `clamp(16px, 3vw + 10px, 70px)` (en `content-gutters.css`) |

### Breakpoints reales

| Ancho | Cambios principales |
|---|---|
| `max-width: 1023px` | El App Shell pasa a una columna; barra lateral fija deslizable de 264 px y topbar de 52 px |
| `max-width: 900px` | Ajuste de columnas del listado de Pedidos |
| `max-width: 767px` | Filas de tabla compactas, ocultamiento de encabezados de tabla, botones de 40 px de alto, búsqueda a ancho completo, toolbar apilada |
| `max-width: 560px` | `form__grid` pasa a una columna |
| `max-width: 480px` | Botones del pie del modal se reparten el ancho (`flex: 1`); el botón Pagos conserva su ancho natural |
| `max-width: 420px` | Ajuste de padding de las líneas de pedido |

## 4. App Shell y navegación (`src/components/AppShell.tsx`, `app-shell.css`)

- Rejilla de dos columnas (`248px minmax(0, 1fr)`), `min-height: 100vh`.
- Barra lateral blanca con borde derecho `--line`, `padding: 16px 12px 12px`, `position: sticky; top: 0; height: 100vh`.
- Marca: `DressIcon` (17 px) + «Prismar Suite» en 15 px/600; `padding: 20px 10px 40px`.
- Navegación: elementos `NavLink` de 36 px de alto, radio 8 px, icono Lucide de 16 px con `strokeWidth={1.75}`, texto 13 px/500, separación vertical de 2 px. Hover y estado activo usan `--surface-2` y tinta `--ink`; el activo suma peso 600 y su icono pasa a `--ink`.
- Bloque de usuario al pie de la barra: avatar circular de 30 px, nombre/rol en dos líneas y botón fantasma de cierre de sesión (`LogOut`).
- En móvil (`<=1023px`): topbar sticky de 52 px con botón hamburguesa, marca con `DressIcon` (15 px) y barra lateral deslizable con scrim `rgba(24,24,27,0.34)`.
- Orden actual del menú (`navigation.ts`):
  1. Tallas (`Ruler`, todos los roles)
  2. Empresas (`Building2`, todos)
  3. Tipos de prenda (`Shirt`, todos)
  4. Productos (`Package`, Admin/Manager)
  5. Pedidos (`ClipboardList`, Admin/Manager)
  6. Dashboard (`LayoutDashboard`, Admin/Manager)
  7. Cuentas Bancarias (`CreditCard`, Admin/Manager)
  8. Gestionar usuarios (`Users`, solo Admin)
- Dashboard y Cuentas Bancarias son elementos independientes; no existe un grupo padre «Cuentas».

## 5. Estructura de página

- `.page-head`: título `h1.page-head__title` (21 px/600, `letter-spacing: -0.015em`) y descripción `p.page-head__text` (13 px, `--ink-4`, `max-width: 62ch`); separador inferior `--line`; `padding-bottom: 18px`. La acción principal (`btn btn--primary` con icono `Plus`) se alinea a la derecha.
- `.page-head + .card { margin-top: 20px }`.
- Contenedor principal: `.card` (blanco, borde `--line`, radio 10 px, `overflow: hidden`).
- Márgenes laterales: `--content-gutter` aplicado en `.shell__container`; padding superior 26 px e inferior 40 px (20/32 px en móvil).
- `.toolbar`: búsqueda y filtros en una fila con `padding: 10px 14px` y borde inferior; en móvil se apila.

## 6. Tablas y listados

- Tablas de catálogo: `<div className="table-scroll"><table className="data-table tallas-table">` (o `empresas-table`, `tipos-prenda-table`, `cuentas-table`).
- Encabezados `th`: 11 px/600, MAYÚSCULAS, `letter-spacing: 0.06em`, `--ink-4`, `padding: 8px 14px` (10 px 16 px en tablas de catálogo).
- Celdas `td`: 13 px, `--ink-2`, `padding: 8px 14px` (11 px 16 px en catálogos), borde inferior `--line`.
- Hover de fila: `#fafafa`.
- Celdas numéricas: `.is-num` alineado a la derecha con `font-variant-numeric: tabular-nums`.
- Columna de acciones: `.is-actions`, ancho mínimo y alineación derecha.
- Nombre de catálogo: `.cell-primary` en 500/`--ink`; en tallas y cuentas se fuerza `text-transform: uppercase` y `overflow-wrap: anywhere`.
- Listado de Pedidos: filas en grilla CSS (`.pedidos-table__head` / `.pedido-row`), sin tabla semántica; en móvil se reordenan con `grid-template-areas`.
- Paginación: `.pedidos-paginacion` con meta a la izquierda y botones `btn btn--secondary btn--sm` a la derecha.
- La tabla de Cuentas Bancarias muestra exclusivamente las columnas **Nombre**, **Banco**, **Tipo de cuenta** y la columna de acciones para Admin/Manager. EFECTIVO deja Banco y Tipo de cuenta vacíos.

## 7. Botones (`base.css`)

| Clase | Apariencia | Uso |
|---|---|---|
| `.btn` | `inline-flex`, alto 36 px (40 px en móvil), padding `0 14px`, radio 8 px, 13 px/500, `gap: 8px` | Base |
| `.btn--primary` | Fondo `--ink`, texto blanco, hover `#27272a` | Acción principal |
| `.btn--secondary` | Fondo blanco, borde `--line-strong`, hover `--surface-2` | Acción secundaria |
| `.btn--ghost` | Sin borde ni fondo, texto `--ink-3`, hover `--surface-2` | Acciones ligeras e iconos |
| `.btn--danger` | Fondo `--danger`, texto blanco | Confirmación destructiva |
| `.btn--danger-quiet` | Texto `--danger`, hover `--danger-surface` | Acción destructiva secundaria |
| `.btn--icon` | Ancho igual al alto, sin padding horizontal | Botones de solo icono |
| `.btn--sm` | Alto 30 px (34 px en móvil), padding `0 10px`, 12 px | Botones compactos |
| `.btn__count` | Pill de 18 px mínimo, fondo `--surface-2`, 11 px/600 | Contador dentro de un botón |

- Iconos Lucide dentro de botones: 14–16 px, `strokeWidth={1.75}` o `2`.
- Estado deshabilitado: `opacity: 0.55` y `cursor: not-allowed`.
- El botón **Pagos** del pie de los modales de pedido usa `btn btn--secondary` con icono `CreditCard`, texto «Pagos» y opcionalmente `btn__count`; se ubica a la izquierda con `margin-right: auto` (`.pedido-pagos-trigger`).

## 8. Campos y formularios

- `.field`: columna con `gap: 6px` y `min-width: 0`.
- `.field__label`: 12 px/500, `--ink-2`; `.field__required` en `--danger`; `.field__hint` y `.field__error` en 11.5 px.
- `.input` y `.select`: alto 38 px, borde `--line-strong`, radio 8 px, padding horizontal 10 px, foco con borde `--accent` y `--focus-ring`.
- `.form`: columna con `gap: 16px`; `.form__grid`: dos columnas con `gap: 14px 16px`; `.form__col-2` ocupa ambas columnas.
- Casillas: `.pedido-entregado__control input` y `.cuenta-activa input` usan 16×16 px y `accent-color: var(--accent)`.
- Campos numéricos de dinero: `input type="text" inputMode="numeric"`, filtrado de dígitos en `onChange` conservando el caret; se muestra formato CLP con `formatCLP` (`src/lib/currency.ts`, `Intl.NumberFormat('es-CL')`).
- Fechas: `input type="date"` con valor calendario `YYYY-MM-DD`; la fecha por defecto de Santiago se obtiene con `getSantiagoToday()` (`src/features/pedidos/pedido-utils.ts`).
- Selectores de catálogo:
  - En formularios de Pedidos, Empresa y Talla: `.selector-field` con disparador `.selector-field__trigger` (38 px, borde, chevron `ChevronDown` de 15 px) y modal selector `.selector` (`.selector__search`, `.selector__item` de 38 px mínimos, estado seleccionado `#eef4fb`, check `--accent`), implementado en `src/features/productos/ProductoSelectModal.tsx`.
  - En Cuentas Bancarias y en el modal de pago: `select.select` nativo con opción vacía inicial «Selecciona …»; las opciones de bancos y tipos de cuenta provienen de `cuentas-bancarias-options.ts`.
- Los errores se muestran bajo el campo con `.field__error` y `aria-invalid`/`aria-describedby`.

## 9. Modales (`src/components/Modal.tsx`, `overlays.css`)

- Se renderizan en portal sobre `document.body`; overlay fijo `rgba(24, 24, 27, 0.36)`, `z-index: 70`, con scroll vertical propio.
- `.modal`: blanco, borde `--line`, radio 10 px, sombra `--shadow-menu`, ancho máximo 408 px (`modal--wide`: 680 px para el formulario de Pedidos y Productos), `max-height: calc(100dvh - 2 * 16px)`, columna flex y `margin-block: auto`.
- Cabecera `.modal__head` con padding `16px 18px 0`; título 15 px/600 y subtítulo 12 px `--ink-4`.
- Cuerpo `.modal__body` con `padding: 14px 18px 0`, `overflow-y: auto` y `min-height: 0` (solo el cuerpo desplaza).
- Pie `.modal__footer` con `padding: 18px`, `gap: 8px`, alineación derecha. En `<=480px` los botones crecen con `flex: 1`.
- Comportamiento: bloqueo de `body` scroll, foco inicial en `[data-autofocus]` o primer control (o en el diálogo con `initialFocus="dialog"`), trampa de Tab, cierre con Escape y clic en el overlay, restauración del foco al cerrar y bloqueo de cierre cuando `isBusy`.
- Confirmaciones: `.confirm`, `.confirm__text` (13 px, `line-height: 1.6`), `.confirm__subject` (fondo `--surface-2`, borde `--line`, radio 6 px, padding `8px 10px`) y `.confirm__action`. Los avisos usan `.banner banner--warning|error|success`.

## 10. Menú contextual de acciones (`src/components/RowActionsMenu.tsx`) — REFERENCIA OFICIAL

Este componente es la referencia visual obligatoria para todos los menús contextuales y para el panel de pagos.

### Componente y API

- Archivo: `src/components/RowActionsMenu.tsx`.
- Recibe `label`, `items: RowMenuItem[]` y `disabled`. Cada ítem tiene `label`, `icon` (componente Lucide), `tone?: 'danger'`, `disabled?` y `onSelect`.
- Uso actual: Tallas, Empresas, Tipos de prenda, Productos, Pedidos, Cuentas Bancarias y cada fila de pagos del panel flotante.

### Botón de tres puntos

- Clase `.row-actions` definida en `src/styles/tallas.css`.
- Botón de 28×28 px, sin borde ni fondo, radio 6 px, icono `MoreHorizontal` de Lucide de 16 px con `strokeWidth={1.75}` y color `--ink-4`.
- Hover y estado abierto (`aria-expanded="true"`): fondo `--surface-2` y color `--ink`.
- Atributos accesibles: `aria-haspopup="menu"`, `aria-expanded`, `aria-label`.

### Superficie y comportamiento del menú

- Clase `.menu` definida en `src/styles/overlays.css`; se abre en un portal sobre `document.body` con `position: fixed` y `z-index: 80`.
- Superficie blanca (`--surface`), borde `1px solid var(--line)`, radio 8 px, ancho mínimo 188 px, `padding: 4px`, sombra `--shadow-menu`.
- Animación de entrada `menu-in` (0.1 s, opacidad y `translateY(-4px)`).
- Posicionamiento: bajo el botón con 6 px de separación; si no cabe debajo, se abre hacia arriba. Se recoloca al cambiar tamaño o hacer scroll del viewport.
- Cierre: clic exterior, Escape (restaura el foco al botón) o selección de una acción. El foco entra en el primer `menuitem` habilitado; flechas Arriba/Abajo, Home y End mueven el foco.

### Filas e iconografía

- `.menu__item`: `display: flex`, `align-items: center`, `gap: 8px`, alto 32 px, padding `0 8px`, radio 6 px, texto 13 px `--ink-2`, sin borde, alineación izquierda y `white-space: nowrap`.
- Iconos Lucide de 14 px con `strokeWidth={1.75}`, color `--ink-4`.
- Hover y foco: fondo `--surface-2`, texto `--ink` y icono `--ink-3`.
- Deshabilitado: opacidad 0.45, sin hover y `cursor: not-allowed`.

### Acción destructiva

- `.menu__item--danger`: texto e icono en `--danger`.
- Hover y foco: fondo `--danger-surface`, texto e icono en `--danger-strong`.
- La opción «Eliminar pago» usa exactamente `tone: 'danger'` con icono `Trash2`, igual que «Eliminar producto» o «Eliminar pedido».

### Regla de reutilización

- Cualquier menú de acciones nuevo debe usar `RowActionsMenu` y las clases `.menu`, `.menu__item`, `.menu__item--danger` y `.row-actions`. No se debe crear una variante visual paralela.
- El panel flotante de pagos reutiliza la clase `.menu` para su superficie y `RowActionsMenu` para el botón de tres puntos y el menú Editar pago / Eliminar pago (solo añade la clase de estructura `.pagos-panel`).

## 11. Panel flotante de pagos (`src/features/pedidos/PagosPanel.tsx`, `pedidos-pagos.css`)

- Superficie: `className="menu pagos-panel"`; conserva fondo, borde, radio, sombra, tipografía y animación del menú contextual.
- Se renderiza en un portal y se posiciona con `position: fixed` usando `bottom` y `left`: se abre **hacia arriba** desde el botón Pagos con 6 px de separación y margen de 8 px al viewport.
- Ancho `min(340px, calc(100vw - 16px))`; alto máximo `min(320px, calc(100dvh - 96px))`; la lista interna desplaza con `overflow-y: auto`.
- Título interno «Pagos registrados» en 11 px/600, MAYÚSCULAS, `--ink-4` (mismo tratamiento que los encabezados de tabla).
- Filas `.pago-fila`: cuerpo con nombre de cuenta truncado (una línea, `min-width: 0`, `text-overflow: ellipsis`, `white-space: nowrap`), fecha secundaria 11 px `--ink-4`, monto 12 px/600 alineado a la derecha con `tabular-nums` y el botón de tres puntos `RowActionsMenu` al final.
- Estado vacío: texto pequeño `--ink-4` sin filas artificiales.
- Pie: separador `--line` y botón `+ Nuevo pago` (`btn btn--secondary btn--sm`, ancho completo); se deshabilita con una nota breve cuando el pedido ya está pagado por completo.
- Cierre: clic fuera (ignorando el propio panel, el botón Pagos y cualquier `[role="menu"]`), segundo clic en Pagos, Escape (sin interferir con el menú de una fila) y al cerrar el modal principal o abrir un modal secundario.

## 12. Skeletons y estados

- `.skeleton`: degradado animado (`#f1f1f3` / `#eaeaee`) con `skeleton-pulse` de 1.4 s.
- Filas de skeleton de tabla: `.table-skeleton__row` en grilla con `--skeleton-cols`, padding `13px 16px` y borde inferior.
- Skeletons de módulos: Tallas/Empresas de 4 filas; Cuentas de 3 filas con cuatro celdas; Pedidos agrupados con título y filas de 34 px; `pedido-form-skeleton` dentro del modal.
- Estado vacío: `.empty-state` centrado, título 14 px/600 y texto `--ink-4`; acciones con `.empty-state__actions`.
- Error: `.banner banner--error` dentro de `.card` con botón «Reintentar» `btn btn--sm btn--secondary`.
- `app-loading`: spinner de 15 px para la verificación de sesión.

## 13. Pie institucional y login

- `src/components/SiteFooter.tsx` con estilos en `site-footer.css` (12 px, pesos 500/600, `--ink-2`/`--ink-3`, borde superior `--line` en el shell).
- Login en `auth.css`: tarjeta blanca centrada con `DressIcon` de 40 px en la esquina superior derecha y soporte `.login--with-footer`.

## 14. Responsive de los módulos nuevos

- Cuentas Bancarias: la tabla conserva sus tres columnas de datos; en `<=767px` el padding de celdas baja a 9–10 px y el skeleton oculta la tercera celda. El formulario usa `.form__grid` (dos columnas en escritorio, una en `<=560px`).
- Pagos: en móvil el panel se limita a `calc(100vw - 16px)`, la lista desplaza internamente y el pie del modal coloca Pagos a la izquierda con ancho natural mientras Cancelar y Guardar se reparten el resto.
- El resumen de abonos y saldo (`pedido-pagos-resumen`) mantiene alineación derecha en escritorio y pasa a filas `space-between` de ancho completo en `<=767px`, debajo del total oficial.

## 15. Reglas de interacción

- Todo control interactivo usa `:focus-visible` con `outline: 2px solid var(--accent)` y `outline-offset: 2px` (los menús y botones icono usan offset negativo cuando corresponde).
- Los clics en overlays de modal solo cierran si el objetivo es el propio overlay y el modal no está ocupado.
- Los menús contextuales se abren en portal para no quedar recortados por contenedores con `overflow`.
- Los paneles flotantes no deben cerrarse antes de que se ejecute la acción del menú que contienen.
- Los estados de carga no bloquean la lectura del resto de la página y los botones de acción se deshabilitan durante operaciones pendientes (`isBusy`).
- El formato de moneda es siempre CLP entero (`$10.000`), y las fechas visibles usan el formato español de Chile (`d MMM yyyy`).
