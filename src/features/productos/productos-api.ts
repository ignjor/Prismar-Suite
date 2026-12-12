import type { PostgrestError } from '@supabase/supabase-js'

import { normalizeUppercaseText } from '../../lib/text'
import { supabase } from '../../lib/supabase'
import type { Json } from '../../types/database'

/** Producto general tal como lo necesita la interfaz. */
export type Producto = {
  id: string
  nombre: string
  activo: boolean
  tipoPrendaId: string | null
  empresaId: string | null
  updatedAt: string
}

/** Variante de un producto: una talla con su precio y su stock. */
export type ProductoVariante = {
  id: string
  productoId: string
  tallaId: string
  precio: number
  /** `null` = sin stock ingresado; `0` = sin existencias. */
  stock: number | null
}

export type ProductosSnapshot = {
  productos: Producto[]
  variantes: ProductoVariante[]
}

export type ProductoVarianteInput = {
  /** Identificador existente; se omite al agregar una talla nueva. */
  id?: string
  tallaId: string
  precio: number
  stock: number | null
}

export type ProductoInput = {
  nombre: string
  tipoPrendaId: string | null
  empresaId: string | null
  variantes: ProductoVarianteInput[]
}

export type ProductoEstadoFiltro = 'activos' | 'todos' | 'inactivos'

const PRODUCTO_COLUMNS = 'id, nombre, activo, tipo_prenda_id, empresa_id, updated_at'
const VARIANTE_COLUMNS = 'id, producto_id, talla_id, precio, stock'

type ErrorScope = 'load' | 'create' | 'update' | 'delete' | 'status'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar los productos.',
  create: 'No se pudo crear el producto.',
  update: 'No se pudo actualizar el producto.',
  delete: 'No se pudo eliminar el producto.',
  status: 'No se pudo cambiar el estado del producto.',
}

function describeProductosError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23505') {
    if (error.message.includes('producto_variantes_producto_talla_unique')) {
      return 'No puedes repetir la misma talla en un producto.'
    }

    if (/talla/i.test(error.message) && /repet/i.test(error.message)) {
      return 'No puedes repetir la misma talla en un producto.'
    }

    return 'Ya existe un producto con ese nombre.'
  }

  if (error.code === '23514') {
    if (/al menos una variante|conservar al menos una variante/i.test(error.message)) {
      return 'El producto debe conservar al menos una talla con su precio.'
    }

    if (/precio/i.test(error.message)) {
      return 'El precio de cada talla debe ser un entero mayor o igual a 0.'
    }

    if (/stock/i.test(error.message)) {
      return 'El stock debe ser un número entero mayor o igual a 0.'
    }

    if (/120 caracteres/i.test(error.message)) {
      return 'El nombre del producto admite como máximo 120 caracteres.'
    }

    if (/nombre/i.test(error.message)) {
      return 'El nombre del producto no puede estar vacío.'
    }

    return 'Revisa el nombre y los valores de las tallas.'
  }

  if (error.code === '23503') {
    return 'El tipo de prenda, la empresa o la talla seleccionada ya no existe. Actualiza la página e inténtalo de nuevo.'
  }

  if (error.code === '42501') {
    if (/eliminar variantes/i.test(error.message)) {
      return 'Solo un administrador puede eliminar tallas de un producto.'
    }

    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    if (/no pertenece a este producto/i.test(error.message)) {
      return 'Una de las tallas editadas ya no pertenece al producto. Actualiza la página.'
    }

    return 'Los datos enviados no son válidos.'
  }

  if (error.code === '22003') {
    return 'El precio supera el máximo permitido.'
  }

  if (error.code === 'P0002') {
    return 'El producto ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función transaccional de productos no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de productos no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

function toVariantesPayload(variantes: ProductoVarianteInput[]): Json {
  return variantes.map((variante) => {
    const payload: Record<string, Json> = {
      talla_id: variante.tallaId,
      precio: variante.precio,
      stock: variante.stock,
    }

    if (variante.id) {
      payload.id = variante.id
    }

    return payload
  })
}

/**
 * Carga productos y variantes con dos consultas planas en paralelo (sin una
 * consulta por producto). Los productos llegan ordenados por updated_at DESC y
 * el catálogo de tallas se toma de su propio hook.
 */
export async function fetchProductos(): Promise<ProductosSnapshot> {
  const [productosResult, variantesResult] = await Promise.all([
    supabase
      .from('productos')
      .select(PRODUCTO_COLUMNS)
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }),
    supabase.from('producto_variantes').select(VARIANTE_COLUMNS),
  ])

  if (productosResult.error) {
    throw new Error(describeProductosError(productosResult.error, 'load'))
  }

  if (variantesResult.error) {
    throw new Error(describeProductosError(variantesResult.error, 'load'))
  }

  // Defensa adicional para datos históricos: la UI siempre muestra UPPERCASE.
  return {
    productos: (productosResult.data ?? []).map((row) => ({
      id: row.id,
      nombre: normalizeUppercaseText(row.nombre),
      activo: row.activo,
      tipoPrendaId: row.tipo_prenda_id,
      empresaId: row.empresa_id,
      updatedAt: row.updated_at,
    })),
    variantes: (variantesResult.data ?? []).map((row) => ({
      id: row.id,
      productoId: row.producto_id,
      tallaId: row.talla_id,
      precio: Number(row.precio),
      stock: row.stock,
    })),
  }
}

export async function createProducto(input: ProductoInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_producto_with_variantes', {
    p_nombre: normalizeUppercaseText(input.nombre),
    p_tipo_prenda_id: input.tipoPrendaId,
    p_empresa_id: input.empresaId,
    p_variantes: toVariantesPayload(input.variantes),
  })

  if (error) throw new Error(describeProductosError(error, 'create'))

  if (!data) {
    throw new Error('No se pudo crear el producto. Inténtalo nuevamente.')
  }

  return data
}

export async function updateProducto(id: string, input: ProductoInput): Promise<void> {
  const { error } = await supabase.rpc('update_producto_with_variantes', {
    p_producto_id: id,
    p_nombre: normalizeUppercaseText(input.nombre),
    p_tipo_prenda_id: input.tipoPrendaId,
    p_empresa_id: input.empresaId,
    p_variantes: toVariantesPayload(input.variantes),
  })

  if (error) throw new Error(describeProductosError(error, 'update'))
}

export async function setProductoActivo(id: string, activo: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('productos')
    .update({ activo })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeProductosError(error, 'status'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo cambiar el estado del producto. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function deleteProducto(id: string): Promise<void> {
  const { data, error } = await supabase.from('productos').delete().eq('id', id).select('id')

  if (error) throw new Error(describeProductosError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo eliminar el producto. Puede que no exista o que no tengas permisos.',
    )
  }
}
