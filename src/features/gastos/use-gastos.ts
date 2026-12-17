import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import type { MesDashboard } from '../dashboard/dashboard-utils'
import { DASHBOARD_STALE_TIME, dashboardKeys } from '../dashboard/use-dashboard'
import type { GastoInput } from './gasto-schema'
import {
  createGasto,
  deleteGasto,
  fetchGastosMesDashboard,
  updateGasto,
  type CursorGastos,
} from './gastos-api'

/**
 * Claves del dominio Gastos. La tabla del Dashboard incluye usuario y mes;
 * el resumen financiero se invalida por separado porque los gastos afectan el
 * gráfico y el tooltip, pero no pedidos, pagos ni cuentas por cobrar.
 */
export const gastosKeys = {
  all: (userId: string | undefined) => ['gastos', userId ?? 'sin-sesion'] as const,
  dashboardMes: (userId: string | undefined, mes: MesDashboard) =>
    [...gastosKeys.all(userId), 'dashboard', mes] as const,
}

export function useGastosDashboardMesQuery(
  userId: string | undefined,
  mes: MesDashboard,
) {
  return useInfiniteQuery({
    queryKey: gastosKeys.dashboardMes(userId, mes),
    queryFn: ({ pageParam }) => fetchGastosMesDashboard({ mes, cursor: pageParam }),
    initialPageParam: null as CursorGastos | null,
    getNextPageParam: (ultimaPagina) =>
      ultimaPagina.hayMas && ultimaPagina.siguienteCursor
        ? ultimaPagina.siguienteCursor
        : undefined,
    enabled: Boolean(userId) && Boolean(mes),
    staleTime: DASHBOARD_STALE_TIME,
  })
}

function useGastosMutation<TVariables>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<void>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: gastosKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.resumenRoot(userId) }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.meses(userId) }),
      ])
    },
  })
}

export function useCreateGasto(userId: string | undefined) {
  return useGastosMutation<GastoInput>(userId, createGasto)
}

export function useUpdateGasto(userId: string | undefined) {
  return useGastosMutation<{ id: string; input: GastoInput }>(userId, (variables) =>
    updateGasto(variables.id, variables.input),
  )
}

export function useDeleteGasto(userId: string | undefined) {
  return useGastosMutation<string>(userId, deleteGasto)
}
