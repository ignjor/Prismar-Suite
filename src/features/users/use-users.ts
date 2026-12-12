import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { profileKeys } from '../auth/use-profile'
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUsers,
  updateAdminUser,
  type CreateUserInput,
  type UpdateUserInput,
} from './users-api'

/** La lista de usuarios solo se consulta mediante la Edge Function de Admin. */
export const usersKeys = {
  all: ['admin-users'] as const,
}

export function useUsersQuery(enabled: boolean) {
  return useQuery({
    queryKey: usersKeys.all,
    queryFn: fetchAdminUsers,
    enabled,
    staleTime: 30_000,
  })
}

export function useCreateUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateUserInput) => createAdminUser(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),
  })
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: UpdateUserInput) => updateAdminUser(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: usersKeys.all })
      // El perfil afectado puede ser el del propio Admin (nombre o correo).
      void queryClient.invalidateQueries({ queryKey: profileKeys.all })
    },
  })
}

export function useDeleteUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => deleteAdminUser(id),
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Awaited<ReturnType<typeof fetchAdminUsers>> | undefined>(
        usersKeys.all,
        (users) => users?.filter((user) => user.id !== deletedId),
      )
      void queryClient.invalidateQueries({ queryKey: usersKeys.all })
    },
  })
}
