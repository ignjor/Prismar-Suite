import type { PostgrestError } from '@supabase/supabase-js'

import { normalizeUppercaseText } from '../../lib/text'
import { supabase } from '../../lib/supabase'
import type { Database } from '../../types/database'

type TipoPrendaRecord = Database['public']['Tables']['tipo_prenda']['Row']

/** Datos que la aplicación necesita de cada tipo de prenda. */
export type TipoPrenda = Pick<TipoPrendaRecord, 'id' | 'nombre' | 'medidas' | 'order'>

export type TipoPrendaInput = {
  nombre: string
  /** Plantilla de nombres de medidas. `[]` si la prenda no requiere medidas. */
  medidas: string[]
}

export type TipoPrendaReorderAction = 'up' | 'down' | 'first' | 'last'

const TIPO_PRENDA_COLUMNS = 'id, nombre, medidas, order'

type ErrorScope = 'load' | 'create' | 'update' | 'delete' | 'reorder'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar los tipos de prenda.',
  create: 'No se pudo crear el tipo de prenda.',
  update: 'No se pudo actualizar el tipo de prenda.',
  delete: 'No se pudo eliminar el tipo de prenda.',
  reorder: 'No se pudo reordenar el tipo de prenda.',
}

function normalizeMedidas(medidas: string[]): string[] {
  return medidas.map(normalizeUppercaseText)
}

function describeTiposPrendaError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23505') {
    if (error.message.includes('tipo_prenda_order_unique')) {
      return 'No se pudo guardar la posición del tipo de prenda. Actualiza la lista e inténtalo de nuevo.'
    }

    return 'Ya existe un tipo de prenda con ese nombre.'
  }

  if (error.code === '23503') {
    return 'No se puede eliminar el tipo de prenda porque está asociado a otros registros.'
  }

  if (error.code === '23514') {
    return 'Revisa el nombre y las medidas: no pueden estar vacíos, repetirse ni superar las 10 medidas.'
  }

  if (error.code === '42501') {
    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    return 'La acción de reordenamiento no es válida.'
  }

  if (error.code === 'P0002') {
    return 'El tipo de prenda ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de reordenamiento no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de tipos de prenda no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

export async function fetchTiposPrenda(): Promise<TipoPrenda[]> {
  const { data, error } = await supabase
    .from('tipo_prenda')
    .select(TIPO_PRENDA_COLUMNS)
    .order('order', { ascending: true })

  if (error) throw new Error(describeTiposPrendaError(error, 'load'))

  // Defensa adicional para datos históricos: la UI siempre muestra UPPERCASE.
  return (data ?? []).map((tipoPrenda) => ({
    id: tipoPrenda.id,
    nombre: normalizeUppercaseText(tipoPrenda.nombre),
    medidas: Array.isArray(tipoPrenda.medidas)
      ? tipoPrenda.medidas.map(normalizeUppercaseText)
      : [],
    order: tipoPrenda.order,
  }))
}

export async function createTipoPrenda(input: TipoPrendaInput): Promise<void> {
  const { error } = await supabase.from('tipo_prenda').insert({
    nombre: normalizeUppercaseText(input.nombre),
    medidas: normalizeMedidas(input.medidas),
  })

  if (error) throw new Error(describeTiposPrendaError(error, 'create'))
}

export async function updateTipoPrenda(
  id: string,
  input: TipoPrendaInput,
): Promise<void> {
  const { data, error } = await supabase
    .from('tipo_prenda')
    .update({
      nombre: normalizeUppercaseText(input.nombre),
      medidas: normalizeMedidas(input.medidas),
    })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeTiposPrendaError(error, 'update'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo actualizar el tipo de prenda. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function deleteTipoPrenda(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('tipo_prenda')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeTiposPrendaError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo eliminar el tipo de prenda. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function reorderTipoPrenda(
  id: string,
  action: TipoPrendaReorderAction,
): Promise<void> {
  const { error } = await supabase.rpc('reorder_tipo_prenda', {
    p_tipo_prenda_id: id,
    p_action: action,
  })

  if (error) throw new Error(describeTiposPrendaError(error, 'reorder'))
}
