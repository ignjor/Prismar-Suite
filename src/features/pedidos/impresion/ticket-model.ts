import { formatCLP } from '../../../lib/currency'
import type { PedidoItem } from '../pedidos-api'
import { formatFechaEntrega, formatNumeroPedido, formatPhoneForDisplay } from '../pedido-utils'

/** Columnas de texto de la MPT-II con FontType 12x24 y papel de 58 mm. */
export const TICKET_COLUMNAS = 32

/** Base pública de Prismar Suite para el QR del pedido, configurada por entorno. */
function obtenerBaseUrlPublica(): string {
  const baseUrl = import.meta.env.VITE_PUBLIC_URL?.trim()

  if (!baseUrl) {
    throw new Error(
      'Falta configurar la variable de entorno VITE_PUBLIC_URL para generar la URL del QR del ticket.',
    )
  }

  return baseUrl.replace(/\/+$/, '')
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * URL pública del pedido en la vista /pedido/:id. Devuelve null si el
 * identificador no es un UUID válido para no enlazar otro pedido ni imprimir
 * un QR genérico. Sin VITE_PUBLIC_URL lanza un error explícito para no
 * construir una URL inválida.
 */
export function crearUrlQrPedido(pedidoId: string | null | undefined): string | null {
  if (typeof pedidoId !== 'string' || !UUID_REGEX.test(pedidoId)) return null

  return `${obtenerBaseUrlPublica()}/pedido/${pedidoId}`
}

export const TICKET_CONTACTO = '+56 9 6181 0694'

export type TicketAlineacion = 'left' | 'center' | 'right'

/** `doble` duplica ancho y alto; `doble-alto` solo el alto, conservando las 32 columnas. */
export type TicketTamano = 'normal' | 'doble-alto' | 'doble'

export type TicketItem =
  | { tipo: 'encabezado' }
  | { tipo: 'qr'; datos: string }
  | {
      tipo: 'texto'
      texto: string
      alineacion: TicketAlineacion
      negrita: boolean
      tamano: TicketTamano
    }
  | { tipo: 'separador' }
  | { tipo: 'espacio'; lineas: number }

/**
 * Modelo único del ticket: la vista previa y la serialización ESC/POS recorren
 * esta misma estructura, de modo que no existen dos versiones del contenido.
 */
export type Ticket = {
  items: TicketItem[]
}

export type TicketPedidoInput = {
  /** UUID real del pedido: es el identificador que viaja en el QR. */
  pedidoId: string
  numeroPedido: number
  nombreCliente: string
  telefonoCliente: string
  fechaEntrega: string
  empresaNombre: string | null
  /** Total oficial del pedido; nunca se recalcula aquí. */
  total: number
  items: PedidoItem[]
}

type OpcionesTexto = {
  alineacion?: TicketAlineacion
  negrita?: boolean
  tamano?: TicketTamano
}

/**
 * Ajusta un texto al ancho físico sin perder caracteres: respeta palabras
 * completas y corta solo las palabras que por sí solas superan el ancho.
 */
export function ajustarTexto(texto: string, ancho: number = TICKET_COLUMNAS): string[] {
  const limpio = texto.trim()

  if (!limpio) return ['']
  if (limpio.length <= ancho) return [limpio]

  const lineas: string[] = []
  let actual = ''

  for (const palabra of limpio.split(/\s+/)) {
    let resto = palabra

    if (actual) {
      if (actual.length + 1 + resto.length <= ancho) {
        actual = `${actual} ${resto}`
        continue
      }

      lineas.push(actual)
    }

    while (resto.length > ancho) {
      lineas.push(resto.slice(0, ancho))
      resto = resto.slice(ancho)
    }

    actual = resto
  }

  if (actual) lineas.push(actual)

  return lineas.length > 0 ? lineas : ['']
}

/** Los pedidos históricos sin `cantidad` se presentan como 1 unidad. */
export function cantidadDeItem(item: PedidoItem): number {
  return Number.isFinite(item.cantidad) && item.cantidad >= 1 ? Math.trunc(item.cantidad) : 1
}

function itemTexto(texto: string, opciones: OpcionesTexto = {}): TicketItem {
  return {
    tipo: 'texto',
    texto,
    alineacion: opciones.alineacion ?? 'left',
    negrita: opciones.negrita ?? false,
    tamano: opciones.tamano ?? 'normal',
  }
}

function textoAjustado(texto: string, opciones: OpcionesTexto = {}): TicketItem[] {
  const ancho = opciones.tamano === 'doble' ? Math.floor(TICKET_COLUMNAS / 2) : TICKET_COLUMNAS

  return ajustarTexto(texto, ancho).map((linea) => itemTexto(linea, opciones))
}

/** Líneas comerciales de un producto: cantidad, nombre y talla en el mismo bloque. */
function lineasProducto(item: PedidoItem): string[] {
  const cantidad = cantidadDeItem(item)
  const prefijo = `${cantidad}x `
  const talla = item.talla ? ` (TALLA ${item.talla})` : ''
  const disponible = Math.max(1, TICKET_COLUMNAS - prefijo.length)

  return ajustarTexto(`${item.nombre}${talla}`, disponible).map((linea, indice) =>
    indice === 0 ? `${prefijo}${linea}` : `${' '.repeat(prefijo.length)}${linea}`,
  )
}

export function crearTicketPedido(pedido: TicketPedidoInput): Ticket {
  const items: TicketItem[] = []

  items.push({ tipo: 'encabezado' })
    items.push(...textoAjustado(`TEL CONTACTO: ${TICKET_CONTACTO}`, { alineacion: 'center' }))

  // QR individual del pedido. Sin identificador válido no se emite ningún QR
  // (tampoco uno genérico) y se avisa en el propio ticket.
  const urlQr = crearUrlQrPedido(pedido.pedidoId)

  if (urlQr) {
    items.push({ tipo: 'qr', datos: urlQr })
  } else {
    items.push(...textoAjustado('QR NO DISPONIBLE: PEDIDO SIN IDENTIFICADOR VÁLIDO', {
      alineacion: 'center',
      negrita: true,
    }))
  }

  items.push(
    ...textoAjustado(formatNumeroPedido(pedido.numeroPedido), {
      alineacion: 'center',
      negrita: true,
      tamano: 'doble',
    }),
  )
  items.push({ tipo: 'espacio', lineas: 1 })
  items.push(...textoAjustado(`CLIENTE: ${pedido.nombreCliente}`))
  items.push(...textoAjustado(`TEL: ${formatPhoneForDisplay(pedido.telefonoCliente)}`))
  items.push(...textoAjustado(`F. ENTREGA: ${formatFechaEntrega(pedido.fechaEntrega)}`))

  if (pedido.empresaNombre) {
    items.push(...textoAjustado(`${pedido.empresaNombre}`))
  }

  items.push({ tipo: 'separador' })
  items.push(...textoAjustado('DETALLE DEL PEDIDO', { negrita: true }))

  pedido.items.forEach((item, indice) => {
    if (indice > 0) items.push({ tipo: 'espacio', lineas: 1 })

    for (const linea of lineasProducto(item)) {
      items.push(itemTexto(linea))
    }

    items.push(itemTexto(formatCLP(item.precio * cantidadDeItem(item)), { alineacion: 'right' }))
  })

  items.push({ tipo: 'separador' })
  items.push(
    ...textoAjustado(`TOTAL DEL PEDIDO: ${formatCLP(pedido.total)}`, {
      negrita: true,
      tamano: 'doble-alto',
    }),
  )


  items.push({ tipo: 'espacio', lineas: 1 })

  items.push(...textoAjustado('Este es un documento interno,', { alineacion: 'center' }))
  items.push(...textoAjustado('no representa una boleta', { alineacion: 'center' }))
  items.push(...textoAjustado('tributaria.', { alineacion: 'center' }))

  return { items }
}

/** Separador impreso: ocupa exactamente las 32 columnas de la impresora. */
export const TICKET_SEPARADOR = '-'.repeat(TICKET_COLUMNAS)
