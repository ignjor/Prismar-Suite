import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'

export type NotaPedido = {
  id: string
  pedidoId: string
  titulo: string
  texto: string
  createdAt: string
  updatedAt: string
}

export type NotaPedidoInput = {
  titulo: string
  texto: string
}

const NOTA_COLUMNS = 'id, pedido_id, titulo, texto, created_at, updated_at'

type ErrorScope = 'load' | 'create' | 'update' | 'delete'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar las notas del pedido.',
  create: 'No se pudo crear la nota.',
  update: 'No se pudo actualizar la nota.',
  delete: 'No se pudo eliminar la nota.',
}

function describeNotasError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23514') {
    if (/máximo de 10|maximo de 10|mÃ¡ximo de 10/i.test(error.message)) {
      return 'El pedido ya tiene el máximo de 10 notas. Elimina una nota para crear otra.'
    }

    if (/título|titulo|tÃ­tulo/i.test(error.message)) {
      return 'El título de la nota es obligatorio y admite como máximo 100 caracteres.'
    }

    if (/contenido/i.test(error.message)) {
      return 'El contenido de la nota es obligatorio y admite como máximo 1000 caracteres.'
    }

    return 'Revisa los datos de la nota antes de guardar.'
  }

  if (error.code === '42501') {
    return 'No tienes permisos para administrar las notas de este pedido.'
  }

  if (error.code === '22023') {
    return 'La nota no pertenece a este pedido. Actualiza la página e inténtalo de nuevo.'
  }

  if (error.code === 'P0002') {
    return scope === 'load'
      ? 'El pedido ya no está disponible.'
      : 'La nota ya no existe. Actualiza la página.'
  }

  if (error.code === '23503') {
    return 'El pedido ya no existe o no está disponible.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de notas no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de notas no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

/** Notas de un pedido en una sola consulta, solo para el pedido abierto. */
export async function fetchNotasPedido(pedidoId: string): Promise<NotaPedido[]> {
  const { data, error } = await supabase
    .from('notas')
    .select(NOTA_COLUMNS)
    .eq('pedido_id', pedidoId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(describeNotasError(error, 'load'))

  return (data ?? []).map((nota) => ({
    id: nota.id,
    pedidoId: nota.pedido_id,
    titulo: nota.titulo,
    texto: nota.texto,
    createdAt: nota.created_at,
    updatedAt: nota.updated_at,
  }))
}

export async function createNotaPedido(
  pedidoId: string,
  input: NotaPedidoInput,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_nota_pedido', {
    p_pedido_id: pedidoId,
    p_titulo: input.titulo,
    p_texto: input.texto,
  })

  if (error) throw new Error(describeNotasError(error, 'create'))
  if (!data) throw new Error('No se pudo crear la nota. Inténtalo nuevamente.')

  return data
}

export async function updateNotaPedido(
  pedidoId: string,
  notaId: string,
  input: NotaPedidoInput,
): Promise<void> {
  const { error } = await supabase.rpc('update_nota_pedido', {
    p_nota_id: notaId,
    p_pedido_id: pedidoId,
    p_titulo: input.titulo,
    p_texto: input.texto,
  })

  if (error) throw new Error(describeNotasError(error, 'update'))
}

export async function deleteNotaPedido(pedidoId: string, notaId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_nota_pedido', {
    p_nota_id: notaId,
    p_pedido_id: pedidoId,
  })

  if (error) throw new Error(describeNotasError(error, 'delete'))
}
