import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createPedido,
  deletePedido,
  fetchPagosPedido,
  fetchPedidoDetalle,
  fetchPedidos,
  fetchPedidosResumen,
  setPedidoActivo,
  setPedidoEntregado,
  updatePedido,
  updatePedidoPagos,
  type PedidoCategoria,
  type PedidoInput,
  type PedidoPagoInput,
  type PedidosQueryParams,
} from './pedidos-api'

/**
 * Las claves incluyen el usuario y todos los filtros que cambian el resultado.
 * Invalidar la raíz `['pedidos', userId]` refresca listado, contadores, detalle
 * y pagos del pedido.
 */
export const pedidosKeys = {
  all: (userId: string | undefined) => ['pedidos', userId ?? 'sin-sesion'] as const,
  list: (
    userId: string | undefined,
    categoria: PedidoCategoria,
    busqueda: string,
    fechaReferencia: string,
    page: number,
  ) =>
    [
      ...pedidosKeys.all(userId),
      'list',
      categoria,
      busqueda,
      fechaReferencia,
      page,
    ] as const,
  resumen: (userId: string | undefined, fechaReferencia: string) =>
    [...pedidosKeys.all(userId), 'resumen', fechaReferencia] as const,
  detail: (userId: string | undefined, pedidoId: string) =>
    [...pedidosKeys.all(userId), 'detail', pedidoId] as const,
  pagos: (userId: string | undefined, pedidoId: string) =>
    [...pedidosKeys.all(userId), 'pagos', pedidoId] as const,
}

export function usePedidosQuery(userId: string | undefined, params: PedidosQueryParams) {
  return useQuery({
    queryKey: pedidosKeys.list(
      userId,
      params.categoria,
      params.busqueda,
      params.fechaReferencia,
      params.page,
    ),
    queryFn: () => fetchPedidos(params),
    enabled: Boolean(userId) && Boolean(params.fechaReferencia),
  })
}

export function usePedidosResumenQuery(
  userId: string | undefined,
  fechaReferencia: string,
) {
  return useQuery({
    queryKey: pedidosKeys.resumen(userId, fechaReferencia),
    queryFn: () => fetchPedidosResumen(fechaReferencia),
    enabled: Boolean(userId) && Boolean(fechaReferencia),
  })
}

export function usePedidoDetalleQuery(userId: string | undefined, pedidoId: string | null) {
  return useQuery({
    queryKey: pedidosKeys.detail(userId, pedidoId ?? 'sin-pedido'),
    queryFn: () => fetchPedidoDetalle(pedidoId as string),
    enabled: Boolean(userId) && Boolean(pedidoId),
  })
}

export function usePagosPedidoQuery(userId: string | undefined, pedidoId: string | null) {
  return useQuery({
    queryKey: pedidosKeys.pagos(userId, pedidoId ?? 'sin-pedido'),
    queryFn: () => fetchPagosPedido(pedidoId as string),
    enabled: Boolean(userId) && Boolean(pedidoId),
  })
}

function usePedidosMutation<TVariables, TResult>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: pedidosKeys.all(userId) }),
  })
}

export function useCreatePedido(userId: string | undefined) {
  return usePedidosMutation<PedidoInput, string>(userId, createPedido)
}

export function useUpdatePedido(userId: string | undefined) {
  return usePedidosMutation<{ id: string; input: PedidoInput }, void>(
    userId,
    (variables) => updatePedido(variables.id, variables.input),
  )
}

/** Administra solo los pagos del pedido; no edita sus datos generales. */
export function useUpdatePedidoPagos(userId: string | undefined) {
  return usePedidosMutation<
    { id: string; pagos: PedidoPagoInput[]; pagosEliminarIds?: string[] },
    void
  >(userId, (variables) =>
    updatePedidoPagos(variables.id, variables.pagos, variables.pagosEliminarIds ?? []),
  )
}

export function useSetPedidoActivo(userId: string | undefined) {
  return usePedidosMutation<{ id: string; activo: boolean }, void>(userId, (variables) =>
    setPedidoActivo(variables.id, variables.activo),
  )
}

export function useSetPedidoEntregado(userId: string | undefined) {
  return usePedidosMutation<string, void>(userId, setPedidoEntregado)
}

export function useDeletePedido(userId: string | undefined) {
  return usePedidosMutation<string, void>(userId, deletePedido)
}
