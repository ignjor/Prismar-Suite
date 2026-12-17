import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import type { MesDashboard } from '../dashboard/dashboard-utils'
import type { GastoInput } from './gasto-schema'

export type GastoMesDashboard = {
  id: string
  motivo: string
  monto: number
  /** Fecha calendario YYYY-MM-DD de PostgreSQL (date, sin conversión UTC). */
  fechaCargo: string
  cuentaBancariaId: string | null
  createdAt: string
}

export type CursorGastos = {
  fechaCargo: string
  createdAt: string
  id: string
}

export type PaginaGastosDashboard = {
  gastos: GastoMesDashboard[]
  hayMas: boolean
  siguienteCursor: CursorGastos | null
}

export type GastosMesDashboardParams = {
  mes: MesDashboard
  cursor: CursorGastos | null
}

const GASTOS_POR_PAGINA = 5

type ErrorScope = 'load' | 'create' | 'update' | 'delete'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar los gastos del mes.',
  create: 'No se pudo registrar el gasto.',
  update: 'No se pudo actualizar el gasto.',
  delete: 'No se pudo eliminar el gasto.',
}

function describeGastosError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '42501') {
    return 'No tienes permisos para modificar gastos.'
  }

  if (error.code === '23503') {
    return 'La cuenta bancaria seleccionada ya no existe. Actualiza la lista e inténtalo de nuevo.'
  }

  if (error.code === '23514') {
    if (/motivo/i.test(error.message)) {
      return 'El motivo del gasto es obligatorio y admite como máximo 200 caracteres.'
    }

    if (/monto/i.test(error.message)) {
      return 'El monto del gasto debe ser un número entero mayor que cero.'
    }

    return 'Revisa los datos del gasto: hay campos vacíos o con un formato no válido.'
  }

  if (error.code === '22P02' || error.code === '22023') {
    return 'La consulta de gastos no es válida.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de gastos del Dashboard no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de gastos no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

function toNumero(value: unknown): number {
  const numero = Number(value)

  return Number.isFinite(numero) ? numero : 0
}

export async function fetchGastosMesDashboard({
  mes,
  cursor,
}: GastosMesDashboardParams): Promise<PaginaGastosDashboard> {
  const { data, error } = await supabase.rpc('dashboard_gastos_mes', {
    p_mes: mes,
    p_cursor_fecha: cursor?.fechaCargo ?? null,
    p_cursor_created_at: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: GASTOS_POR_PAGINA,
  })

  if (error) throw new Error(describeGastosError(error, 'load'))

  const filas = data ?? []
  const gastos: GastoMesDashboard[] = filas.map((fila) => ({
    id: fila.id,
    motivo: fila.motivo,
    monto: toNumero(fila.monto),
    fechaCargo: fila.fecha_cargo,
    cuentaBancariaId: fila.cuenta_bancaria_id ?? null,
    createdAt: fila.created_at,
  }))
  const ultimo = gastos[gastos.length - 1]
  const hayMas = filas.length > 0 && Boolean(filas[filas.length - 1].hay_mas)

  return {
    gastos,
    hayMas,
    siguienteCursor:
      hayMas && ultimo
        ? { fechaCargo: ultimo.fechaCargo, createdAt: ultimo.createdAt, id: ultimo.id }
        : null,
  }
}

export async function createGasto(input: GastoInput): Promise<void> {
  const { error } = await supabase.from('gastos').insert({
    cuenta_bancaria_id: input.cuentaBancariaId,
    monto: input.monto,
    fecha_cargo: input.fechaCargo,
    motivo: input.motivo,
  })

  if (error) throw new Error(describeGastosError(error, 'create'))
}

export async function updateGasto(id: string, input: GastoInput): Promise<void> {
  const { data, error } = await supabase
    .from('gastos')
    .update({
      cuenta_bancaria_id: input.cuentaBancariaId,
      monto: input.monto,
      fecha_cargo: input.fechaCargo,
      motivo: input.motivo,
    })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeGastosError(error, 'update'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo actualizar el gasto. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function deleteGasto(id: string): Promise<void> {
  const { data, error } = await supabase.from('gastos').delete().eq('id', id).select('id')

  if (error) throw new Error(describeGastosError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo eliminar el gasto. Puede que no exista o que no tengas permisos.',
    )
  }
}
