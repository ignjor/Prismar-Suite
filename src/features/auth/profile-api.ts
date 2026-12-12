import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import type { AppRole } from './roles'

export type AppProfile = {
  id: string
  role: AppRole
  nombre: string
  apellido: string
  email: string
}

/** Registro tal como lo devuelve la base de datos: el rol aún no está validado. */
export type UserProfileRecord = Omit<AppProfile, 'role'> & { role: string }

const PROFILE_COLUMNS = 'id, role, nombre, apellido, email'

function describeProfileError(error: PostgrestError): string {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'El módulo de perfiles todavía no está disponible en la base de datos.'
  }

  if (error.code === '42501') {
    return 'No se pudo verificar tu perfil de usuario.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return 'No se pudo verificar tu perfil de usuario.'
}

/**
 * Consulta el perfil del usuario autenticado con el cliente normal de Supabase.
 * RLS limita la lectura a su propia fila (Admin puede leer todas, pero aquí solo
 * se pide la propia). Devuelve null si la cuenta no tiene perfil.
 */
export async function fetchCurrentUserProfile(
  userId: string,
): Promise<UserProfileRecord | null> {
  const { data, error } = await supabase
    .from('users')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle()

  if (error) throw new Error(describeProfileError(error))

  return data
}
