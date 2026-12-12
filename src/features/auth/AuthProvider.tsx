import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AuthError, Session } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import {
  AuthContext,
  type AuthResult,
  type AuthStatus,
  type ProfileStatus,
} from './auth-context'
import type { AppProfile } from './profile-api'
import { isAppRole } from './roles'
import { profileKeys, useCurrentProfileQuery } from './use-profile'

function describeAuthError(error: AuthError): string {
  if (error.status === 0 || error.name === 'AuthRetryableFetchError') {
    return 'No se pudo conectar con el servicio de autenticación.'
  }

  if (error.code === 'invalid_credentials') {
    return 'El correo o la contraseña no son correctos.'
  }

  if (error.code === 'email_not_confirmed') {
    return 'Debes confirmar tu correo antes de ingresar.'
  }

  if (error.code === 'user_banned') {
    return 'Esta cuenta está deshabilitada.'
  }

  if (error.status === 429) {
    return 'Demasiados intentos. Espera unos minutos e inténtalo nuevamente.'
  }

  return 'No se pudo iniciar sesión. Verifica tus credenciales.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const lastUserIdRef = useRef<string | null>(null)

  useEffect(() => {
    let active = true

    // Supabase mantiene la sesión en el almacenamiento local y avisa de cada cambio.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return

      setSession(nextSession)
      setStatus(nextSession ? 'authenticated' : 'anonymous')

      if (!nextSession) {
        queryClient.clear()
      }
    })

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return

      const currentSession = error ? null : data.session

      setSession(currentSession)
      setStatus(currentSession ? 'authenticated' : 'anonymous')
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [queryClient])

  // Al cambiar de cuenta se descarta toda la caché privada del usuario anterior.
  useEffect(() => {
    const nextUserId = session?.user.id ?? null
    const previousUserId = lastUserIdRef.current

    lastUserIdRef.current = nextUserId

    if (previousUserId && previousUserId !== nextUserId) {
      queryClient.clear()
    }
  }, [session, queryClient])

  const profileQuery = useCurrentProfileQuery(session?.user.id)
  const profileRecord = profileQuery.data ?? null
  const hasInvalidRole = profileRecord !== null && !isAppRole(profileRecord.role)

  const profile = useMemo<AppProfile | null>(() => {
    if (!profileRecord || !isAppRole(profileRecord.role)) return null

    return {
      id: profileRecord.id,
      role: profileRecord.role,
      nombre: profileRecord.nombre,
      apellido: profileRecord.apellido,
      email: profileRecord.email,
    }
  }, [profileRecord])

  const profileStatus = useMemo<ProfileStatus>(() => {
    if (!session) return 'idle'
    if (profileQuery.isPending) return 'loading'
    if (profileQuery.isError) return 'error'
    if (hasInvalidRole) return 'invalid'
    if (!profileRecord) return 'missing'
    return 'ready'
  }, [session, profileQuery.isPending, profileQuery.isError, hasInvalidRole, profileRecord])

  const profileError = profileQuery.isError
    ? profileQuery.error instanceof Error && profileQuery.error.message
      ? profileQuery.error.message
      : 'No se pudo verificar tu perfil de usuario.'
    : null

  const refreshProfile = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: profileKeys.all })
  }, [queryClient])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      return { error: error ? describeAuthError(error) : null }
    } catch {
      return { error: 'No se pudo conectar con el servicio de autenticación.' }
    }
  }, [])

  const signOut = useCallback(async (): Promise<AuthResult> => {
    try {
      const { error } = await supabase.auth.signOut()

      if (error) {
        return { error: 'No se pudo cerrar la sesión. Inténtalo nuevamente.' }
      }

      queryClient.clear()

      return { error: null }
    } catch {
      return { error: 'No se pudo conectar con el servicio de autenticación.' }
    }
  }, [queryClient])

  const value = useMemo(
    () => ({
      status,
      session,
      profile,
      profileStatus,
      profileError,
      role: profileStatus === 'ready' ? (profile?.role ?? null) : null,
      refreshProfile,
      signIn,
      signOut,
    }),
    [
      status,
      session,
      profile,
      profileStatus,
      profileError,
      refreshProfile,
      signIn,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

