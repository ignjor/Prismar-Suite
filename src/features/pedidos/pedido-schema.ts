import { isValid, parseISO } from 'date-fns'
import { z } from 'zod'

import { isPhoneValid, normalizeNombreCliente } from './pedido-utils'

export const PEDIDO_NOMBRE_CLIENTE_MAX_LENGTH = 120
export const PEDIDO_MEDIDA_MAX_LENGTH = 60
export const PEDIDO_MEDIDAS_MAX = 10
export const PEDIDO_PRECIO_MAX = 999_999_999_999
/** Rango del tipo INTEGER de PostgreSQL. */
export const PEDIDO_CANTIDAD_MAX = 2_147_483_647
export const PEDIDOS_PAGE_SIZE = 25

export type MedidaFormValue = {
  nombre: string
  valor: string
}

export type PedidoItemFormValue = {
  /** Presente solo en líneas ya guardadas. */
  itemId?: string
  /** Presentes solo en líneas nuevas. */
  productoId: string
  varianteId: string
  nombre: string
  tipoPrenda: string
  empresa: string
  talla: string
  precio: string
  /** Cantidad de unidades de esta línea; entero positivo desde 1. */
  cantidad: string
  completo: boolean
  medidas: MedidaFormValue[]
}

const fechaCalendarioValida = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  return isValid(parseISO(value))
}

/** Precio por línea compartido por pedidos y cotizaciones. */
export const precioLineaSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa el precio de esta prenda.')
  .regex(/^\d+$/, 'Ingresa solo números enteros, sin puntos ni decimales.')
  .refine((value) => Number(value) <= PEDIDO_PRECIO_MAX, 'El precio supera el máximo permitido.')

/** Cantidad por línea compartida por pedidos y cotizaciones. */
export const cantidadLineaSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa la cantidad de esta prenda.')
  .regex(/^\d+$/, 'La cantidad debe ser un número entero.')
  .refine((value) => Number(value) >= 1, 'La cantidad debe ser al menos 1.')
  .refine(
    (value) => Number(value) <= PEDIDO_CANTIDAD_MAX,
    'La cantidad supera el máximo permitido.',
  )

const itemSchema = z.object({
  itemId: z.string().optional(),
  productoId: z.string(),
  varianteId: z.string(),
  nombre: z.string(),
  tipoPrenda: z.string(),
  empresa: z.string(),
  talla: z.string(),
  precio: precioLineaSchema,
  cantidad: cantidadLineaSchema,
  completo: z.boolean(),
  medidas: z.array(
    z.object({
      nombre: z.string(),
      valor: z.string(),
    }),
  ),
})

export const pedidoSchema = z
  .object({
    nombreCliente: z
      .string()
      .trim()
      .min(1, 'Ingresa el nombre del cliente.')
      .max(
        PEDIDO_NOMBRE_CLIENTE_MAX_LENGTH,
        `Usa como máximo ${PEDIDO_NOMBRE_CLIENTE_MAX_LENGTH} caracteres.`,
      )
      .transform(normalizeNombreCliente),
    telefonoCliente: z
      .string()
      .trim()
      .min(1, 'Ingresa el teléfono del cliente.')
      .refine(isPhoneValid, 'Ingresa un teléfono válido; puedes escribir un número de Chile o uno internacional.'),
    fechaEntrega: z
      .string()
      .trim()
      .min(1, 'Selecciona la fecha de entrega.')
      .refine(fechaCalendarioValida, 'Selecciona una fecha de entrega válida.'),
    empresaId: z.string(),
    entregado: z.boolean(),
    items: z.array(itemSchema).min(1, 'Agrega al menos un producto al pedido.'),
  })
  .superRefine((values, ctx) => {
    values.items.forEach((item, index) => {
      if (!item.itemId && (!item.productoId || !item.varianteId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productoId'],
          message: 'Selecciona un producto y su talla.',
        })
      }

      if (item.medidas.length > PEDIDO_MEDIDAS_MAX) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'medidas'],
          message: `Un producto admite como máximo ${PEDIDO_MEDIDAS_MAX} medidas.`,
        })
      }

      const nombres = new Set<string>()

      item.medidas.forEach((medida, medidaIndex) => {
        const nombre = medida.nombre.trim().toUpperCase()
        const valor = medida.valor.trim()

        if (!nombre) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'medidas', medidaIndex, 'nombre'],
            message: 'La medida necesita un nombre.',
          })
          return
        }

        if (nombre.length > PEDIDO_MEDIDA_MAX_LENGTH) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'medidas', medidaIndex, 'nombre'],
            message: `El nombre de la medida admite como máximo ${PEDIDO_MEDIDA_MAX_LENGTH} caracteres.`,
          })
          return
        }

        if (nombres.has(nombre)) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'medidas', medidaIndex, 'nombre'],
            message: 'Esta medida está repetida.',
          })
          return
        }

        nombres.add(nombre)

        if (valor.length > PEDIDO_MEDIDA_MAX_LENGTH) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'medidas', medidaIndex, 'valor'],
            message: `El valor admite como máximo ${PEDIDO_MEDIDA_MAX_LENGTH} caracteres.`,
          })
        }
      })

      if (!/^\d+$/.test(item.precio.trim())) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'precio'],
          message: 'El precio debe ser un entero mayor o igual a 0.',
        })
      }
    })
  })

export type PedidoFormValues = z.infer<typeof pedidoSchema>
export type PedidoItemFormValues = PedidoFormValues['items'][number]

/** Campos necesarios para señalar líneas con errores de validación. */
export type ItemValidable = {
  itemId?: string
  productoId: string
  varianteId: string
  precio: string
  cantidad: string
  medidas?: MedidaFormValue[]
}

/** Índices de líneas inválidas para resaltarlas cuando falla la validación. */
export function findItemErrorIndexes(items: ItemValidable[]): Set<number> {
  const invalidas = new Set<number>()

  items.forEach((item, index) => {
    if (!item.itemId && (!item.productoId || !item.varianteId)) {
      invalidas.add(index)
      return
    }

    if (!/^\d+$/.test(item.precio.trim()) || Number(item.precio) > PEDIDO_PRECIO_MAX) {
      invalidas.add(index)
      return
    }

    if (
      !/^\d+$/.test(item.cantidad.trim()) ||
      Number(item.cantidad) < 1 ||
      Number(item.cantidad) > PEDIDO_CANTIDAD_MAX
    ) {
      invalidas.add(index)
      return
    }

    const nombres = new Set<string>()
    const medidas = item.medidas ?? []
    const medidasInvalidas =
      medidas.length > PEDIDO_MEDIDAS_MAX ||
      medidas.some((medida) => {
        const nombre = medida.nombre.trim().toUpperCase()

        if (!nombre || nombre.length > PEDIDO_MEDIDA_MAX_LENGTH) return true
        if (nombres.has(nombre)) return true

        nombres.add(nombre)

        const valor = medida.valor.trim()

        return valor.length > PEDIDO_MEDIDA_MAX_LENGTH
      })

    if (medidasInvalidas) invalidas.add(index)
  })

  return invalidas
}

export function toPrecio(value: string): number {
  return Number(value.trim())
}

export function toCantidad(value: string): number {
  return Number(value.trim())
}

/** Subtotal de una línea: precio unitario × cantidad; 0 si aún no es válida. */
export function toSubtotalLinea(precio: string, cantidad: string): number {
  const valor = Number(precio.trim())
  const unidades = Number(cantidad.trim())

  if (!Number.isFinite(valor) || !Number.isFinite(unidades) || unidades < 1) return 0

  return valor * unidades
}

/** Total de líneas (pedido o cotización): suma de precio unitario × cantidad. */
export function toPrecioTotal(items: readonly { precio: string; cantidad: string }[]): number {
  return items.reduce((total, item) => total + toSubtotalLinea(item.precio, item.cantidad), 0)
}

export function toMedidasRecord(medidas: MedidaFormValue[]): Record<string, string> {
  const resultado: Record<string, string> = {}

  for (const medida of medidas) {
    const nombre = medida.nombre.trim().toUpperCase()
    const valor = medida.valor.trim()

    if (nombre) resultado[nombre] = valor
  }

  return resultado
}