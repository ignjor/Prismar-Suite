import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createTalla,
  deleteTalla,
  fetchTallas,
  reorderTalla,
  updateTalla,
  type TallaReorderAction,
} from './tallas-api'

/**
 * Las claves incluyen el identificador del usuario para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const tallasKeys = {
  all: (userId: string | undefined) => ['tallas', userId ?? 'sin-sesion'] as const,
}

export function useTallasQuery(userId: string | undefined) {
  return useQuery({
    queryKey: tallasKeys.all(userId),
    queryFn: fetchTallas,
    enabled: Boolean(userId),
  })
}

function useTallasMutation<TVariables>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<void>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tallasKeys.all(userId) }),
  })
}

export function useCreateTalla(userId: string | undefined) {
  return useTallasMutation(userId, (nombre: string) => createTalla(nombre))
}

export function useUpdateTalla(userId: string | undefined) {
  return useTallasMutation(userId, (variables: { id: string; nombre: string }) =>
    updateTalla(variables.id, variables.nombre),
  )
}

export function useDeleteTalla(userId: string | undefined) {
  return useTallasMutation(userId, (id: string) => deleteTalla(id))
}

export function useReorderTalla(userId: string | undefined) {
  return useTallasMutation(
    userId,
    (variables: { id: string; action: TallaReorderAction }) =>
      reorderTalla(variables.id, variables.action),
  )
}
