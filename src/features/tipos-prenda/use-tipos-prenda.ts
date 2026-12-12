import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createTipoPrenda,
  deleteTipoPrenda,
  fetchTiposPrenda,
  reorderTipoPrenda,
  updateTipoPrenda,
  type TipoPrendaInput,
  type TipoPrendaReorderAction,
} from './tipos-prenda-api'

/**
 * Las claves incluyen el identificador del usuario para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const tiposPrendaKeys = {
  all: (userId: string | undefined) => ['tipos-prenda', userId ?? 'sin-sesion'] as const,
}

export function useTiposPrendaQuery(userId: string | undefined) {
  return useQuery({
    queryKey: tiposPrendaKeys.all(userId),
    queryFn: fetchTiposPrenda,
    enabled: Boolean(userId),
  })
}

function useTiposPrendaMutation<TVariables>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<void>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tiposPrendaKeys.all(userId) }),
  })
}

export function useCreateTipoPrenda(userId: string | undefined) {
  return useTiposPrendaMutation(userId, (input: TipoPrendaInput) => createTipoPrenda(input))
}

export function useUpdateTipoPrenda(userId: string | undefined) {
  return useTiposPrendaMutation(
    userId,
    (variables: { id: string } & TipoPrendaInput) =>
      updateTipoPrenda(variables.id, { nombre: variables.nombre, medidas: variables.medidas }),
  )
}

export function useDeleteTipoPrenda(userId: string | undefined) {
  return useTiposPrendaMutation(userId, (id: string) => deleteTipoPrenda(id))
}

export function useReorderTipoPrenda(userId: string | undefined) {
  return useTiposPrendaMutation(
    userId,
    (variables: { id: string; action: TipoPrendaReorderAction }) =>
      reorderTipoPrenda(variables.id, variables.action),
  )
}
