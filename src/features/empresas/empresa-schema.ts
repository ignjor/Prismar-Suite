import { z } from 'zod'

import { normalizeUppercaseText } from '../../lib/text'

/** Límite de la interfaz; PostgreSQL vuelve a validar longitud y normalización. */
export const EMPRESA_NOMBRE_MAX_LENGTH = 120

export const empresaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre de la empresa.')
    .max(EMPRESA_NOMBRE_MAX_LENGTH, `Usa como máximo ${EMPRESA_NOMBRE_MAX_LENGTH} caracteres.`)
    .transform(normalizeUppercaseText),
})

export type EmpresaFormValues = z.infer<typeof empresaSchema>
