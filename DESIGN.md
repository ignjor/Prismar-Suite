---
name: PRISMAR SUITE — Sistema de diseño
description: Sistema visual interno de Prismar Suite: superficie blanca y gris claro, tinta única y un solo acento azul para foco y selección.
colors:
  paper: "#f6f6f7"
  surface: "#ffffff"
  surface-2: "#f4f4f5"
  line: "#e5e5e8"
  line-strong: "#d4d4d8"
  line-hover: "#b9b9c0"
  ink: "#18181b"
  ink-2: "#3f3f46"
  ink-3: "#52525b"
  ink-4: "#71717a"
  placeholder: "#8a8a93"
  accent: "#2563eb"
  accent-strong: "#1d4ed8"
  danger: "#b42318"
  danger-strong: "#912018"
  danger-surface: "#fef3f2"
  danger-line: "#fecdca"
  warning-surface: "#fffaeb"
  warning-line: "#fedf89"
  warning-ink: "#93370d"
  success-surface: "#ecfdf3"
  success-line: "#abefc6"
  success-ink: "#05603a"
  pill-new-surface: "#eef4fb"
  pill-new-ink: "#1f4e79"
  pill-used-surface: "#fef3c7"
  pill-used-ink: "#92400e"
typography:
  body:
    fontFamily: "'Albert Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  h1:
    fontSize: "21px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  h2:
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  label:
    fontSize: "12px"
    fontWeight: 500
  button:
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1
  table-head:
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.06em"
  badge:
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.04em"
  empty-title:
    fontSize: "14px"
    fontWeight: 600
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  pill: "4px"
  count: "9px"
spacing:
  sp-1: "4px"
  sp-2: "8px"
  sp-3: "12px"
  sp-4: "16px"
  sp-5: "20px"
  sp-6: "24px"
  sp-8: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
    typography: "{typography.button}"
  button-primary-hover:
    backgroundColor: "#27272a"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
    typography: "{typography.button}"
  button-secondary-hover:
    backgroundColor: "{colors.surface-2}"
  button-ghost:
    textColor: "{colors.ink-3}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
    typography: "{typography.button}"
  button-ghost-hover:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
    typography: "{typography.button}"
  button-danger-hover:
    backgroundColor: "{colors.danger-strong}"
  button-sm:
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "30px"
    typography: "{typography.label}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "38px"
    typography: "{typography.body}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  menu:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "4px"
  menu-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "32px"
    typography: "{typography.body}"
  pill:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.pill}"
    padding: "0 7px"
    height: "20px"
    typography: "{typography.badge}"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    width: "408px"
---

# PRISMAR SUITE · Sistema de diseño visual

Documento de referencia de la identidad visual **real** de Prismar Suite. Todos los valores provienen del código versionado (`src/styles/`, `src/components/` y `src/features/`). Este documento no define un sistema nuevo: documenta el existente y señala los componentes que deben reutilizarse en trabajos futuros.

## Overview

**Creative North Star: "Papel y tinta"**

Prismar Suite es una herramienta interna de trabajo administrativo: su superficie es papel blanco sobre un fondo gris muy claro, con bordes finos de 1 px y una única tinta oscura para el texto. La densidad es alta y ordenada —tablas, formularios y modales compactos— y la jerarquía se construye con peso tipográfico, tamaño y líneas, no con color ni sombras.

La expresión visual es deliberadamente contenida: un solo acento azul señala foco y selección, y el rojo se reserva para acciones destructivas y validaciones. No hay gradientes, sombras decorativas ni iconos ajenos a **Lucide React**.

**Key Characteristics:**
- Superficie blanca (`--surface`) sobre fondo `--paper` gris claro y bordes finos (`--line`, `--line-strong`).
- Tipografía **Albert Sans** (400, 500, 600) con escala compacta: 21 / 15 / 13 / 12 / 11 px.
- Un único acento azul (`--accent`) para foco y selección; rojo (`--danger`) solo para destrucción y errores.
- Radios contenidos (6 / 8 / 10 px), una sola sombra flotante (`--shadow-menu`) y transiciones de 0.12–0.18 s.
- Iconografía exclusivamente Lucide React (`lucide-react`).

## Colors

Paleta neutra de papel, superficies y tinta, con un único acento azul y tres familias de señal (error, aviso, éxito). Los valores normativos están en el frontmatter de este documento y en los tokens `:root` de `src/styles/base.css` (tabla completa en §3).

### Primary
- **Acento azul** (`accent`): foco (`:focus-visible`), enlace/acento y `accent-color` de casillas.
- **Acento activo** (`accent-strong`): estados activos del acento.
- **Pill NUEVO** (`pill-new-surface`, `pill-new-ink`): fondo y texto de `.pill--new`.

### Neutral
- **Papel** (`paper`): fondo del documento.
- **Superficie** (`surface`): tarjetas, modales, menús y tablas.
- **Superficie 2** (`surface-2`): hover de menús y botones fantasma, encabezados agrupados, pills neutras.
- **Línea** (`line`) y **Línea fuerte** (`line-strong`): bordes y divisores; bordes de campos y botón secundario.
- **Línea hover** (`line-hover`): borde de campos y del botón secundario en hover.
- **Tinta** (`ink`), **Tinta 2** (`ink-2`), **Tinta 3** (`ink-3`), **Tinta 4** (`ink-4`): texto principal y botón primario, texto secundario, navegación inactiva, metadatos e iconos/encabezados de tabla.
- **Placeholder** (`placeholder`): texto de placeholder en `.input`.

### Danger
- `danger` / `danger-strong` (`danger-surface`, `danger-line`): errores, acción destructiva y banners de error.

### Warning
- `warning-surface`, `warning-line`, `warning-ink`: banners de advertencia, `.field__warning` y `pill-used-surface` / `pill-used-ink` de `.pill--used`.

### Success
- `success-surface`, `success-line`, `success-ink`: banners de éxito, notificaciones `.notice` y textos positivos.

**The Single Accent Rule.** El acento azul (`accent`) se limita a foco, selección y estados activos; el rojo (`danger`) se reserva a acciones destructivas y validaciones. Ninguno se usa como color decorativo.

## Typography

**Display Font:** Albert Sans (con `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`)
**Body Font:** la misma familia Albert Sans
**Label/Mono Font:** `--font-mono` (`ui-monospace, SFMono-Regular, 'SF Mono', Consolas, 'Liberation Mono', Menlo, monospace`) solo para valores técnicos

**Character:** Tipografía geométrica neutra, sin rasgos ornamentales, cargada desde Google Fonts con pesos 400, 500 y 600 (`src/styles/base.css`). El carácter lo da la contención: tamaños pequeños, pesos medios y mayúsculas espaciadas en etiquetas. Todas las jerarquías comparten la familia de `body`; no se usa una segunda familia salvo `--font-mono`.

### Hierarchy
- **Headline** (600, 21 px, line-height 1.25, letter-spacing -0.015em): título de página (`page-head__title`); la marca de la barra lateral usa 15 px / 600.
- **Title** (600, 15 px, line-height 1.3, letter-spacing -0.01em): título de modal (`modal__title`).
- **Body** (400, 13 px, line-height 1.5): texto general, celdas de tabla y controles.
- **Label** (500, 12 px): etiquetas de campo (`field__label`) y botones compactos (`btn--sm`).
- **Button** (500, 13 px, line-height 1): texto de botones.
- **Table head** (600, 11 px, letter-spacing 0.06em, MAYÚSCULAS): encabezados `th` y títulos internos de panel.
- **Badge** (600, 11 px, letter-spacing 0.04em, MAYÚSCULAS): pills y contadores (`btn__count`).
- **Empty state title** (600, 14 px): título de `.empty-state__title`.

**The Compact Scale Rule.** La escala tipográfica es fija (21 / 15 / 13 / 12 / 11 px): no se introducen tamaños nuevos sin actualizar los tokens `--fs-*` de `src/styles/base.css`.

## Layout

- Rejilla del App Shell: `grid-template-columns: 248px minmax(0, 1fr)` con `min-height: 100vh`; barra lateral blanca sticky (`100vh`, `padding: 16px 12px 12px`).
- Contenedor de página: `.shell__container` con padding superior 26 px e inferior 40 px (20 / 32 px en `<=1023px`) y márgenes laterales `--content-gutter: clamp(16px, 3vw + 10px, 70px)`.
- Ritmo de espaciado: escala `--sp-1` … `--sp-8` (4 / 8 / 12 / 16 / 20 / 24 / 32 px); formularios con `gap: 16px` y `.form__grid` a dos columnas con `gap: 14px 16px`.
- Estructura de página: `.page-head` (separador inferior `--line`, `padding-bottom: 18px`), `.page-head + .card { margin-top: 20px }`, `.card` blanca con radio 10 px y `.toolbar` con borde inferior.
- Breakpoints reales: `1023px` (shell a una columna, topbar 52 px, sidebar deslizable 264 px), `900px` (columnas del listado de Pedidos), `767px` (filas compactas, búsqueda a ancho completo, botones de 40 px), `560px` (`form__grid` a una columna), `480px` (botones del pie del modal `flex: 1`), `420px` (padding de líneas de pedido).
- La tabla usa `.table-scroll` con `overflow-x: auto`; el detalle completo de cada módulo está en §5, §6 y §14.

## Elevation & Depth

El sistema es plano en reposo. La separación entre plano y contenido se logra con el fondo `--paper`, la superficie blanca `--surface` y bordes de 1 px (`--line`, `--line-strong`); las tarjetas, tablas, botones y campos no llevan sombra. La sombra aparece solo como propiedad de elementos flotantes (menús, modal, panel de pagos, aviso) y como anillo de foco.

### Shadow Vocabulary
- **Superficie flotante** (`--shadow-menu: 0 8px 24px rgba(24, 24, 27, 0.1), 0 2px 6px rgba(24, 24, 27, 0.06)`): `.menu`, `.pagos-panel`, `.modal`, `.notice` y la barra lateral móvil abierta.
- **Anillo de foco de campo** (`--focus-ring: 0 0 0 3px rgba(37, 99, 235, 0.18)`): reborde de foco de `.input` y `.select`.

**The Flat-By-Default Rule.** Ninguna tarjeta, tabla ni botón en reposo lleva sombra; la profundidad se comunica con borde fino, superficie blanca y el overlay oscuro `rgba(24, 24, 27, 0.36)` de los modales.

## Shapes

- Radios: `--r-sm` 6 px (filas de menú, `password-field__toggle`, `confirm__subject`, botón de tres puntos `.row-actions`), `--r-md` 8 px (botones, campos, banners, menús, `.nav-item`), `--r-lg` 10 px (tarjetas `.card` y `.modal`), `--r-pill` 4 px (`.pill`) y `count` 9 px (contador `.btn__count`).
- Bordes de 1 px con `--line` o `--line-strong`; los campos usan `--line-strong` y en hover `#b9b9c0`. Sin bordes decorativos ni dobles.
- Sin clipping decorativo; los menús y paneles flotantes se abren en portal para no quedar recortados.

## Components

Detalle de referencia en §7 (botones), §8 (campos), §9 (modales), §10 (`RowActionsMenu`), §11 (panel de pagos) y §12 (skeletons y estados).

### Buttons
- **Shape:** alto 36 px (40 px en `<=767px`), radio 8 px, padding `0 14px`, 13 px / 500, `gap: 8px`, transición de 0.14 s en color y fondo.
- **Primary:** fondo `--ink`, texto blanco; hover `#27272a`. Acción principal única por pantalla.
- **Secondary:** fondo `--surface`, borde `--line-strong` (hover `#b9b9c0`) y fondo hover `--surface-2`.
- **Ghost:** sin borde ni fondo, texto `--ink-3`; hover `--surface-2` con `--ink`.
- **Danger:** fondo `--danger`, hover `--danger-strong`; **Danger quiet** texto `--danger` con hover `--danger-surface`.
- **Compacto (`--sm`):** 30 px de alto (34 px en móvil), padding `0 10px`, 12 px.
- **Deshabilitado:** `opacity: 0.55` y `cursor: not-allowed`. Iconos Lucide de 14–16 px con `strokeWidth` 1.75–2.

### Cards / Containers
- **Corner Style:** radio 10 px (`--r-lg`).
- **Background:** `--surface`; borde 1 px `--line`; `overflow: hidden`.
- **Shadow Strategy:** ninguna en reposo (ver Elevation & Depth).
- **Internal Padding:** propio de cada contenido: `.toolbar` `10px 14px`, celdas `8px 14px`, modales con `16px 18px 0` / `14px 18px 0` / `18px`.

### Inputs / Fields
- **Style:** alto 38 px, fondo `--surface`, borde `--line-strong`, radio 8 px, padding `0 10px`, 13 px.
- **Focus:** borde `--accent` + `box-shadow: --focus-ring`; `:focus-visible` global con `outline: 2px solid var(--accent)` y `outline-offset: 2px`.
- **Error / Disabled:** borde `--danger` con `aria-invalid="true"`; error bajo el campo (`field__error`, 11.5 px).
- **Field:** etiqueta 12 px / 500 `--ink-2`, `gap: 6px`; ayuda/error 11.5 px.

### Navigation
- `.nav-item`: alto 36 px, radio 8 px, padding `0 10px`, `gap: 10px`, 13 px / 500 `--ink-3`; icono Lucide 16 px (`strokeWidth={1.75}`) en `--ink-4`; hover y activo `--surface-2` con `--ink`; activo en peso 600 e icono `--ink`; separación vertical 2 px. En `<=1023px` la barra lateral pasa a `fixed` de 264 px con scrim `rgba(24, 24, 27, 0.34)` y topbar sticky de 52 px.

### Menus contextuales (`RowActionsMenu`)
- Botón `.row-actions` de 28×28 px con `MoreHorizontal` (16 px, `strokeWidth={1.75}`, `--ink-4`).
- Superficie `.menu`: `--surface`, borde `--line`, radio 8 px, `min-width: 188px`, `padding: 4px`, sombra `--shadow-menu`, animación `menu-in` de 0.1 s.
- Ítem `.menu__item`: alto 32 px, padding `0 8px`, radio 6 px, 13 px `--ink-2`, icono 14 px; hover/foco `--surface-2` + `--ink`; destructivo en `--danger` con hover `--danger-surface` / `--danger-strong`.

### Pills / Banners / Skeletons
- `.pill`: alto 20 px, radio 4 px, 11 px / 600, MAYÚSCULAS con `letter-spacing: 0.04em`; variantes `--new` (`#eef4fb` / `#1f4e79`), `--used` (`#fef3c7` / `#92400e`), `--neutral` (`--surface-2` / `--ink-3`), `--danger` (`--danger-surface` / `--danger-strong`).
- `.banner`: `padding: 10px 12px`, radio 8 px, 12.5 px; variantes `--error`, `--warning`, `--success` con sus tokens de señal.
- `.skeleton`: degradado animado `#f1f1f3` / `#eaeaee` con `skeleton-pulse` de 1.4 s; estado vacío `.empty-state` centrado con título 14 px / 600 y texto `--ink-4`.

**The Reuse RowActionsMenu Rule.** Todo menú de acciones y el panel flotante de pagos reutilizan `RowActionsMenu`, `.menu`, `.menu__item`, `.menu__item--danger` y `.row-actions`; no se crea una variante visual paralela.

## Do's and Don'ts

### Do:
- **Do** reutilizar los tokens `:root` de `src/styles/base.css` (`--ink`, `--surface`, `--line`, `--accent`, `--r-*`, `--sp-*`) en lugar de valores literales nuevos.
- **Do** usar el acento azul únicamente para foco, selección y estados activos, con `--focus-ring` en los campos y `outline: 2px solid var(--accent)` en `:focus-visible`.
- **Do** mantener los encabezados de tabla en 11 px / 600, MAYÚSCULAS y `letter-spacing: 0.06em`.
- **Do** reutilizar `Modal`, `RowActionsMenu`, `AppShell` y las clases `.card`, `.btn`, `.field`, `.input`, `.select`, `.banner`, `.pill` existentes.
- **Do** mantener transiciones de 0.12–0.18 s y respetar el bloqueo global de animaciones con `prefers-reduced-motion`.

### Don't:
- **Don't** introducir gradientes, sombras decorativas ni una segunda sombra flotante distinta de `--shadow-menu`.
- **Don't** usar `--accent` ni `--danger` como decoración; el rojo se reserva a acciones destructivas, validaciones y errores.
- **Don't** añadir iconos ajenos a Lucide React (`lucide-react`) ni familias tipográficas distintas de Albert Sans y `--font-mono`.
- **Don't** crear una variante visual paralela de menú contextual, modal, botón o campo.
- **Don't** cambiar los tamaños de la escala compacta sin actualizar los tokens `--fs-*`.

## Referencia detallada del proyecto

Las secciones siguientes conservan la documentación original de Prismar Suite (principios, archivos de referencia, tokens, shell, tablas, botones, formularios, modales, menús, panel de pagos, estados, pie, responsive e interacción). Se mantienen sin cambios como fuente de verdad detallada del sistema.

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
| `src/styles/dashboard.css` | Dashboard financiero: tarjetas, gráfico CSS apilado de cinco meses, tooltip sobre `.menu`, panel financiero, tabla de últimos pedidos (Cliente, Pedido, Total y Saldo pendiente) y gastos del mes, filtros y responsive |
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
- Navegación: elementos `NavLink` de 36 px de alto, radio 8 px, icono Lucide de 16 px con `strokeWidth={1.75}`, texto 13 px/500, separación vertical de 2 px dentro de cada grupo. Los grupos (`.shell__nav-group`) se separan con `--nav-group-gap`, definido en `.shell__nav` con valor por defecto `var(--sp-5)` (20 px). Hover y estado activo usan `--surface-2` y tinta `--ink`; el activo suma peso 600 y su icono pasa a `--ink`.
- Bloque de usuario al pie de la barra: avatar circular de 30 px, nombre/rol en dos líneas y botón fantasma de cierre de sesión (`LogOut`).
- En móvil (`<=1023px`): topbar sticky de 52 px con botón hamburguesa, marca con `DressIcon` (15 px) y barra lateral deslizable con scrim `rgba(24,24,27,0.34)`.
- Orden actual del menú (`navigation.ts`), agrupado por el campo `group`:
  - `pedidos`: Pedidos (`ClipboardList`, Admin/Manager).
  - `operacion`: Productos (`Package`, Admin/Manager), Empresas (`Building2`, todos), Tipos de prenda (`Shirt`, todos), Tallas (`Ruler`, todos).
  - `finanzas`: Dashboard financiero (`PiggyBank`, Admin/Manager), Cuentas Bancarias (`CreditCard`, Admin/Manager).
  - `administracion`: Gestionar usuarios (`Users`, solo Admin).
- `getNavGroupsForRole()` filtra por rol y devuelve los grupos visibles; los grupos vacíos no se renderizan.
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
- Admite un disparador propio opcional con `trigger` (contenido) y `triggerClassName` (clases del botón; por defecto `btn`). El botón «Nuevo pedido» de `/pedidos` lo usa con `btn btn--primary` y abre el mismo menú `.menu`; sin `trigger` se mantiene el botón de tres puntos `.row-actions`.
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
- Dashboard: cuatro tarjetas en escritorio, dos en `<=1023px` y una en `<=359px`; gráfico y panel financiero pasan a una columna en `<=1023px`; el pie de paginación se centra; las filas de Últimos pedidos se apilan en `<=700px` (la columna Cliente necesita ese margen: en la tabla de escritorio se trunca con elipsis y `title`, y al apilarse pasa a `overflow-wrap: anywhere` para leerse completa) y las de Gastos del mes en `<=560px`; el filtro usa `.select` ocupando el ancho completo en `<=359px`. El saldo pendiente usa un indicador compacto con tokens `warning` (mayor que cero) y `success` (cero); el tooltip del gráfico reutiliza `.menu` y `--shadow-menu`. El gráfico de cinco meses apila gastos en la base (`--danger-line`) y pagos recibidos encima (`--ink-4`, `--ink` en la columna activa), con el neto `Pagos recibidos − Gastos` en `--fs-xs` sobre cada columna (`--success-ink`, `--danger` o `--ink-4`); Gastos del mes reutiliza la grilla de Últimos pedidos y trunca el motivo en una línea con elipsis. En Últimos pedidos la grilla es `Cliente (1fr) · Pedido 104px · Total 132px · Saldo pendiente 152px · acciones 28px`, con el cliente en `--ink`/500 y el número de pedido en `--ink-2` para mantener la jerarquía.

## 15. Reglas de interacción

- Todo control interactivo usa `:focus-visible` con `outline: 2px solid var(--accent)` y `outline-offset: 2px` (los menús y botones icono usan offset negativo cuando corresponde).
- Los clics en overlays de modal solo cierran si el objetivo es el propio overlay y el modal no está ocupado.
- Los menús contextuales se abren en portal para no quedar recortados por contenedores con `overflow`.
- Los paneles flotantes no deben cerrarse antes de que se ejecute la acción del menú que contienen.
- Los estados de carga no bloquean la lectura del resto de la página y los botones de acción se deshabilitan durante operaciones pendientes (`isBusy`).
- El formato de moneda es siempre CLP entero (`$10.000`), y las fechas visibles usan el formato español de Chile (`d MMM yyyy`).
