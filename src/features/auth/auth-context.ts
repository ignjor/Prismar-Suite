import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'

import type { AppProfile } from './profile-api'
import type { AppRole } from './roles'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

/**
 * Estado del perfil de autorización:
 * - idle: no hay sesión.
 * - loading: sesión presente, perfil todavía sin verificar.
 * - ready: perfil válido con rol admitido.
 * - missing: la cuenta no tiene perfil en public.users.
 * - invalid: el perfil tiene un rol no admitido.
 * - error: no se pudo consultar el perfil.
 */
export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'invalid' | 'error'

export type AuthResult = { error: string | null }

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  profile: AppProfile | null
  profileStatus: ProfileStatus
  profileError: string | null
  role: AppRole | null
  refreshProfile: () => Promise<void>
  signIn: (email: string, password: string) => Promise<AuthResult>
  signOut: () => Promise<AuthResult>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)

  if (!value) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.')
  }

  return value
}

