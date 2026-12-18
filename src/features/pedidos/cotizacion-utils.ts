import { formatCLP } from '../../lib/currency'

export type CotizacionItemMensaje = {
  nombre: string
  talla: string
  precio: number
  cantidad: number
  empresa: string
}

export type CotizacionMensajeDatos = {
  /** Empresa o colegio seleccionado; `null` si no se indicó. */
  empresa: string | null
  items: CotizacionItemMensaje[]
}

/** Total de la cotización: suma de los subtotales de sus líneas. */
export function calcularTotalCotizacion(items: CotizacionItemMensaje[]): number {
  return items.reduce((total, item) => total + item.precio * item.cantidad, 0)
}

/**
 * Mensaje profesional de la cotización que se precarga en WhatsApp: empresa o
 * colegio (si existe), productos con talla, cantidad, precio unitario,
 * subtotal por línea y total.
 */
export function buildCotizacionMensaje({ empresa, items }: CotizacionMensajeDatos): string {
  const bloques: string[] = ['Hola, le comparto la cotización:']

  if (empresa) {
    bloques.push(`${empresa}`)
  }

  const productos = items.map((item, index) =>
    [
      `${index + 1}. ${item.nombre} (Talla ${item.talla}) - ${item.empresa}`,
      `    ${item.cantidad} x ${formatCLP(item.precio)} = ${formatCLP(item.precio * item.cantidad)}`,
    ].join('\n'),
  )

  bloques.push(['Productos:', ...productos].join('\n'))
  bloques.push(`Total: ${formatCLP(calcularTotalCotizacion(items))}`)
  bloques.push('Quedo atenta a sus comentarios.')

  return bloques.join('\n\n')
}
