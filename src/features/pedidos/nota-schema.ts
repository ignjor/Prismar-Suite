import { z } from 'zod'

export const NOTA_TITULO_MAX_LENGTH = 100
export const NOTA_TEXTO_MAX_LENGTH = 1000
export const NOTAS_POR_PEDIDO_MAX = 10

export const notaSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(1, 'Ingresa el título de la nota.')
    .max(
      NOTA_TITULO_MAX_LENGTH,
      `El título admite como máximo ${NOTA_TITULO_MAX_LENGTH} caracteres.`,
    ),
  texto: z
    .string()
    .trim()
    .min(1, 'Ingresa el contenido de la nota.')
    .max(
      NOTA_TEXTO_MAX_LENGTH,
      `El contenido admite como máximo ${NOTA_TEXTO_MAX_LENGTH} caracteres.`,
    ),
})

export type NotaFormValues = z.infer<typeof notaSchema>
