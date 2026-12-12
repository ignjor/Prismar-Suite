// Operaciones privilegiadas de administración de cuentas.
// Este módulo solo se ejecuta con el cliente service_role dentro de la Edge
// Function. Nunca se importa desde el frontend.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

import { AdminUsersError, mapAuthError } from './http.ts'
import {
  createUserSchema,
  deleteUserSchema,
  listUsersSchema,
  normalizeEmail,
  parseOrThrow,
  updateUserSchema,
  type AppRole,
} from './validation.ts'

const PROFILE_COLUMNS = 'id, role, nombre, apellido, email'

export type UserProfile = {
  id: string
  role: AppRole
  nombre: string
  apellido: string
  email: string
}

type ProfileError = { code?: string; message?: string }

function mapProfileError(error: ProfileError): AdminUsersError {
  if (error.code === '23505') {
    return new AdminUsersError(
      409,
      'email_taken',
      'Ya existe un usuario con ese correo electrónico.',
    )
  }

  if (error.code === '23514') {
    return error.message?.includes('último administrador')
      ? new AdminUsersError(
          409,
          'last_admin',
          'No se puede degradar al último administrador.',
        )
      : new AdminUsersError(
          422,
          'invalid_profile',
          'Los datos del perfil no son válidos.',
        )
  }

  if (error.code === '23503') {
    return new AdminUsersError(
      409,
      'profile_conflict',
      'El usuario tiene registros asociados que impiden la operación.',
    )
  }

  if (error.code === '42501') {
    return new AdminUsersError(
      403,
      'forbidden',
      'No tienes permisos para administrar usuarios.',
    )
  }

  return new AdminUsersError(
    500,
    'profile_error',
    'No se pudo completar la operación sobre el perfil del usuario.',
  )
}

async function findProfileById(
  adminClient: SupabaseClient,
  id: string,
): Promise<UserProfile | null> {
  const { data, error } = await adminClient
    .from('users')
    .select(PROFILE_COLUMNS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw mapProfileError(error)

  return (data as UserProfile | null) ?? null
}

async function findProfileByEmail(
  adminClient: SupabaseClient,
  email: string,
): Promise<UserProfile | null> {
  const { data, error } = await adminClient
    .from('users')
    .select(PROFILE_COLUMNS)
    .eq('email', email)
    .maybeSingle()

  if (error) throw mapProfileError(error)

  return (data as UserProfile | null) ?? null
}

/** Lista los perfiles. La interfaz no necesita datos de auth.users. */
export async function listUsers(adminClient: SupabaseClient, input: unknown = {}) {
  parseOrThrow(listUsersSchema, input)

  const { data, error } = await adminClient
    .from('users')
    .select(PROFILE_COLUMNS)
    .order('apellido', { ascending: true })
    .order('nombre', { ascending: true })

  if (error) throw mapProfileError(error)

  return { users: (data as UserProfile[] | null) ?? [] }
}

/**
 * Crea la cuenta en Supabase Auth y su perfil.
 *
 * Confirmación de correo: el administrador verifica previamente que la dirección
 * pertenece al usuario; por eso se usa `email_confirm: true` en el
 * aprovisionamiento. No se modifica la configuración global de confirmaciones
 * del proyecto.
 */
export async function createUser(adminClient: SupabaseClient, input: unknown) {
  const payload = parseOrThrow(createUserSchema, input)
  const email = normalizeEmail(payload.email)

  const existing = await findProfileByEmail(adminClient, email)

  if (existing) {
    throw new AdminUsersError(
      409,
      'email_taken',
      'Ya existe un usuario con ese correo electrónico.',
    )
  }

  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password: payload.password,
    email_confirm: true,
  })

  if (authError || !authData.user) throw mapAuthError(authError)

  const userId = authData.user.id

  const { data: profile, error: profileError } = await adminClient
    .from('users')
    .insert({
      id: userId,
      role: payload.role,
      nombre: payload.nombre,
      apellido: payload.apellido,
      email,
    })
    .select(PROFILE_COLUMNS)
    .single()

  if (profileError || !profile) {
    // Compensación: si el perfil no se creó, no se deja una cuenta Auth huérfana.
    const { error: rollbackError } = await adminClient.auth.admin.deleteUser(userId)

    if (rollbackError) {
      throw new AdminUsersError(
        500,
        'partial_creation',
        'La cuenta se creó en Supabase Auth, pero no se pudo crear su perfil ni revertir la cuenta. Revisa la cuenta antes de reintentar.',
      )
    }

    throw new AdminUsersError(
      500,
      'profile_creation_failed',
      'No se pudo crear el perfil del usuario. La cuenta de acceso se revirtió.',
    )
  }

  return { user: profile as UserProfile }
}

/** Actualiza perfil y, opcionalmente, email o contraseña en Supabase Auth. */
export async function updateUser(
  adminClient: SupabaseClient,
  callerId: string,
  input: unknown,
) {
  const payload = parseOrThrow(updateUserSchema, input)
  const target = await findProfileById(adminClient, payload.id)

  if (!target) {
    throw new AdminUsersError(404, 'user_not_found', 'El usuario ya no existe.')
  }

  const role = payload.role ?? target.role

  // Evita que un Admin se quite a sí mismo el acceso mientras tiene sesión.
  if (role !== target.role && target.id === callerId) {
    throw new AdminUsersError(
      403,
      'self_role_change',
      'No puedes cambiar tu propio rol.',
    )
  }

  const email = payload.email ? normalizeEmail(payload.email) : target.email
  const emailChanged = email !== target.email
  const password = payload.password

  if (emailChanged) {
    const duplicate = await findProfileByEmail(adminClient, email)

    if (duplicate && duplicate.id !== target.id) {
      throw new AdminUsersError(
        409,
        'email_taken',
        'Ya existe un usuario con ese correo electrónico.',
      )
    }
  }

  if (emailChanged || password) {
    const { error: authError } = await adminClient.auth.admin.updateUserById(target.id, {
      ...(emailChanged ? { email, email_confirm: true } : {}),
      ...(password ? { password } : {}),
    })

    if (authError) throw mapAuthError(authError)
  }

  const { data: profile, error: profileError } = await adminClient
    .from('users')
    .update({
      nombre: payload.nombre ?? target.nombre,
      apellido: payload.apellido ?? target.apellido,
      email,
      role,
    })
    .eq('id', target.id)
    .select(PROFILE_COLUMNS)
    .single()

  if (profileError || !profile) {
    // Compensación explícita del correo, que es el único dato reversible.
    // La contraseña no se almacena, por lo que no puede revertirse.
    if (emailChanged) {
      const { error: revertError } = await adminClient.auth.admin.updateUserById(
        target.id,
        { email: target.email, email_confirm: true },
      )

      if (revertError) {
        throw new AdminUsersError(
          500,
          'partial_update',
          'El correo se actualizó en Supabase Auth pero no en el perfil, y la reversión falló. Requiere reconciliación manual.',
        )
      }

      throw new AdminUsersError(
        500,
        'partial_update',
        password
          ? 'La contraseña se actualizó, pero el perfil no. El correo se revirtió; revisa los datos del usuario.'
          : 'No se pudo actualizar el perfil. El correo se revirtió.',
      )
    }

    if (password) {
      throw new AdminUsersError(
        500,
        'partial_update',
        'La contraseña se actualizó, pero no se pudo actualizar el perfil del usuario.',
      )
    }

    throw mapProfileError(profileError ?? {})
  }

  return { user: profile as UserProfile }
}

/**
 * Elimina la cuenta de Supabase Auth. La FK de public.users la elimina en
 * cascada; no se borran registros empresariales porque no hay FK en cascada
 * desde esas tablas.
 */
export async function deleteUser(
  adminClient: SupabaseClient,
  callerId: string,
  input: unknown,
) {
  const payload = parseOrThrow(deleteUserSchema, input)

  if (payload.id === callerId) {
    throw new AdminUsersError(403, 'self_delete', 'No puedes eliminar tu propia cuenta.')
  }

  const target = await findProfileById(adminClient, payload.id)

  if (!target) {
    throw new AdminUsersError(404, 'user_not_found', 'El usuario ya no existe.')
  }

  if (target.role === 'admin') {
    const { count, error } = await adminClient
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin')

    if (error) throw mapProfileError(error)

    if ((count ?? 0) <= 1) {
      throw new AdminUsersError(
        409,
        'last_admin',
        'No se puede eliminar al último administrador.',
      )
    }
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(target.id)

  if (deleteError) {
    if (deleteError.status === 404) {
      throw new AdminUsersError(404, 'user_not_found', 'El usuario ya no existe.')
    }

    // El trigger enforce_last_admin o una FK restrictiva abortan la eliminación.
    throw new AdminUsersError(
      409,
      'delete_conflict',
      'No se pudo eliminar la cuenta. Puede ser el último administrador o tener registros asociados.',
    )
  }

  return { deletedId: target.id }
}
