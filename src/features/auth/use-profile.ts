import { useQuery } from '@tanstack/react-query'

import { fetchCurrentUserProfile } from './profile-api'

/**
 * Clave estable del perfil autenticado. Incluye el UUID para que la caché de una
 * cuenta nunca se muestre a otra y se descarte al cerrar sesión.
 */
export const profileKeys = {
  all: ['current-user-profile'] as const,
  forUser: (userId: string | undefined) =>
    ['current-user-profile', userId ?? 'sin-sesion'] as const,
}

export function useCurrentProfileQuery(userId: string | undefined) {
  return useQuery({
    queryKey: profileKeys.forUser(userId),
    queryFn: () => fetchCurrentUserProfile(userId as string),
    enabled: Boolean(userId),
    staleTime: 30_000,
    // Si el rol o el perfil cambian (o la cuenta se elimina), el cliente debe
    // detectarlo al volver a la pestaña sin esperar a una recarga completa.
    refetchOnWindowFocus: true,
  })
}
