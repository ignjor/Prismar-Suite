import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createNotaPedido,
  deleteNotaPedido,
  fetchNotasPedido,
  updateNotaPedido,
} from './notas-api'

/**
 * Clave acotada a las notas de un pedido concreto. Las mutaciones invalidan
 * solo esta clave y no refrescan listados, pagos ni catálogos del pedido.
 */
export const notasKeys = {
  list: (userId: string | undefined, pedidoId: string) =>
    ['notas', userId ?? 'sin-sesion', pedidoId] as const,
}

export function useNotasPedidoQuery(userId: string | undefined, pedidoId: string | null) {
  return useQuery({
    queryKey: notasKeys.list(userId, pedidoId ?? 'sin-pedido'),
    queryFn: () => fetchNotasPedido(pedidoId as string),
    enabled: Boolean(userId) && Boolean(pedidoId),
  })
}

type ConPedido = { pedidoId: string }

function useNotasMutation<TVariables extends ConPedido, TResult>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: (_data, variables) =>
      queryClient.invalidateQueries({
        queryKey: notasKeys.list(userId, variables.pedidoId),
      }),
  })
}

export function useCreateNota(userId: string | undefined) {
  return useNotasMutation<ConPedido & { titulo: string; texto: string }, string>(
    userId,
    (variables) => createNotaPedido(variables.pedidoId, variables),
  )
}

export function useUpdateNota(userId: string | undefined) {
  return useNotasMutation<
    ConPedido & { notaId: string; titulo: string; texto: string },
    void
  >(userId, (variables) =>
    updateNotaPedido(variables.pedidoId, variables.notaId, variables),
  )
}

export function useDeleteNota(userId: string | undefined) {
  return useNotasMutation<ConPedido & { notaId: string }, void>(userId, (variables) =>
    deleteNotaPedido(variables.pedidoId, variables.notaId),
  )
}
