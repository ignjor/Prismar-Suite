/**
 * Formato monetario de Prismar: pesos chilenos con separador de miles y sin
 * decimales (por ejemplo $10.000). Se reutiliza en el listado y en los detalles.
 */
const clpFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

export function formatCLP(value: number): string {
  if (!Number.isFinite(value)) return '$0'

  return clpFormatter.format(Math.trunc(value))
}
