import { useQuery } from '@tanstack/react-query'

import { pedidosKeys } from '../pedidos/use-pedidos'
import { fetchDashboardDatos, fetchMesMasAntiguo } from './dashboard-api'
import type { MesDashboard } from './dashboard-utils'

/**
 * Las claves del Dashboard cuelgan de la raíz de Pedidos para que cualquier
 * mutación de pedidos o pagos invalide también sus indicadores. Además se
 * refetchean al entrar al módulo para reflejar cambios de cuentas o de período.
 */
export const dashboardKeys = {
  all: (userId: string | undefined) => [...pedidosKeys.all(userId), 'dashboard'] as const,
  datos: (userId: string | undefined, mes: MesDashboard) =>
    [...dashboardKeys.all(userId), 'datos', mes] as const,
  meses: (userId: string | undefined) => [...dashboardKeys.all(userId), 'meses'] as const,
}

export function useDashboardDatosQuery(userId: string | undefined, mes: MesDashboard) {
  return useQuery({
    queryKey: dashboardKeys.datos(userId, mes),
    queryFn: () => fetchDashboardDatos(mes),
    enabled: Boolean(userId) && Boolean(mes),
    staleTime: 0,
  })
}

export function useDashboardMesesQuery(userId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.meses(userId),
    queryFn: fetchMesMasAntiguo,
    enabled: Boolean(userId),
    staleTime: 0,
  })
}
