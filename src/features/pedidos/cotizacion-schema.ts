import { z } from 'zod'

import { cantidadLineaSchema, precioLineaSchema } from './pedido-schema'
import { isPhoneValid } from './pedido-utils'

/** Línea de cotización: copia de los datos del catálogo, sin medidas ni estado. */
export type CotizacionItemFormValue = {
  productoId: string
  varianteId: string
  nombre: string
  tipoPrenda: string
  empresa: string
  talla: string
  precio: string
  cantidad: string
}

const cotizacionItemSchema = z.object({
  productoId: z.string(),
  varianteId: z.string(),
  nombre: z.string(),
  tipoPrenda: z.string(),
  empresa: z.string(),
  talla: z.string(),
  precio: precioLineaSchema,
  cantidad: cantidadLineaSchema,
})

export const cotizacionSchema = z
  .object({
    telefono: z
      .string()
      .trim()
      .min(1, 'Ingresa el teléfono al que se enviará la cotización.')
      .refine(
        isPhoneValid,
        'Ingresa un teléfono válido; puedes escribir un número de Chile o uno internacional.',
      ),
    empresaId: z.string(),
    items: z.array(cotizacionItemSchema).min(1, 'Agrega al menos un producto a la cotización.'),
  })
  .superRefine((values, ctx) => {
    values.items.forEach((item, index) => {
      if (!item.productoId || !item.varianteId) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productoId'],
          message: 'Selecciona un producto y su talla.',
        })
      }
    })
  })

export type CotizacionFormValues = z.infer<typeof cotizacionSchema>
