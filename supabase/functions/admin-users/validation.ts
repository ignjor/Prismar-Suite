// Validación estricta de las operaciones de administración de usuarios.

import { z } from 'npm:zod@4.6.7'

import { AdminUsersError } from './http.ts'

export const APP_ROLES = ['admin', 'manager', 'user'] as const
export type AppRole = (typeof APP_ROLES)[number]

const nombreSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el nombre del usuario.')
  .max(80, 'El nombre admite como máximo 80 caracteres.')

const apellidoSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el apellido del usuario.')
  .max(80, 'El apellido admite como máximo 80 caracteres.')

const emailSchema = z
  .string()
  .trim()
  .min(3, 'Ingresa el correo electrónico.')
  .max(254, 'El correo electrónico es demasiado largo.')
  .email('Ingresa un correo electrónico válido.')

const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(72, 'La contraseña admite como máximo 72 caracteres.')

const roleSchema = z.enum(APP_ROLES, 'Selecciona un rol válido.')

const idSchema = z.string().uuid('El identificador del usuario no es válido.')

export const listUsersSchema = z.object({}).strict()

export const createUserSchema = z
  .object({
    nombre: nombreSchema,
    apellido: apellidoSchema,
    email: emailSchema,
    password: passwordSchema,
    role: roleSchema,
  })
  .strict()

export const updateUserSchema = z
  .object({
    id: idSchema,
    nombre: nombreSchema.optional(),
    apellido: apellidoSchema.optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    role: roleSchema.optional(),
  })
  .strict()

export const deleteUserSchema = z.object({ id: idSchema }).strict()

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Valida y devuelve los datos o lanza un error 400 con un mensaje seguro. */
export function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)

  if (result.success) return result.data

  const issue = result.error.issues[0]
  const message =
    issue?.code === 'unrecognized_keys'
      ? 'La solicitud contiene campos no permitidos.'
      : (issue?.message ?? 'Los datos enviados no son válidos.')

  throw new AdminUsersError(400, 'invalid_payload', message)
}
