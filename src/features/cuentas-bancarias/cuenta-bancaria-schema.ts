import { z } from 'zod'

import { normalizeUppercaseText } from '../../lib/text'
import { isBancoChile, isTipoCuenta } from './cuentas-bancarias-options'

export const CUENTA_BANCARIA_NOMBRE_MAX_LENGTH = 120
export const CUENTA_BANCARIA_NUMERO_MAX_LENGTH = 40
export const CUENTA_BANCARIA_RUT_MAX_LENGTH = 20
export const CUENTA_BANCARIA_TITULAR_MAX_LENGTH = 120
export const CUENTA_BANCARIA_CORREO_MAX_LENGTH = 160

const CORREO_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const cuentaBancariaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre de la cuenta bancaria.')
    .max(
      CUENTA_BANCARIA_NOMBRE_MAX_LENGTH,
      `Usa como máximo ${CUENTA_BANCARIA_NOMBRE_MAX_LENGTH} caracteres.`,
    )
    .transform(normalizeUppercaseText),
  banco: z
    .string()
    .trim()
    .refine((value) => isBancoChile(value), 'Selecciona un banco de la lista.'),
  tipoCuenta: z
    .string()
    .trim()
    .refine((value) => isTipoCuenta(value), 'Selecciona un tipo de cuenta de la lista.'),
  numeroCuenta: z
    .string()
    .trim()
    .min(1, 'Ingresa el número de la cuenta.')
    .max(
      CUENTA_BANCARIA_NUMERO_MAX_LENGTH,
      `Usa como máximo ${CUENTA_BANCARIA_NUMERO_MAX_LENGTH} caracteres.`,
    ),
  rutTitular: z
    .string()
    .trim()
    .min(1, 'Ingresa el RUT del titular.')
    .max(
      CUENTA_BANCARIA_RUT_MAX_LENGTH,
      `Usa como máximo ${CUENTA_BANCARIA_RUT_MAX_LENGTH} caracteres.`,
    ),
  nombreTitular: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre del titular.')
    .max(
      CUENTA_BANCARIA_TITULAR_MAX_LENGTH,
      `Usa como máximo ${CUENTA_BANCARIA_TITULAR_MAX_LENGTH} caracteres.`,
    ),
  correo: z
    .string()
    .trim()
    .max(
      CUENTA_BANCARIA_CORREO_MAX_LENGTH,
      `Usa como máximo ${CUENTA_BANCARIA_CORREO_MAX_LENGTH} caracteres.`,
    )
    .refine(
      (value) => value === '' || CORREO_PATTERN.test(value),
      'Ingresa un correo válido o deja el campo vacío.',
    ),
  activo: z.boolean(),
})

export type CuentaBancariaFormValues = z.infer<typeof cuentaBancariaSchema>
