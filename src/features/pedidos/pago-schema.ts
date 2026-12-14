import { isValid, parseISO } from 'date-fns'
import { z } from 'zod'

/** Pesos chilenos enteros; PostgreSQL usa numeric(12,0). */
export const PAGO_MONTO_MAX = 999_999_999_999

/** Fecha calendario YYYY-MM-DD realmente válida (sin hora ni zona horaria). */
export function isFechaCalendarioValida(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  return isValid(parseISO(value))
}

export const pagoFormSchema = z.object({
  cuentaBancariaId: z.string().trim().min(1, 'Selecciona una cuenta bancaria.'),
  monto: z
    .string()
    .trim()
    .min(1, 'Ingresa el monto del pago.')
    .regex(/^\d+$/, 'Ingresa solo números enteros, sin puntos ni decimales.')
    .refine((value) => Number(value) > 0, 'El monto debe ser mayor que cero.')
    .refine(
      (value) => Number(value) <= PAGO_MONTO_MAX,
      'El monto supera el máximo permitido.',
    ),
  fechaPago: z
    .string()
    .trim()
    .min(1, 'Selecciona la fecha del pago.')
    .refine(isFechaCalendarioValida, 'Selecciona una fecha de pago válida.'),
})

export type PagoFormValues = z.infer<typeof pagoFormSchema>
