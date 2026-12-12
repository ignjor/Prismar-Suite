import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import type { AppRole } from '../auth/roles'

export type AdminUser = {
  id: string
  nombre: string
  apellido: string
  email: string
  role: AppRole
}

export type CreateUserInput = {
  nombre: string
  apellido: string
  email: string
  password: string
  role: AppRole
}

export type UpdateUserInput = {
  id: string
  nombre: string
  apellido: string
  email: string
  password?: string
  role: AppRole
}

type ListUsersResponse = { users: AdminUser[] }
type UserResponse = { user: AdminUser }
type DeleteUserResponse = { deletedId: string }
type ErrorBody = { error?: { code?: string; message?: string } }

/**
 * Toda la administración de cuentas pasa por la Edge Function admin-users.
 * El navegador nunca usa una clave privilegiada: la función valida el JWT y el
 * rol del solicitante antes de operar con service_role en el servidor.
 */
async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('admin-users', { body })

  if (error) throw new Error(await describeFunctionError(error))

  if (!data) {
    throw new Error('La función administrativa devolvió una respuesta vacía.')
  }

  return data
}

async function describeFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response
    const body = (await response.json().catch(() => null)) as ErrorBody | null

    if (body?.error?.message) return body.error.message

    if (response.status === 401) {
      return 'Tu sesión expiró. Vuelve a iniciar sesión.'
    }

    if (response.status === 403) {
      return 'No tienes permisos para administrar usuarios.'
    }

    return 'No se pudo completar la operación.'
  }

  if (error instanceof FunctionsFetchError) {
    return 'No se pudo conectar con el servicio de administración de usuarios.'
  }

  return 'No se pudo completar la operación.'
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const response = await invokeAdminUsers<ListUsersResponse>({ action: 'list' })

  return response.users
}

export async function createAdminUser(input: CreateUserInput): Promise<AdminUser> {
  const response = await invokeAdminUsers<UserResponse>({ action: 'create', ...input })

  return response.user
}

export async function updateAdminUser(input: UpdateUserInput): Promise<AdminUser> {
  const response = await invokeAdminUsers<UserResponse>({ action: 'update', ...input })

  return response.user
}

export async function deleteAdminUser(id: string): Promise<string> {
  const response = await invokeAdminUsers<DeleteUserResponse>({ action: 'delete', id })

  return response.deletedId
}
