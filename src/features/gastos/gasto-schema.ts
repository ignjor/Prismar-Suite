import { z } from 'zod'

import { isFechaCalendarioValida } from '../pedidos/pago-schema'

/** Pesos chilenos enteros; PostgreSQL usa numeric en el mismo rango que numeric(12,0). */
export const GASTO_MONTO_MAX = 999_999_999_999

/** Longitud máxima del motivo, alineada con PostgreSQL y el formulario. */
export const GASTO_MOTIVO_MAX = 200

export const gastoFormSchema = z.object({
  cuentaBancariaId: z.string().trim(),
  monto: z
    .string()
    .trim()
    .min(1, 'Ingresa el monto del gasto.')
    .regex(/^\d+$/, 'Ingresa solo números enteros, sin puntos ni decimales.')
    .refine((value) => Number(value) > 0, 'El monto debe ser mayor que cero.')
    .refine(
      (value) => Number(value) <= GASTO_MONTO_MAX,
      'El monto supera el máximo permitido.',
    ),
  fechaCargo: z
    .string()
    .trim()
    .min(1, 'Selecciona la fecha del cargo.')
    .refine(isFechaCalendarioValida, 'Selecciona una fecha de cargo válida.'),
  motivo: z
    .string()
    .refine((value) => value.trim().length > 0, 'Ingresa el motivo del gasto.')
    .refine(
      (value) => value.trim().length <= GASTO_MOTIVO_MAX,
      `El motivo admite como máximo ${GASTO_MOTIVO_MAX} caracteres.`,
    )
    .transform((value) => value.trim()),
})

export type GastoFormValues = z.infer<typeof gastoFormSchema>

export type GastoInput = {
  cuentaBancariaId: string | null
  monto: number
  fechaCargo: string
  motivo: string
}
