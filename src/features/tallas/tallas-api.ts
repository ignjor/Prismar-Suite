import type { PostgrestError } from '@supabase/supabase-js'

import { normalizeUppercaseText } from '../../lib/text'
import { supabase } from '../../lib/supabase'
import type { Database } from '../../types/database'

type TallaRecord = Database['public']['Tables']['tallas']['Row']

/** Datos que la aplicación necesita de cada talla. */
export type Talla = Pick<TallaRecord, 'id' | 'nombre' | 'order'>

export type TallaReorderAction = 'up' | 'down' | 'first' | 'last'

const TALLA_COLUMNS = 'id, nombre, order'

type ErrorScope = 'load' | 'create' | 'update' | 'delete' | 'reorder'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar las tallas.',
  create: 'No se pudo crear la talla.',
  update: 'No se pudo actualizar la talla.',
  delete: 'No se pudo eliminar la talla.',
  reorder: 'No se pudo reordenar la talla.',
}

function describeTallasError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23505') {
    if (error.message.includes('tallas_order_unique')) {
      return 'No se pudo guardar la posición de la talla. Actualiza la lista e inténtalo de nuevo.'
    }

    return 'Ya existe una talla con ese nombre.'
  }

  if (error.code === '23503') {
    return 'No se puede eliminar la talla porque está asociada a productos u otros registros.'
  }

  if (error.code === '23514') {
    return 'El nombre de la talla no puede estar vacío ni superar la longitud permitida.'
  }

  if (error.code === '42501') {
    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    return 'La acción de reordenamiento no es válida.'
  }

  if (error.code === 'P0002') {
    return 'La talla ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de reordenamiento no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de tallas no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

export async function fetchTallas(): Promise<Talla[]> {
  const { data, error } = await supabase
    .from('tallas')
    .select(TALLA_COLUMNS)
    .order('order', { ascending: true })

  if (error) throw new Error(describeTallasError(error, 'load'))

  // Defensa adicional para datos históricos: la UI siempre muestra UPPERCASE.
  return (data ?? []).map((talla) => ({
    id: talla.id,
    nombre: normalizeUppercaseText(talla.nombre),
    order: talla.order,
  }))
}

export async function createTalla(nombre: string): Promise<void> {
  const { error } = await supabase
    .from('tallas')
    .insert({ nombre: normalizeUppercaseText(nombre) })

  if (error) throw new Error(describeTallasError(error, 'create'))
}

export async function updateTalla(id: string, nombre: string): Promise<void> {
  const { data, error } = await supabase
    .from('tallas')
    .update({ nombre: normalizeUppercaseText(nombre) })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeTallasError(error, 'update'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error('No se pudo actualizar la talla. Puede que no exista o que no tengas permisos.')
  }
}

export async function deleteTalla(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('tallas')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeTallasError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error('No se pudo eliminar la talla. Puede que no exista o que no tengas permisos.')
  }
}

export async function reorderTalla(
  id: string,
  action: TallaReorderAction,
): Promise<void> {
  const { error } = await supabase.rpc('reorder_talla', {
    p_talla_id: id,
    p_action: action,
  })

  if (error) throw new Error(describeTallasError(error, 'reorder'))
}
