import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import { getMesSantiago, type MesDashboard } from './dashboard-utils'

/** Resumen de un mes de la actividad mensual (cinco meses consecutivos). */
export type ResumenMesDashboard = {
  mes: MesDashboard
  /** Pedidos creados durante el mes (por created_at). */
  pedidos: number
  /** Pagos recibidos durante el mes (por fecha_pago). */
  pagosRecibidos: number
  /** Gastos registrados durante el mes (por fecha_cargo). */
  gastos: number
}

export type IndicadoresDashboard = {
  pagosRecibidos: number
  /** Pedidos activos creados durante el mes (por created_at). */
  pedidosCreados: number
  /** Valor oficial SUM(precio × cantidad) de los pedidos activos creados en el mes. */
  valorPedidos: number
  pagosMesAnterior: number
  /** Porcentaje de variación; null cuando el mes anterior no tiene pagos. */
  variacionPorcentaje: number | null
}

export type CuentaPorCobrarDashboard = {
  /** Saldo pendiente de pedidos creados en el mes seleccionado. */
  saldoMesSeleccionado: number
  /** Saldo pendiente de pedidos creados antes del mes seleccionado. */
  saldoMesesAnteriores: number
}

export type CuentaPagoDashboard = {
  cuentaBancariaId: string
  nombre: string
  monto: number
}

export type DashboardResumen = {
  mes: MesDashboard
  indicadores: IndicadoresDashboard
  /** Exactamente cinco meses consecutivos; el último es el seleccionado. */
  meses: ResumenMesDashboard[]
  cuentasPorCobrar: CuentaPorCobrarDashboard
  pagosPorCuenta: CuentaPagoDashboard[]
}

export type FiltroSaldoDashboard = 'con-saldo' | 'sin-saldo' | 'todos'

export type PedidoMesDashboard = {
  id: string
  numeroPedido: number
  /** Nombre del cliente registrado en public.pedidos.nombre_cliente. */
  nombreCliente: string
  total: number
  saldoPendiente: number
  createdAt: string
}

export type CursorUltimosPedidos = {
  createdAt: string
  id: string
}

export type PaginaUltimosPedidos = {
  pedidos: PedidoMesDashboard[]
  hayMas: boolean
  siguienteCursor: CursorUltimosPedidos | null
}

export type UltimosPedidosDashboardParams = {
  mes: MesDashboard
  filtro: FiltroSaldoDashboard
  cursor: CursorUltimosPedidos | null
}

const MENSAJE_ERROR = 'No se pudieron cargar los datos del dashboard.'
const PEDIDOS_POR_PAGINA = 5

function describeDashboardError(error: PostgrestError): string {
  if (error.code === '42501') {
    return 'No tienes permisos para consultar los datos del dashboard.'
  }

  if (error.code === 'PGRST202') {
    return 'Las funciones del dashboard no están disponibles. Aplica la migración pendiente.'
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

type ObjetoJson = Record<string, unknown>

function esObjeto(valor: unknown): valor is ObjetoJson {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function toNumero(valor: unknown): number {
  const numero = typeof valor === 'number' ? valor : Number(valor)

  return Number.isFinite(numero) ? numero : 0
}

function toNumeroONull(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null

  const numero = typeof valor === 'number' ? valor : Number(valor)

  return Number.isFinite(numero) ? numero : null
}

function toTexto(valor: unknown): string {
  return typeof valor === 'string' ? valor : ''
}

function parseResumenMes(valor: unknown): ResumenMesDashboard | null {
  if (!esObjeto(valor) || typeof valor.mes !== 'string') return null

  return {
    mes: valor.mes,
    pedidos: toNumero(valor.pedidos),
    pagosRecibidos: toNumero(valor.pagosRecibidos),
    gastos: toNumero(valor.gastos),
  }
}

function parsePagoPorCuenta(valor: unknown): CuentaPagoDashboard | null {
  if (!esObjeto(valor) || typeof valor.cuentaBancariaId !== 'string') return null

  return {
    cuentaBancariaId: valor.cuentaBancariaId,
    nombre: toTexto(valor.nombre) || 'Cuenta no disponible',
    monto: toNumero(valor.monto),
  }
}

function parseDashboardResumen(valor: unknown): DashboardResumen {
  if (!esObjeto(valor)) throw new Error(MENSAJE_ERROR)

  const indicadoresRaw = esObjeto(valor.indicadores) ? valor.indicadores : {}
  const cuentasRaw = esObjeto(valor.cuentasPorCobrar) ? valor.cuentasPorCobrar : {}
  const mesesRaw = Array.isArray(valor.meses) ? valor.meses : []
  const pagosPorCuentaRaw = Array.isArray(valor.pagosPorCuenta) ? valor.pagosPorCuenta : []

  return {
    mes: toTexto(valor.mes),
    indicadores: {
      pagosRecibidos: toNumero(indicadoresRaw.pagosRecibidos),
      pedidosCreados: toNumero(indicadoresRaw.pedidosCreados),
      valorPedidos: toNumero(indicadoresRaw.valorPedidos),
      pagosMesAnterior: toNumero(indicadoresRaw.pagosMesAnterior),
      variacionPorcentaje: toNumeroONull(indicadoresRaw.variacionPorcentaje),
    },
    meses: mesesRaw
      .map(parseResumenMes)
      .filter((mes): mes is ResumenMesDashboard => mes !== null),
    cuentasPorCobrar: {
      saldoMesSeleccionado: toNumero(cuentasRaw.saldoMesSeleccionado),
      saldoMesesAnteriores: toNumero(cuentasRaw.saldoMesesAnteriores),
    },
    pagosPorCuenta: pagosPorCuentaRaw
      .map(parsePagoPorCuenta)
      .filter((cuenta): cuenta is CuentaPagoDashboard => cuenta !== null),
  }
}

export async function fetchDashboardResumen(mes: MesDashboard): Promise<DashboardResumen> {
  const { data, error } = await supabase.rpc('dashboard_resumen', { p_mes: mes })

  if (error) throw new Error(describeDashboardError(error))

  return parseDashboardResumen(data)
}

export async function fetchDashboardUltimosPedidos({
  mes,
  filtro,
  cursor,
}: UltimosPedidosDashboardParams): Promise<PaginaUltimosPedidos> {
  const { data, error } = await supabase.rpc('dashboard_ultimos_pedidos', {
    p_mes: mes,
    p_filtro: filtro,
    p_cursor_created_at: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: PEDIDOS_POR_PAGINA,
  })

  if (error) throw new Error(describeDashboardError(error))

  const filas = data ?? []
  const pedidos: PedidoMesDashboard[] = filas.map((fila) => ({
    id: fila.id,
    numeroPedido: Number(fila.numero_pedido),
    nombreCliente: toTexto(fila.nombre_cliente),
    total: toNumero(fila.total),
    saldoPendiente: toNumero(fila.saldo_pendiente),
    createdAt: fila.created_at,
  }))
  const ultimo = pedidos[pedidos.length - 1]
  const hayMas = filas.length > 0 && Boolean(filas[filas.length - 1].hay_mas)

  return {
    pedidos,
    hayMas,
    siguienteCursor:
      hayMas && ultimo
        ? { createdAt: ultimo.createdAt, id: ultimo.id }
        : null,
  }
}

/**
 * Mes más antiguo con actividad (pedidos, pagos de pedidos activos o gastos)
 * para acotar el selector. Los pagos de pedidos inactivos no influyen en el límite.
 */
export async function fetchMesMasAntiguo(): Promise<MesDashboard | null> {
  const [pedidoResult, pagoResult, gastoResult] = await Promise.all([
    supabase
      .from('pedidos')
      .select('created_at')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('pagos')
      .select('fecha_pago, pedidos!inner(activo)')
      .eq('pedidos.activo', true)
      .order('fecha_pago', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('gastos')
      .select('fecha_cargo')
      .order('fecha_cargo', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ])

  if (pedidoResult.error) throw new Error(describeDashboardError(pedidoResult.error))
  if (pagoResult.error) throw new Error(describeDashboardError(pagoResult.error))
  if (gastoResult.error) throw new Error(describeDashboardError(gastoResult.error))

  const meses: MesDashboard[] = []

  if (pedidoResult.data) {
    const mesPedido = getMesSantiago(pedidoResult.data.created_at)
    if (mesPedido) meses.push(mesPedido)
  }

  if (pagoResult.data) {
    const mesPago = pagoResult.data.fecha_pago.slice(0, 7)
    if (mesPago) meses.push(mesPago)
  }

  if (gastoResult.data) {
    const mesGasto = gastoResult.data.fecha_cargo.slice(0, 7)
    if (mesGasto) meses.push(mesGasto)
  }

  if (meses.length === 0) return null

  return meses.reduce((minimo, mes) => (mes < minimo ? mes : minimo))
}

