import { z } from 'zod'

import { APP_ROLES } from '../auth/roles'

export const USER_NAME_MAX_LENGTH = 80
export const USER_EMAIL_MAX_LENGTH = 254
export const USER_PASSWORD_MIN_LENGTH = 8
export const USER_PASSWORD_MAX_LENGTH = 72

const nombreSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el nombre del usuario.')
  .max(USER_NAME_MAX_LENGTH, `Usa como máximo ${USER_NAME_MAX_LENGTH} caracteres.`)

const apellidoSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el apellido del usuario.')
  .max(USER_NAME_MAX_LENGTH, `Usa como máximo ${USER_NAME_MAX_LENGTH} caracteres.`)

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el correo electrónico.')
  .max(USER_EMAIL_MAX_LENGTH, `Usa como máximo ${USER_EMAIL_MAX_LENGTH} caracteres.`)
  .email('Ingresa un correo electrónico válido.')

const passwordSchema = z
  .string()
  .min(
    USER_PASSWORD_MIN_LENGTH,
    `La contraseña debe tener al menos ${USER_PASSWORD_MIN_LENGTH} caracteres.`,
  )
  .max(
    USER_PASSWORD_MAX_LENGTH,
    `La contraseña admite como máximo ${USER_PASSWORD_MAX_LENGTH} caracteres.`,
  )

const roleSchema = z.enum(APP_ROLES, { error: 'Selecciona un rol válido.' })

export const createUserSchema = z.object({
  nombre: nombreSchema,
  apellido: apellidoSchema,
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema,
})

export const editUserSchema = z.object({
  nombre: nombreSchema,
  apellido: apellidoSchema,
  email: emailSchema,
  password: z.union([z.literal(''), passwordSchema]),
  role: roleSchema,
})

export type UserFormValues = z.infer<typeof createUserSchema>
