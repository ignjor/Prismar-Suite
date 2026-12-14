import type { PostgrestError } from '@supabase/supabase-js'

import { normalizeUppercaseText } from '../../lib/text'
import { supabase } from '../../lib/supabase'
import type { Database } from '../../types/database'
import {
  isBancoChile,
  isTipoCuenta,
  type BancoChile,
  type TipoCuenta,
} from './cuentas-bancarias-options'

type CuentaBancariaRecord = Pick<
  Database['public']['Tables']['cuentas_bancarias']['Row'],
  | 'id'
  | 'nombre'
  | 'banco'
  | 'tipo_cuenta'
  | 'numero_cuenta'
  | 'rut_titular'
  | 'nombre_titular'
  | 'correo'
  | 'activo'
  | 'es_efectivo'
  | 'order'
>

/** Datos de una cuenta bancaria que usa la aplicación. EFECTIVO no tiene datos bancarios. */
export type CuentaBancaria = {
  id: string
  nombre: string
  banco: string | null
  tipoCuenta: string | null
  numeroCuenta: string | null
  rutTitular: string | null
  nombreTitular: string | null
  correo: string | null
  activo: boolean
  esEfectivo: boolean
  order: number
}

export type CuentaBancariaInput = {
  nombre: string
  banco: BancoChile
  tipoCuenta: TipoCuenta
  numeroCuenta: string
  rutTitular: string
  nombreTitular: string
  correo: string
  activo: boolean
}

export type CuentaBancariaReorderAction = 'up' | 'down' | 'first' | 'last'

const CUENTA_COLUMNS =
  'id, nombre, banco, tipo_cuenta, numero_cuenta, rut_titular, nombre_titular, correo, activo, es_efectivo, order'

type ErrorScope = 'load' | 'create' | 'update' | 'delete' | 'reorder' | 'pagos'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudieron cargar las cuentas bancarias.',
  create: 'No se pudo crear la cuenta bancaria.',
  update: 'No se pudo actualizar la cuenta bancaria.',
  delete: 'No se pudo eliminar la cuenta bancaria.',
  reorder: 'No se pudo reordenar la cuenta bancaria.',
  pagos: 'No se pudieron comprobar los pagos de las cuentas bancarias.',
}

function describeCuentasError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23505') {
    if (/order/i.test(error.message)) {
      return 'No se pudo guardar la posición de la cuenta. Actualiza la lista e inténtalo de nuevo.'
    }

    if (/efectivo/i.test(error.message)) {
      return 'Ya existe la cuenta EFECTIVO.'
    }

    return 'Ya existe una cuenta bancaria con ese nombre.'
  }

  if (error.code === '23503') {
    return 'No se puede eliminar la cuenta bancaria porque tiene pagos asociados.'
  }

  if (error.code === '23514') {
    if (/efectivo/i.test(error.message)) {
      return 'La cuenta EFECTIVO está protegida: no puede editarse ni eliminarse.'
    }

    if (/correo/i.test(error.message)) {
      return 'El correo de la cuenta no tiene un formato válido.'
    }

    if (/banco/i.test(error.message)) {
      return 'Selecciona un banco válido de la lista.'
    }

    if (/tipo de cuenta/i.test(error.message)) {
      return 'Selecciona un tipo de cuenta válido de la lista.'
    }

    return 'Revisa los datos de la cuenta bancaria: hay campos vacíos o con un formato no válido.'
  }

  if (error.code === '42501') {
    if (/reordenar/i.test(error.message)) {
      return 'No tienes permisos para reordenar cuentas bancarias.'
    }

    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    return 'La acción de reordenamiento no es válida.'
  }

  if (error.code === 'P0002') {
    return 'La cuenta bancaria ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de cuentas bancarias no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de cuentas bancarias no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

function trimText(value: string): string {
  return value.trim()
}

function toCorreoPayload(value: string): string | null {
  const trimmed = value.trim().toLowerCase()

  return trimmed === '' ? null : trimmed
}

function toCuentaBancaria(record: CuentaBancariaRecord): CuentaBancaria {
  return {
    id: record.id,
    nombre: normalizeUppercaseText(record.nombre),
    banco: record.banco,
    tipoCuenta: record.tipo_cuenta,
    numeroCuenta: record.numero_cuenta,
    rutTitular: record.rut_titular,
    nombreTitular: record.nombre_titular,
    correo: record.correo,
    activo: record.activo,
    esEfectivo: record.es_efectivo,
    order: record.order,
  }
}

export async function fetchCuentasBancarias(): Promise<CuentaBancaria[]> {
  const { data, error } = await supabase
    .from('cuentas_bancarias')
    .select(CUENTA_COLUMNS)
    .order('order', { ascending: true })

  if (error) throw new Error(describeCuentasError(error, 'load'))

  return (data ?? []).map(toCuentaBancaria)
}

/** Cuentas con pagos registrados asociados, en una sola consulta agregada. */
export async function fetchCuentasConPagos(): Promise<string[]> {
  const { data, error } = await supabase.rpc('cuentas_bancarias_con_pagos')

  if (error) throw new Error(describeCuentasError(error, 'pagos'))

  return (data ?? []).map((row) => row.cuenta_bancaria_id)
}

export async function createCuentaBancaria(input: CuentaBancariaInput): Promise<void> {
  if (!isBancoChile(input.banco) || !isTipoCuenta(input.tipoCuenta)) {
    throw new Error('Selecciona un banco y un tipo de cuenta válidos.')
  }

  const { error } = await supabase.from('cuentas_bancarias').insert({
    nombre: normalizeUppercaseText(input.nombre),
    banco: input.banco,
    tipo_cuenta: input.tipoCuenta,
    numero_cuenta: trimText(input.numeroCuenta),
    rut_titular: trimText(input.rutTitular),
    nombre_titular: trimText(input.nombreTitular),
    correo: toCorreoPayload(input.correo),
    activo: true,
    es_efectivo: false,
  })

  if (error) throw new Error(describeCuentasError(error, 'create'))
}

export async function updateCuentaBancaria(
  id: string,
  input: CuentaBancariaInput,
): Promise<void> {
  if (!isBancoChile(input.banco) || !isTipoCuenta(input.tipoCuenta)) {
    throw new Error('Selecciona un banco y un tipo de cuenta válidos.')
  }

  const { data, error } = await supabase
    .from('cuentas_bancarias')
    .update({
      nombre: normalizeUppercaseText(input.nombre),
      banco: input.banco,
      tipo_cuenta: input.tipoCuenta,
      numero_cuenta: trimText(input.numeroCuenta),
      rut_titular: trimText(input.rutTitular),
      nombre_titular: trimText(input.nombreTitular),
      correo: toCorreoPayload(input.correo),
      activo: input.activo,
    })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeCuentasError(error, 'update'))

  // PostgREST responde sin error cuando RLS impide ver/editar la fila.
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo actualizar la cuenta bancaria. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function deleteCuentaBancaria(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('cuentas_bancarias')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeCuentasError(error, 'delete'))

  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo eliminar la cuenta bancaria. Puede que no exista o que no tengas permisos.',
    )
  }
}

export async function reorderCuentaBancaria(
  id: string,
  action: CuentaBancariaReorderAction,
): Promise<void> {
  const { error } = await supabase.rpc('reorder_cuenta_bancaria', {
    p_cuenta_bancaria_id: id,
    p_action: action,
  })

  if (error) throw new Error(describeCuentasError(error, 'reorder'))
}
