import { formatCLP } from '../../../lib/currency'
import type { PedidoItem } from '../pedidos-api'
import { formatFechaEntrega, formatNumeroPedido, formatPhoneForDisplay } from '../pedido-utils'

/** Columnas de texto de la MPT-II con FontType 12x24 y papel de 58 mm. */
export const TICKET_COLUMNAS = 32

/** URL general de Prismar Suite que se codifica en el QR. No identifica pedidos. */
export const TICKET_QR_URL = 'https://prismar-suite.jorqware.workers.dev/'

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
  items.push(...textoAjustado(TICKET_CONTACTO, { alineacion: 'center' }))
  items.push({ tipo: 'espacio', lineas: 1 })
  items.push({ tipo: 'qr', datos: TICKET_QR_URL })
  items.push({ tipo: 'espacio', lineas: 1 })

  items.push(
    ...textoAjustado(formatNumeroPedido(pedido.numeroPedido), {
      alineacion: 'center',
      negrita: true,
      tamano: 'doble',
    }),
  )

  items.push(...textoAjustado(`CLIENTE: ${pedido.nombreCliente}`))
  items.push(...textoAjustado(`TEL: ${formatPhoneForDisplay(pedido.telefonoCliente)}`))
  items.push(...textoAjustado(`F. ENTREGA: ${formatFechaEntrega(pedido.fechaEntrega)}`))

  if (pedido.empresaNombre) {
    items.push(...textoAjustado(`EMPRESA / COLEGIO: ${pedido.empresaNombre}`))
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
