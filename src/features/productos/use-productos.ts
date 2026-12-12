import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createProducto,
  deleteProducto,
  fetchProductos,
  setProductoActivo,
  updateProducto,
  type ProductoInput,
} from './productos-api'

/**
 * Las claves incluyen el identificador del usuario para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const productosKeys = {
  all: (userId: string | undefined) => ['productos', userId ?? 'sin-sesion'] as const,
}

export function useProductosQuery(userId: string | undefined) {
  return useQuery({
    queryKey: productosKeys.all(userId),
    queryFn: fetchProductos,
    enabled: Boolean(userId),
  })
}

function useProductosMutation<TVariables, TResult>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.all(userId) }),
  })
}

export function useCreateProducto(userId: string | undefined) {
  return useProductosMutation<ProductoInput, string>(userId, createProducto)
}

export function useUpdateProducto(userId: string | undefined) {
  return useProductosMutation<{ id: string; input: ProductoInput }, void>(
    userId,
    (variables) => updateProducto(variables.id, variables.input),
  )
}

export function useSetProductoActivo(userId: string | undefined) {
  return useProductosMutation<{ id: string; activo: boolean }, void>(userId, (variables) =>
    setProductoActivo(variables.id, variables.activo),
  )
}

export function useDeleteProducto(userId: string | undefined) {
  return useProductosMutation<string, void>(userId, deleteProducto)
}
