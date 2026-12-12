import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AuthError, Session } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import { AuthContext, type AuthResult, type AuthStatus } from './auth-context'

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
    () => ({ status, session, signIn, signOut }),
    [status, session, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
