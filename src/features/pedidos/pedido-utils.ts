import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { AsYouType, parsePhoneNumberFromString } from 'libphonenumber-js'

/** Zona horaria de referencia de Prismar Suite. */
export const ZONA_SANTIAGO = 'America/Santiago'

/**
 * Forma canónica del nombre del cliente: sin espacios externos, espacios
 * internos colapsados a uno y en MAYÚSCULAS, igual que PostgreSQL.
 */
export function normalizeNombreCliente(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase()
}

export type TonoTiempo = 'neutral' | 'soon' | 'warning' | 'urgent'

export type TiempoRestante = {
  texto: string
  tono: TonoTiempo
}

/**
 * Fecha calendario actual de Santiago de Chile en formato YYYY-MM-DD.
 * No depende de la zona horaria del navegador ni de la del servidor.
 */
export function getSantiagoToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_SANTIAGO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === tipo)?.value ?? ''

  return `${valor('year')}-${valor('month')}-${valor('day')}`
}

/** Fecha de entrega en formato español de Chile, compacta para el listado. */
export function formatFechaEntrega(fecha: string): string {
  const date = parseISO(fecha)

  if (Number.isNaN(date.getTime())) return fecha

  return format(date, 'd MMM yyyy', { locale: es })
}

/** Fecha calendario de un pago en el mismo formato español del restante de Pedidos. */
export function formatFechaPago(fecha: string): string {
  return formatFechaEntrega(fecha)
}

/** Marca de tiempo (timestamptz) en español de Chile y zona America/Santiago. */
export function formatFechaHoraSantiago(valor: string): string {
  const date = new Date(valor)

  if (Number.isNaN(date.getTime())) return valor

  return new Intl.DateTimeFormat('es-CL', {
    timeZone: ZONA_SANTIAGO,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

/** Diferencia por días calendario de Santiago: positivo = futuro. */
export function diasHasta(fecha: string, hoy: string = getSantiagoToday()): number {
  return differenceInCalendarDays(parseISO(fecha), parseISO(hoy))
}

function textoDias(dias: number): string {
  return dias === 1 ? '1 día' : `${dias} días`
}

/**
 * Texto y tono del tiempo restante. Los colores se resuelven con los tokens de
 * Prismar Suite en src/styles/pedidos.css (neutral, success-ink, warning-ink, danger).
 */
export function tiempoRestante(fecha: string, hoy: string = getSantiagoToday()): TiempoRestante {
  const diferencia = diasHasta(fecha, hoy)

  if (diferencia < 0) {
    return { texto: `Atrasado ${textoDias(Math.abs(diferencia))}`, tono: 'urgent' }
  }

  if (diferencia === 0) {
    return { texto: 'Entrega hoy', tono: 'warning' }
  }

  if (diferencia <= 3) {
    return { texto: `Faltan ${textoDias(diferencia)}`, tono: 'warning' }
  }

  if (diferencia <= 6) {
    return { texto: `Faltan ${textoDias(diferencia)}`, tono: 'soon' }
  }

  return { texto: `Faltan ${textoDias(diferencia)}`, tono: 'neutral' }
}

/** Número comercial visible. El prefijo PED- nunca se almacena. */
export function formatNumeroPedido(numero: number): string {
  return `PED-${numero}`
}

/**
 * Formatea mientras se escribe. Chile es la región predeterminada para números
 * locales; los números que empiezan por + se interpretan como internacionales.
 */
export function formatPhoneInput(value: string): string {
  const trimmed = value.trim()

  if (!trimmed) return ''

  const formatter = trimmed.startsWith('+') ? new AsYouType() : new AsYouType('CL')

  return formatter.input(trimmed)
}

/**
 * Formatea el teléfono mientras se escribe y recoloca el caret al final del
 * texto introducido. Devuelve el valor formateado que queda en el input.
 */
export function aplicarFormatoTelefono(input: HTMLInputElement): string {
  const antes = input.value
  const formato = formatPhoneInput(antes)

  if (antes !== formato) {
    const caret = input.selectionStart ?? antes.length
    const delta = formato.length - antes.length
    input.value = formato
    const posicion = Math.min(Math.max(caret + delta, 0), formato.length)
    input.setSelectionRange(posicion, posicion)
  }

  return formato
}

/** Devuelve el E.164 si el número es realmente válido; si no, null. */
export function toE164(value: string): string | null {
  const trimmed = value.trim()

  if (!trimmed) return null

  const phone = parsePhoneNumberFromString(
    trimmed,
    trimmed.startsWith('+') ? undefined : 'CL',
  )

  return phone && phone.isValid() ? phone.number : null
}

export function isPhoneValid(value: string): boolean {
  return toE164(value) !== null
}

/** Representación legible para el listado (sin cambios en el valor guardado). */
export function formatPhoneForDisplay(value: string): string {
  const phone = parsePhoneNumberFromString(value)

  return phone ? phone.formatInternational() : value
}
