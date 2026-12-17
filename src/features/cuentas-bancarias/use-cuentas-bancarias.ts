import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { dashboardKeys } from '../dashboard/use-dashboard'
import {
  createCuentaBancaria,
  deleteCuentaBancaria,
  fetchCuentasBancarias,
  fetchCuentasConPagos,
  reorderCuentaBancaria,
  updateCuentaBancaria,
  type CuentaBancariaInput,
  type CuentaBancariaReorderAction,
} from './cuentas-bancarias-api'

/**
 * Las claves incluyen el identificador del usuario para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const cuentasBancariasKeys = {
  all: (userId: string | undefined) =>
    ['cuentas-bancarias', userId ?? 'sin-sesion'] as const,
  conPagos: (userId: string | undefined) =>
    [...cuentasBancariasKeys.all(userId), 'con-pagos'] as const,
}

export function useCuentasBancariasQuery(userId: string | undefined) {
  return useQuery({
    queryKey: cuentasBancariasKeys.all(userId),
    queryFn: fetchCuentasBancarias,
    enabled: Boolean(userId),
  })
}

export function useCuentasConPagosQuery(userId: string | undefined) {
  return useQuery({
    queryKey: cuentasBancariasKeys.conPagos(userId),
    queryFn: fetchCuentasConPagos,
    enabled: Boolean(userId),
  })
}

function useCuentasBancariasMutation<TVariables>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<void>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cuentasBancariasKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.resumenRoot(userId) }),
      ])
    },
  })
}

export function useCreateCuentaBancaria(userId: string | undefined) {
  return useCuentasBancariasMutation(userId, (input: CuentaBancariaInput) =>
    createCuentaBancaria(input),
  )
}

export function useUpdateCuentaBancaria(userId: string | undefined) {
  return useCuentasBancariasMutation(
    userId,
    (variables: { id: string; input: CuentaBancariaInput }) =>
      updateCuentaBancaria(variables.id, variables.input),
  )
}

export function useDeleteCuentaBancaria(userId: string | undefined) {
  return useCuentasBancariasMutation(userId, (id: string) => deleteCuentaBancaria(id))
}

export function useReorderCuentaBancaria(userId: string | undefined) {
  return useCuentasBancariasMutation(
    userId,
    (variables: { id: string; action: CuentaBancariaReorderAction }) =>
      reorderCuentaBancaria(variables.id, variables.action),
  )
}
