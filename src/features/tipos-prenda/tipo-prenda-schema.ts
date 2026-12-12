import { z } from 'zod'

import { normalizeUppercaseText } from '../../lib/text'

/** Límites de la interfaz; PostgreSQL vuelve a validar longitud y normalización. */
export const TIPO_PRENDA_NOMBRE_MAX_LENGTH = 80
export const MEDIDA_NOMBRE_MAX_LENGTH = 60
/** Máximo de medidas por tipo de prenda; PostgreSQL lo garantiza con un CHECK. */
export const TIPO_PRENDA_MEDIDAS_MAX = 10

const medidaFormSchema = z.object({
  nombre: z
    .string()
    .trim()
    .max(MEDIDA_NOMBRE_MAX_LENGTH, `Usa como máximo ${MEDIDA_NOMBRE_MAX_LENGTH} caracteres.`)
    .transform(normalizeUppercaseText),
})

/**
 * Valida el formulario completo. Las medidas se guardan como nombres
 * UPPERCASE, sin espacios externos, sin vacíos, sin duplicados y con un máximo
 * de 10 elementos. El array vacío es válido: el tipo de prenda no requiere
 * medidas.
 */
export const tipoPrendaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre del tipo de prenda.')
    .max(
      TIPO_PRENDA_NOMBRE_MAX_LENGTH,
      `Usa como máximo ${TIPO_PRENDA_NOMBRE_MAX_LENGTH} caracteres.`,
    )
    .transform(normalizeUppercaseText),
  medidas: z
    .array(medidaFormSchema)
    .max(
      TIPO_PRENDA_MEDIDAS_MAX,
      `Puedes definir como máximo ${TIPO_PRENDA_MEDIDAS_MAX} medidas por tipo de prenda.`,
    )
    .superRefine((medidas, ctx) => {
      const medidasRegistradas = new Set<string>()

      medidas.forEach((medida, index) => {
        if (medida.nombre.length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'nombre'],
            message: 'Escribe el nombre de la medida o elimínala.',
          })
          return
        }

        if (medidasRegistradas.has(medida.nombre)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'nombre'],
            message: `La medida «${medida.nombre}» está repetida.`,
          })
          return
        }

        medidasRegistradas.add(medida.nombre)
      })
    }),
})

export type TipoPrendaFormValues = z.infer<typeof tipoPrendaSchema>

/**
 * Índices de medidas que incumplen las reglas del formulario. Se usa para
 * resaltar las filas cuando la validación falla, sin alterar el orden.
 */
export function findMedidaErrorIndexes(nombres: string[]): Set<number> {
  const vistas = new Set<string>()
  const invalidas = new Set<number>()

  nombres.forEach((nombre, index) => {
    const normalizada = normalizeUppercaseText(nombre)

    if (!normalizada || vistas.has(normalizada)) {
      invalidas.add(index)
      return
    }

    vistas.add(normalizada)
  })

  return invalidas
}
