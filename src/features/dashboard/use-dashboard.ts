import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { pedidosKeys } from '../pedidos/use-pedidos'
import {
  fetchDashboardResumen,
  fetchDashboardUltimosPedidos,
  fetchMesMasAntiguo,
  type CursorUltimosPedidos,
  type FiltroSaldoDashboard,
} from './dashboard-api'
import type { MesDashboard } from './dashboard-utils'

/** Caché del Dashboard: evita solicitudes repetidas al volver o cambiar de sección. */
export const DASHBOARD_STALE_TIME = 5 * 60 * 1000

/**
 * Las claves del resumen cuelgan de la raíz de Pedidos para que cualquier
 * mutación de pedidos o pagos invalide también los indicadores y el historial.
 * Cada clave incluye usuario, mes y filtro cuando corresponde.
 */
export const dashboardKeys = {
  all: (userId: string | undefined) => [...pedidosKeys.all(userId), 'dashboard'] as const,
  resumenRoot: (userId: string | undefined) => [...dashboardKeys.all(userId), 'resumen'] as const,
  resumen: (userId: string | undefined, mes: MesDashboard) =>
    [...dashboardKeys.resumenRoot(userId), mes] as const,
  ultimosRoot: (userId: string | undefined) => [...dashboardKeys.all(userId), 'ultimos'] as const,
  ultimos: (userId: string | undefined, mes: MesDashboard, filtro: FiltroSaldoDashboard) =>
    [...dashboardKeys.ultimosRoot(userId), mes, filtro] as const,
  meses: (userId: string | undefined) => [...dashboardKeys.all(userId), 'meses'] as const,
}

export function useDashboardResumenQuery(userId: string | undefined, mes: MesDashboard) {
  return useQuery({
    queryKey: dashboardKeys.resumen(userId, mes),
    queryFn: () => fetchDashboardResumen(mes),
    enabled: Boolean(userId) && Boolean(mes),
    staleTime: DASHBOARD_STALE_TIME,
  })
}

export function useDashboardUltimosPedidosQuery(
  userId: string | undefined,
  mes: MesDashboard,
  filtro: FiltroSaldoDashboard,
) {
  return useInfiniteQuery({
    queryKey: dashboardKeys.ultimos(userId, mes, filtro),
    queryFn: ({ pageParam }) =>
      fetchDashboardUltimosPedidos({ mes, filtro, cursor: pageParam }),
    initialPageParam: null as CursorUltimosPedidos | null,
    getNextPageParam: (ultimaPagina) =>
      ultimaPagina.hayMas && ultimaPagina.siguienteCursor
        ? ultimaPagina.siguienteCursor
        : undefined,
    enabled: Boolean(userId) && Boolean(mes),
    staleTime: DASHBOARD_STALE_TIME,
  })
}

export function useDashboardMesesQuery(userId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.meses(userId),
    queryFn: fetchMesMasAntiguo,
    enabled: Boolean(userId),
    staleTime: DASHBOARD_STALE_TIME,
  })
}
