import type { PostgrestError } from '@supabase/supabase-js'

import { normalizeUppercaseText } from '../../lib/text'
import { supabase } from '../../lib/supabase'
import type { Database } from '../../types/database'

type EmpresaRecord = Database['public']['Tables']['empresas']['Row']

/** Datos que la aplicación necesita de cada empresa. */
export type Empresa = Pick<EmpresaRecord, 'id' | 'nombre' | 'order'>

export type EmpresaReorderAction = 'up' | 'down' | 'first' | 'last'

const EMPRESA_COLUMNS = 'id, nombre, order'

type ErrorScope = 'load' | 'create' | 'update' | 'delete' | 'reorder'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar las empresas.',
  create: 'No se pudo crear la empresa.',
  update: 'No se pudo actualizar la empresa.',
  delete: 'No se pudo eliminar la empresa.',
  reorder: 'No se pudo reordenar la empresa.',
}

function describeEmpresasError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23505') {
    if (error.message.includes('empresas_order_unique')) {
      return 'No se pudo guardar la posición de la empresa. Actualiza la lista e inténtalo de nuevo.'
    }

    return 'Ya existe una empresa con ese nombre.'
  }

  if (error.code === '23503') {
    return 'No se puede eliminar la empresa porque está asociada a otros registros.'
  }

  if (error.code === '23514') {
    return 'El nombre de la empresa no puede estar vacío ni superar la longitud permitida.'
  }

  if (error.code === '42501') {
    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    return 'La acción de reordenamiento no es válida.'
  }

  if (error.code === 'P0002') {
    return 'La empresa ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de reordenamiento no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de empresas no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

export async function fetchEmpresas(): Promise<Empresa[]> {
  const { data, error } = await supabase
    .from('empresas')
    .select(EMPRESA_COLUMNS)
    .order('order', { ascending: true })

  if (error) throw new Error(describeEmpresasError(error, 'load'))

  // Defensa adicional para datos históricos: la UI siempre muestra UPPERCASE.
  return (data ?? []).map((empresa) => ({
    id: empresa.id,
    nombre: normalizeUppercaseText(empresa.nombre),
    order: empresa.order,
  }))
}

export async function createEmpresa(nombre: string): Promise<void> {
  const { error } = await supabase
    .from('empresas')
    .insert({ nombre: normalizeUppercaseText(nombre) })

  if (error) throw new Error(describeEmpresasError(error, 'create'))
}

export async function updateEmpresa(id: string, nombre: string): Promise<void> {
  const { data, error } = await supabase
    .from('empresas')
    .update({ nombre: normalizeUppercaseText(nombre) })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeEmpresasError(error, 'update'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error('No se pudo actualizar la empresa. Puede que no exista o que no tengas permisos.')
  }
}

export async function deleteEmpresa(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('empresas')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeEmpresasError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error('No se pudo eliminar la empresa. Puede que no exista o que no tengas permisos.')
  }
}

export async function reorderEmpresa(
  id: string,
  action: EmpresaReorderAction,
): Promise<void> {
  const { error } = await supabase.rpc('reorder_empresa', {
    p_empresa_id: id,
    p_action: action,
  })

  if (error) throw new Error(describeEmpresasError(error, 'reorder'))
}
