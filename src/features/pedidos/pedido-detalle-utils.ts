import type {
  PedidoDetalle,
  PedidoInput,
  PedidoItem,
  PedidoPago,
  PedidoPagoInput,
} from './pedidos-api'
import { toE164 } from './pedido-utils'

/** Mensaje exacto solicitado para el botón «Enviar WhatsApp». */
export const WHATSAPP_MENSAJE = 'Hola ¿Como está? me gustaria comentarle sobre su pedido.'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function esUuidValido(valor: string | undefined): valor is string {
  return typeof valor === 'string' && UUID_REGEX.test(valor)
}

/**
 * Enlace de WhatsApp con el teléfono real (E.164) y el mensaje indicado; sin
 * mensaje usa el predeterminado del detalle del pedido. Devuelve null si el
 * teléfono no es válido.
 */
export function buildWhatsAppUrl(
  telefono: string | null | undefined,
  mensaje: string = WHATSAPP_MENSAJE,
): string | null {
  if (!telefono) return null

  const numero = toE164(telefono)

  if (!numero) return null

  const digitos = numero.replace(/\D/g, '')

  if (!digitos) return null

  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`
}

/** Normalización para la búsqueda local de productos del pedido. */
export function normalizarBusqueda(texto: string): string {
  return texto
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function filtrarProductos(items: PedidoItem[], busqueda: string): PedidoItem[] {
  const consulta = normalizarBusqueda(busqueda)

  if (!consulta) return items

  return items.filter((item) => {
    const medidas = Object.entries(item.medidas)
      .map(([nombre, valor]) => `${nombre} ${valor}`)
      .join(' ')

    const texto = normalizarBusqueda(
      [item.nombre, item.talla, item.empresa ?? '', item.tipoPrenda ?? '', medidas].join(' '),
    )

    return texto.includes(consulta)
  })
}

export function calcularTotal(items: PedidoItem[]): number {
  return items.reduce((total, item) => total + item.precio * item.cantidad, 0)
}

export function calcularAbonado(pagos: PedidoPago[]): number {
  return pagos.reduce((total, pago) => total + pago.monto, 0)
}

export type EstadoPago = 'pendiente' | 'abonado' | 'pagado'

export type EstadoPagoInfo = {
  estado: EstadoPago
  label: string
  pillClass: string
}

/** Estado de pago derivado solo de los montos reales del pedido. */
export function obtenerEstadoPago(total: number, abonado: number): EstadoPagoInfo {
  const saldo = Math.max(total - abonado, 0)

  if (abonado > 0 && saldo === 0) {
    return { estado: 'pagado', label: 'Pagado', pillClass: 'pill pill--new' }
  }

  if (abonado > 0) {
    return { estado: 'abonado', label: 'Abonado', pillClass: 'pill pill--used' }
  }

  return { estado: 'pendiente', label: 'Pendiente', pillClass: 'pill pill--danger' }
}

/** Convierte los pagos persistidos al payload de la RPC de actualización. */
export function pagosToInput(pagos: PedidoPago[]): PedidoPagoInput[] {
  return pagos.map((pago) => ({
    id: pago.id,
    cuentaBancariaId: pago.cuentaBancariaId,
    monto: pago.monto,
    fechaPago: pago.fechaPago,
  }))
}

type OpcionesPedidoInput = {
  items?: PedidoItem[]
  pagosEliminarIds?: string[]
  entregado?: boolean
}

/**
 * Construye el payload completo de update_pedido_with_items a partir del
 * detalle real. La RPC sincroniza líneas: siempre se envían todas.
 */
export function construirPedidoInput(
  detalle: PedidoDetalle,
  pagos: PedidoPagoInput[],
  opciones: OpcionesPedidoInput = {},
): PedidoInput {
  const items = opciones.items ?? detalle.items

  return {
    nombreCliente: detalle.nombreCliente,
    telefonoCliente: detalle.telefonoCliente,
    fechaEntrega: detalle.fechaEntrega,
    empresaId: detalle.empresaId,
    entregado: opciones.entregado ?? detalle.entregado,
    items: items.map((item) => ({
      id: item.id,
      medidas: item.medidas,
      precio: item.precio,
      cantidad: item.cantidad,
      completo: item.completo,
    })),
    pagos,
    pagosEliminarIds: opciones.pagosEliminarIds ?? [],
  }
}
