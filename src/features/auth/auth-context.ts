import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export type AuthResult = { error: string | null }

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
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
