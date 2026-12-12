import { z } from 'zod'

import { normalizeUppercaseText } from '../../lib/text'

/** Límites de la interfaz; PostgreSQL vuelve a validarlos. */
export const PRODUCTO_NOMBRE_MAX_LENGTH = 120
export const PRODUCTO_PRECIO_MAX = 999_999_999_999

/** Valores del formulario: los números se editan como texto para no perder el estado. */
const varianteFormSchema = z.object({
  /** Identificador de una variante existente; vacío al agregar una talla nueva. */
  varianteId: z.string().optional(),
  tallaId: z.string().min(1, 'Selecciona una talla.'),
  precio: z
    .string()
    .trim()
    .min(1, 'Ingresa el precio de esta talla.')
    .regex(/^\d+$/, 'Ingresa solo números enteros, sin puntos ni decimales.')
    .refine(
      (value) => Number(value) <= PRODUCTO_PRECIO_MAX,
      'El precio supera el máximo permitido.',
    ),
  stock: z
    .string()
    .trim()
    .regex(/^\d*$/, 'Ingresa solo números enteros mayor o igual a 0.'),
})

export const productoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresa el nombre del producto.')
    .max(
      PRODUCTO_NOMBRE_MAX_LENGTH,
      `Usa como máximo ${PRODUCTO_NOMBRE_MAX_LENGTH} caracteres.`,
    )
    .transform(normalizeUppercaseText),
  tipoPrendaId: z.string(),
  empresaId: z.string(),
  variantes: z
    .array(varianteFormSchema)
    .min(1, 'Agrega al menos una talla con su precio.')
    .superRefine((variantes, ctx) => {
      const tallasRegistradas = new Set<string>()

      variantes.forEach((variante, index) => {
        if (!variante.tallaId) return

        if (tallasRegistradas.has(variante.tallaId)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'tallaId'],
            message: 'Esta talla ya está agregada.',
          })
          return
        }

        tallasRegistradas.add(variante.tallaId)
      })
    }),
})

export type ProductoFormValues = z.infer<typeof productoSchema>

export type ProductoVarianteFormValue = ProductoFormValues['variantes'][number]

/**
 * Índices de variantes inválidas que conviene resaltar: talla sin elegir, talla
 * repetida, precio vacío o no entero, y stock no entero. Se calcula solo cuando
 * la validación falla.
 */
export function findVarianteErrorIndexes(
  variantes: { tallaId: string; precio: string; stock: string }[],
): Set<number> {
  const vistas = new Set<string>()
  const invalidas = new Set<number>()

  variantes.forEach((variante, index) => {
    const precio = variante.precio.trim()
    const stock = variante.stock.trim()
    const precioValido = /^\d+$/.test(precio) && Number(precio) <= PRODUCTO_PRECIO_MAX

    if (!variante.tallaId || !precioValido || !/^\d*$/.test(stock)) {
      invalidas.add(index)
      return
    }

    if (vistas.has(variante.tallaId)) {
      invalidas.add(index)
      return
    }

    vistas.add(variante.tallaId)
  })

  return invalidas
}

export function toPrecio(value: string): number {
  return Number(value.trim())
}

/** El stock vacío se envía como NULL: «sin stock ingresado». */
export function toStock(value: string): number | null {
  const trimmed = value.trim()

  return trimmed === '' ? null : Number(trimmed)
}
