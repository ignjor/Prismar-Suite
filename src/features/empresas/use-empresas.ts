import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createEmpresa,
  deleteEmpresa,
  fetchEmpresas,
  reorderEmpresa,
  updateEmpresa,
  type EmpresaReorderAction,
} from './empresas-api'

/**
 * Las claves incluyen el identificador del usuario para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const empresasKeys = {
  all: (userId: string | undefined) => ['empresas', userId ?? 'sin-sesion'] as const,
}

export function useEmpresasQuery(userId: string | undefined) {
  return useQuery({
    queryKey: empresasKeys.all(userId),
    queryFn: fetchEmpresas,
    enabled: Boolean(userId),
  })
}

function useEmpresasMutation<TVariables>(
  userId: string | undefined,
  mutationFn: (variables: TVariables) => Promise<void>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: empresasKeys.all(userId) }),
  })
}

export function useCreateEmpresa(userId: string | undefined) {
  return useEmpresasMutation(userId, (nombre: string) => createEmpresa(nombre))
}

export function useUpdateEmpresa(userId: string | undefined) {
  return useEmpresasMutation(userId, (variables: { id: string; nombre: string }) =>
    updateEmpresa(variables.id, variables.nombre),
  )
}

export function useDeleteEmpresa(userId: string | undefined) {
  return useEmpresasMutation(userId, (id: string) => deleteEmpresa(id))
}

export function useReorderEmpresa(userId: string | undefined) {
  return useEmpresasMutation(
    userId,
    (variables: { id: string; action: EmpresaReorderAction }) =>
      reorderEmpresa(variables.id, variables.action),
  )
}
