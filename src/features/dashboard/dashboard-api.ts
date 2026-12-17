import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import { fetchCuentasBancarias } from '../cuentas-bancarias/cuentas-bancarias-api'
import {
  finUtcMes,
  getMesSantiago,
  rangoDiasMes,
  rangoSeisMeses,
  type MesDashboard,
} from './dashboard-utils'

export type ResumenMesDashboard = {
  mes: MesDashboard
  pedidos: number
  pagosRecibidos: number
  valorPedidos: number
}

export type CuentaPorCobrarDashboard = {
  totalPendiente: number
  /** Parte del saldo pendiente de pedidos creados antes del mes seleccionado. */
  saldoMesesAnteriores: number
}

export type CuentaPagoDashboard = {
  cuentaBancariaId: string
  nombre: string
  monto: number
}

export type PedidoMesDashboard = {
  id: string
  numeroPedido: number
  total: number
  saldoPendiente: number
  createdAt: string
}

export type DashboardDatos = {
  /** Seis meses consecutivos en orden ascendente; el último es el seleccionado. */
  meses: ResumenMesDashboard[]
  cuentasPorCobrar: CuentaPorCobrarDashboard
  pagosPorCuenta: CuentaPagoDashboard[]
  /** Todos los pedidos creados en el mes seleccionado, del más reciente al más antiguo. */
  pedidosDelMes: PedidoMesDashboard[]
}

type PedidoCalculo = {
  id: string
  numeroPedido: number
  createdAt: string
  mes: MesDashboard
  total: number
}

type PagoRango = {
  pedidoId: string
  cuentaBancariaId: string
  monto: number
  fechaPago: string
}

type PagoPedido = {
  pedidoId: string
  monto: number
}

type PedidoFila = {
  id: string
  numero_pedido: number
  created_at: string
  pedido_items: { precio: number; cantidad: number }[] | null
}

type PagoRangoFila = {
  pedido_id: string
  cuenta_bancaria_id: string
  monto: number
  fecha_pago: string
}

type PagoPedidoFila = {
  pedido_id: string
  monto: number
}

export type DatosDashboardEntrada = {
  mesesRango: MesDashboard[]
  mesSeleccionado: MesDashboard
  /** Pedidos existentes creados hasta el último día del mes seleccionado. */
  pedidos: PedidoCalculo[]
  pagosRango: PagoRango[]
  /** Todos los pagos (de cualquier fecha) de los pedidos considerados. */
  pagosPedidos: PagoPedido[]
  cuentas: { id: string; nombre: string }[]
}

const MENSAJE_ERROR = 'No se pudieron cargar los datos del dashboard.'
const PAGOS_POR_PEDIDO_CHUNK = 100
const PAGINA_FILAS = 1000

function describeDashboardError(error: PostgrestError): string {
  if (error.code === '42501') {
    return 'No tienes permisos para consultar los datos del dashboard.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'Las tablas necesarias para el dashboard no están disponibles en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return MENSAJE_ERROR
}

type RespuestaFilas<T> = {
  data: T[] | null
  error: PostgrestError | null
}

/**
 * Recorre una consulta por páginas para no quedar limitado por el máximo de
 * filas de PostgREST. Cada consulta debe tener un orden determinista.
 */
async function fetchTodasLasFilas<T>(
  consultaPagina: (desde: number, hasta: number) => Promise<RespuestaFilas<T>>,
): Promise<T[]> {
  const filas: T[] = []
  let desde = 0

  for (;;) {
    const { data, error } = await consultaPagina(desde, desde + PAGINA_FILAS - 1)

    if (error) throw new Error(describeDashboardError(error))

    const pagina = data ?? []
    filas.push(...pagina)

    if (pagina.length < PAGINA_FILAS) break

    desde += PAGINA_FILAS
  }

  return filas
}

/**
 * Todos los pagos (de cualquier fecha) de los pedidos indicados. Se consulta
 * en bloques para no superar el largo de URL de PostgREST.
 */
async function fetchPagosDePedidos(pedidoIds: string[]): Promise<PagoPedido[]> {
  if (pedidoIds.length === 0) return []

  const bloques: string[][] = []

  for (let indice = 0; indice < pedidoIds.length; indice += PAGOS_POR_PEDIDO_CHUNK) {
    bloques.push(pedidoIds.slice(indice, indice + PAGOS_POR_PEDIDO_CHUNK))
  }

  const pagosPorBloque = await Promise.all(
    bloques.map((bloque) =>
      fetchTodasLasFilas<PagoPedidoFila>(async (desde, hasta) => {
        const { data, error } = await supabase
          .from('pagos')
          .select('pedido_id, monto')
          .in('pedido_id', bloque)
          .order('id', { ascending: true })
          .range(desde, hasta)

        return { data, error }
      }),
    ),
  )

  return pagosPorBloque.flat().map((fila) => ({
    pedidoId: fila.pedido_id,
    monto: Number(fila.monto),
  }))
}

/**
 * Calcula los indicadores del Dashboard a partir de los datos ya consultados.
 * Total oficial del pedido = SUM(precio × cantidad) y saldo pendiente por
 * pedido = total oficial − SUM(pagos), igual que el módulo de Pedidos.
 *
 * Criterios temporales:
 *   - Pagos recibidos y su variación: fecha_pago.
 *   - Pedidos creados y valor de pedidos: created_at del pedido.
 *   - Cuentas por cobrar: saldo actual de los pedidos creados hasta el último
 *     día del mes seleccionado, considerando todos sus pagos (de cualquier fecha).
 *   - Saldo de meses anteriores: parte de ese saldo con created_at en meses
 *     anteriores al mes seleccionado.
 */
export function construirDashboardDatos(entrada: DatosDashboardEntrada): DashboardDatos {
  const { mesesRango, mesSeleccionado, pedidos, pagosRango, pagosPedidos, cuentas } = entrada

  const resumenPorMes = new Map<MesDashboard, ResumenMesDashboard>(
    mesesRango.map((mes) => [mes, { mes, pedidos: 0, pagosRecibidos: 0, valorPedidos: 0 }]),
  )

  for (const pedido of pedidos) {
    const resumen = resumenPorMes.get(pedido.mes)
    if (!resumen) continue

    resumen.pedidos += 1
    resumen.valorPedidos += pedido.total
  }

  for (const pago of pagosRango) {
    const resumen = resumenPorMes.get(pago.fechaPago.slice(0, 7))
    if (!resumen) continue

    resumen.pagosRecibidos += pago.monto
  }

  const pagadoPorPedido = new Map<string, number>()

  for (const pago of pagosPedidos) {
    pagadoPorPedido.set(pago.pedidoId, (pagadoPorPedido.get(pago.pedidoId) ?? 0) + pago.monto)
  }

  // En Prismar Suite no existe anulación de pedidos: los eliminados ya no
  // existen y los inactivos conservan sus datos y pagos. El universo de deuda
  // son los pedidos creados hasta el último día del mes seleccionado.
  const pedidosConsiderados = pedidos.filter(
    (pedido) => Boolean(pedido.mes) && pedido.mes <= mesSeleccionado,
  )

  const saldoPorPedido = new Map<string, number>()
  let totalPendiente = 0
  let saldoMesesAnteriores = 0

  for (const pedido of pedidosConsiderados) {
    // PostgreSQL impide sobrepagar un pedido; se acota a 0 como resguardo de presentación.
    const saldo = Math.max(0, pedido.total - (pagadoPorPedido.get(pedido.id) ?? 0))
    saldoPorPedido.set(pedido.id, saldo)

    if (saldo <= 0) continue

    totalPendiente += saldo

    if (pedido.mes < mesSeleccionado) {
      saldoMesesAnteriores += saldo
    }
  }

  const nombresCuentas = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta.nombre]))
  const montosPorCuenta = new Map<string, number>()

  for (const pago of pagosRango) {
    if (!pago.fechaPago.startsWith(mesSeleccionado)) continue

    montosPorCuenta.set(
      pago.cuentaBancariaId,
      (montosPorCuenta.get(pago.cuentaBancariaId) ?? 0) + pago.monto,
    )
  }

  const pagosPorCuenta = Array.from(montosPorCuenta.entries())
    .map(([cuentaBancariaId, monto]) => ({
      cuentaBancariaId,
      nombre: nombresCuentas.get(cuentaBancariaId) ?? 'Cuenta no disponible',
      monto,
    }))
    .sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, 'es'))

  const pedidosDelMes = pedidosConsiderados
    .filter((pedido) => pedido.mes === mesSeleccionado)
    .sort(
      (a, b) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.numeroPedido - a.numeroPedido,
    )
    .map((pedido) => ({
      id: pedido.id,
      numeroPedido: pedido.numeroPedido,
      total: pedido.total,
      saldoPendiente: saldoPorPedido.get(pedido.id) ?? pedido.total,
      createdAt: pedido.createdAt,
    }))

  return {
    meses: mesesRango.map((mes) => resumenPorMes.get(mes) as ResumenMesDashboard),
    cuentasPorCobrar: { totalPendiente, saldoMesesAnteriores },
    pagosPorCuenta,
    pedidosDelMes,
  }
}

export async function fetchDashboardDatos(
  mesSeleccionado: MesDashboard,
): Promise<DashboardDatos> {
  const mesesRango = rangoSeisMeses(mesSeleccionado)
  const primerDiaRango = rangoDiasMes(mesesRango[0]).inicio
  const { fin: ultimoDiaMes } = rangoDiasMes(mesSeleccionado)
  const limiteUtcHastaMes = finUtcMes(mesSeleccionado)

  const [pedidosFilas, pagosFilas, cuentas] = await Promise.all([
    // Cuentas por cobrar necesita todos los pedidos creados hasta el último día
    // del mes seleccionado; el filtro final por mes de Santiago se hace abajo.
    fetchTodasLasFilas<PedidoFila>(async (desde, hasta) => {
      const { data, error } = await supabase
        .from('pedidos')
        .select('id, numero_pedido, created_at, pedido_items(precio, cantidad)')
        .lt('created_at', limiteUtcHastaMes)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(desde, hasta)

      return { data, error }
    }),
    fetchTodasLasFilas<PagoRangoFila>(async (desde, hasta) => {
      const { data, error } = await supabase
        .from('pagos')
        .select('pedido_id, cuenta_bancaria_id, monto, fecha_pago')
        .gte('fecha_pago', primerDiaRango)
        .lte('fecha_pago', ultimoDiaMes)
        .order('fecha_pago', { ascending: true })
        .order('id', { ascending: true })
        .range(desde, hasta)

      return { data, error }
    }),
    fetchCuentasBancarias(),
  ])

  const pedidos: PedidoCalculo[] = pedidosFilas
    .map((fila) => ({
      id: fila.id,
      numeroPedido: Number(fila.numero_pedido),
      createdAt: fila.created_at,
      mes: getMesSantiago(fila.created_at),
      total: (fila.pedido_items ?? []).reduce(
        (suma, item) => suma + Number(item.precio) * Number(item.cantidad),
        0,
      ),
    }))
    .filter((pedido) => Boolean(pedido.mes) && pedido.mes <= mesSeleccionado)

  const pagosRango: PagoRango[] = pagosFilas.map((fila) => ({
    pedidoId: fila.pedido_id,
    cuentaBancariaId: fila.cuenta_bancaria_id,
    monto: Number(fila.monto),
    fechaPago: fila.fecha_pago,
  }))

  // Todos los pagos (de cualquier fecha) de los pedidos considerados para el
  // saldo pendiente individual. Se consulta en bloques de pedidos, sin N+1.
  const pagosPedidos = await fetchPagosDePedidos(pedidos.map((pedido) => pedido.id))

  return construirDashboardDatos({
    mesesRango,
    mesSeleccionado,
    pedidos,
    pagosRango,
    pagosPedidos,
    cuentas,
  })
}

/** Mes más antiguo con actividad (pedidos o pagos) para acotar el selector mensual. */
export async function fetchMesMasAntiguo(): Promise<MesDashboard | null> {
  const [pedidoResult, pagoResult] = await Promise.all([
    supabase
      .from('pedidos')
      .select('created_at')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('pagos')
      .select('fecha_pago')
      .order('fecha_pago', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ])

  if (pedidoResult.error) throw new Error(describeDashboardError(pedidoResult.error))
  if (pagoResult.error) throw new Error(describeDashboardError(pagoResult.error))

  const meses: MesDashboard[] = []

  if (pedidoResult.data) {
    const mesPedido = getMesSantiago(pedidoResult.data.created_at)
    if (mesPedido) meses.push(mesPedido)
  }

  if (pagoResult.data) {
    const mesPago = pagoResult.data.fecha_pago.slice(0, 7)
    if (mesPago) meses.push(mesPago)
  }

  if (meses.length === 0) return null

  return meses.reduce((minimo, mes) => (mes < minimo ? mes : minimo))
}
