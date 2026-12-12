import { z } from 'zod'

import { normalizeUppercaseText } from '../../lib/text'

/** Límite de la interfaz; la base de datos mantiene la unicidad y los datos obligatorios. */
export const TALLA_NOMBRE_MAX_LENGTH = 40

export const tallaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre de la talla.')
    .max(TALLA_NOMBRE_MAX_LENGTH, `Usa como máximo ${TALLA_NOMBRE_MAX_LENGTH} caracteres.`)
    .transform(normalizeUppercaseText),
})

export type TallaFormValues = z.infer<typeof tallaSchema>
