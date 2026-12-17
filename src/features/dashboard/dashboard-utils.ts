import { addMonths, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

import { formatCLP } from '../../lib/currency'
import { getSantiagoToday, ZONA_SANTIAGO } from '../pedidos/pedido-utils'

/** Mes calendario en formato YYYY-MM. */
export type MesDashboard = string

const MES_CALENDARIO = /^\d{4}-\d{2}$/
const MESES_SELECTOR_MINIMOS = 12
const MESES_ACTIVIDAD = 5

const santiagoMonthFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_SANTIAGO,
  year: 'numeric',
  month: '2-digit',
})

const cantidadFormatter = new Intl.NumberFormat('es-CL', {
  maximumFractionDigits: 0,
})

const variacionFormatter = new Intl.NumberFormat('es-CL', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})

/** Mes calendario actual de Santiago de Chile (YYYY-MM). */
export function getSantiagoMesActual(): MesDashboard {
  return getSantiagoToday().slice(0, 7)
}

/** Mes calendario de Santiago al que pertenece una marca timestamptz. */
export function getMesSantiago(iso: string): MesDashboard {
  const date = new Date(iso)

  if (Number.isNaN(date.getTime())) return ''

  const parts = santiagoMonthFormatter.formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''

  return `${year}-${month}`
}

export function parseMes(mes: MesDashboard): Date {
  return parseISO(`${mes}-01`)
}

export function sumarMeses(mes: MesDashboard, cantidad: number): MesDashboard {
  return format(addMonths(parseMes(mes), cantidad), 'yyyy-MM')
}

/** Cinco meses consecutivos en orden ascendente; el último es el seleccionado. */
export function rangoCincoMeses(mesSeleccionado: MesDashboard): MesDashboard[] {
  return Array.from({ length: MESES_ACTIVIDAD }, (_, index) =>
    sumarMeses(mesSeleccionado, index - (MESES_ACTIVIDAD - 1)),
  )
}

/** Diferencia neta del mes: pagos recibidos menos gastos. */
export function calcularDiferenciaNeta(pagosRecibidos: number, gastos: number): number {
  return pagosRecibidos - gastos
}

export type TonoDiferenciaNeta = 'positivo' | 'negativo' | 'neutral'

/**
 * Resultado neto del mes listo para el gráfico: texto en CLP con el signo
 * negativo delante del símbolo (`-$10.000`) y tono semántico. En cero el texto
 * es `$0` con tono neutral.
 */
export function formatearDiferenciaNeta(
  pagosRecibidos: number,
  gastos: number,
): { tono: TonoDiferenciaNeta; texto: string; valor: number } {
  const valor = calcularDiferenciaNeta(pagosRecibidos, gastos)
  const tono: TonoDiferenciaNeta =
    valor > 0 ? 'positivo' : valor < 0 ? 'negativo' : 'neutral'
  const texto = valor < 0 ? `-${formatCLP(Math.abs(valor))}` : formatCLP(valor)

  return { tono, texto, valor }
}

/**
 * Meses seleccionables en el selector, en orden descendente: desde el mes con
 * datos más antiguo (o los últimos 12 meses si no hay actividad anterior)
 * hasta el mes actual. Nunca incluye meses futuros.
 */
export function listarMesesSelector(
  mesMasAntiguo: MesDashboard | null,
  mesActual: MesDashboard,
  mesSeleccionado: MesDashboard,
): MesDashboard[] {
  const piso = sumarMeses(mesActual, -(MESES_SELECTOR_MINIMOS - 1))
  const candidatos = [piso, mesMasAntiguo, mesSeleccionado].filter(
    (mes): mes is MesDashboard =>
      Boolean(mes) && MES_CALENDARIO.test(mes as string) && (mes as string) <= mesActual,
  )
  const limite = candidatos.reduce((minimo, mes) => (mes < minimo ? mes : minimo), mesActual)

  const meses: MesDashboard[] = []
  let cursor = mesActual

  while (cursor >= limite) {
    meses.push(cursor)
    cursor = sumarMeses(cursor, -1)
  }

  return meses
}

/** Nombre del mes para selector y tooltip, con inicial mayúscula (Diciembre 2026). */
export function etiquetaMes(mes: MesDashboard): string {
  const texto = format(parseMes(mes), 'MMMM yyyy', { locale: es })

  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Abreviatura del mes para las columnas del gráfico (Dic). */
export function etiquetaMesCorta(mes: MesDashboard): string {
  const texto = format(parseMes(mes), 'MMM', { locale: es })

  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function formatearCantidad(valor: number): string {
  if (!Number.isFinite(valor)) return '0'

  return cantidadFormatter.format(valor)
}

/** Porcentaje con signo y un decimal como máximo (por ejemplo +20 %). */
export function formatearVariacionPorcentaje(porcentaje: number): string {
  if (!Number.isFinite(porcentaje)) return '0 %'

  return variacionFormatter.format(porcentaje / 100)
}
