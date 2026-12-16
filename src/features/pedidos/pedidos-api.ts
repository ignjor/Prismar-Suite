import type { PostgrestError } from '@supabase/supabase-js'

import { supabase } from '../../lib/supabase'
import type { Json } from '../../types/database'
import { normalizeNombreCliente } from './pedido-utils'

export type PedidoCategoria = 'activos' | 'atrasados' | 'entregados' | 'todos' | 'inactivos'

export type PedidoResumen = {
  activos: number
  atrasados: number
  entregados: number
  inactivos: number
}

/** Fila mínima del listado: no incluye productos ni medidas. */
export type PedidoListado = {
  id: string
  numeroPedido: number
  nombreCliente: string
  telefonoCliente: string
  fechaEntrega: string
  entregado: boolean
  activo: boolean
  empresaNombre: string | null
  total: number
}

export type PedidosPagina = {
  pedidos: PedidoListado[]
  total: number
}

/** Copia histórica de un producto dentro del pedido. */
export type PedidoItem = {
  id: string
  nombre: string
  tipoPrenda: string | null
  medidas: Record<string, string>
  empresa: string | null
  talla: string
  precio: number
  /** Unidades de esta línea; entero positivo. */
  cantidad: number
  completo: boolean
}

export type PedidoDetalle = {
  id: string
  numeroPedido: number
  nombreCliente: string
  telefonoCliente: string
  fechaEntrega: string
  entregado: boolean
  activo: boolean
  empresaId: string | null
  /** Marca de creación en ISO 8601 (timestamptz). */
  createdAt: string
  /** Marca de última actualización en ISO 8601 (timestamptz). */
  updatedAt: string
  items: PedidoItem[]
}

/** Pago ya persistido de un pedido. */
export type PedidoPago = {
  id: string
  cuentaBancariaId: string
  monto: number
  /** Fecha calendario YYYY-MM-DD. */
  fechaPago: string
}

export type PedidoPagoInput = {
  /** Presente solo en pagos ya guardados. */
  id?: string
  cuentaBancariaId: string
  monto: number
  fechaPago: string
}

export type PedidoItemInput = {
  /** Presente solo en líneas ya guardadas. */
  id?: string
  /** Presentes solo en líneas nuevas agregadas desde el catálogo. */
  productoId?: string
  varianteId?: string
  medidas: Record<string, string>
  precio: number
  cantidad: number
  completo: boolean
}

export type PedidoInput = {
  nombreCliente: string
  telefonoCliente: string
  fechaEntrega: string
  empresaId: string | null
  entregado: boolean
  items: PedidoItemInput[]
  /** Pagos deseados: existentes (con id) y nuevos (sin id). */
  pagos: PedidoPagoInput[]
  /** UUID de pagos persistidos que se eliminan físicamente al guardar el pedido. */
  pagosEliminarIds: string[]
}

export type PedidosQueryParams = {
  categoria: PedidoCategoria
  busqueda: string
  fechaReferencia: string
  page: number
  pageSize: number
}

const PEDIDO_COLUMNS =
  'id, numero_pedido, nombre_cliente, telefono_cliente, fecha_entrega, entregado, activo, empresa_id, created_at, updated_at'

const ITEM_COLUMNS = 'id, nombre, tipo_prenda, medidas, empresa, talla, precio, cantidad, completo'

type ErrorScope = 'load' | 'create' | 'update' | 'pagos' | 'status' | 'delete' | 'list'

const FALLBACK_MESSAGES: Record<ErrorScope, string> = {
  load: 'No se pudo cargar el pedido.',
  create: 'No se pudo crear el pedido.',
  update: 'No se pudo actualizar el pedido.',
  pagos: 'No se pudieron guardar los pagos del pedido.',
  status: 'No se pudo cambiar el estado del pedido.',
  delete: 'No se pudo eliminar el pedido.',
  list: 'No se pudieron cargar los pedidos.',
}

function describePedidosError(error: PostgrestError, scope: ErrorScope): string {
  if (error.code === '23514') {
    if (/cuenta bancaria.*inactiva|inactiva.*pago/i.test(error.message)) {
      return 'La cuenta bancaria seleccionada está inactiva y no admite pagos nuevos.'
    }

    if (/total abonado/i.test(error.message)) {
      return 'El total abonado no puede superar el total del pedido. Ajusta los pagos o el total antes de guardar.'
    }

    if (/monto del pago/i.test(error.message)) {
      return 'El monto del pago debe ser un número entero mayor que cero.'
    }

    if (/pagos/i.test(error.message)) {
      return 'Revisa los pagos del pedido antes de guardarlo.'
    }

    if (/entregar.*incomplet|incomplet/i.test(error.message)) {
      return 'No puedes entregar un pedido con productos incompletos. Marca todos los productos como completos.'
    }

    if (/al menos un producto|conservar al menos/i.test(error.message)) {
      return 'El pedido debe tener al menos un producto.'
    }

    if (/tel[eé]fono/i.test(error.message)) {
      return 'El teléfono debe ser un número válido en formato internacional.'
    }

    if (/medida/i.test(error.message)) {
      return 'Revisa las medidas: no pueden superar 10 ni repetirse, y sus claves deben ser válidas.'
    }

    if (/precio/i.test(error.message)) {
      return 'El precio de cada producto debe ser un entero mayor o igual a 0.'
    }

    if (/cantidad/i.test(error.message)) {
      return 'La cantidad de cada producto debe ser un número entero mayor o igual a 1.'
    }

    if (/ya no puede modificarse|no puede reabrirse/i.test(error.message)) {
      return 'El pedido ya fue entregado y no puede modificarse.'
    }

    if (/producto o la talla/i.test(error.message)) {
      return 'El producto o la talla seleccionada ya no está disponible. Actualiza la página.'
    }

    return 'Revisa los datos del pedido antes de guardarlo.'
  }

  if (error.code === '23505') {
    if (/medida/i.test(error.message)) {
      return 'No puedes repetir la misma medida después de normalizarla.'
    }

    return 'Ya existe un registro con esos datos.'
  }

  if (error.code === '23503') {
    if (/cuenta bancaria/i.test(error.message)) {
      return 'La cuenta bancaria seleccionada ya no existe. Actualiza la página.'
    }

    if (/pago/i.test(error.message)) {
      return 'No se puede eliminar el pedido porque tiene pagos registrados.'
    }

    return 'La empresa seleccionada ya no existe. Actualiza la página e inténtalo de nuevo.'
  }

  if (error.code === '42501') {
    if (/eliminar pedidos/i.test(error.message)) {
      return 'Solo un administrador puede eliminar pedidos.'
    }

    return 'No tienes permisos para realizar esta operación.'
  }

  if (error.code === '22023') {
    if (/pago/i.test(error.message)) {
      return 'Uno de los pagos no pertenece a este pedido o no es válido. Actualiza la página.'
    }

    if (/no pertenece a este pedido/i.test(error.message)) {
      return 'Una de las líneas ya no pertenece a este pedido. Actualiza la página.'
    }

    return 'Los datos enviados no son válidos.'
  }

  if (error.code === 'P0002') {
    return 'El pedido ya no existe. Actualiza la lista.'
  }

  if (error.code === 'PGRST202') {
    return 'La función de pedidos no está disponible. Aplica la migración pendiente.'
  }

  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'La tabla de pedidos no está disponible en la base de datos.'
  }

  if (error.code === 'PGRST301') {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }

  if (/failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return 'No se pudo conectar con la base de datos.'
  }

  return FALLBACK_MESSAGES[scope]
}

function medidasToRecord(value: Json): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

  const medidas: Record<string, string> = {}

  for (const [clave, valor] of Object.entries(value)) {
    if (typeof valor === 'string') medidas[clave] = valor
  }

  return medidas
}

function toItemsPayload(items: PedidoItemInput[]): Json {
  return items.map((item) => {
    const payload: Record<string, Json> = {
      medidas: item.medidas,
      precio: item.precio,
      cantidad: item.cantidad,
      completo: item.completo,
    }

    if (item.id) {
      payload.id = item.id
    } else {
      payload.producto_id = item.productoId ?? null
      payload.variante_id = item.varianteId ?? null
    }

    return payload
  })
}

export async function fetchPedidos(params: PedidosQueryParams): Promise<PedidosPagina> {
  const { data, error } = await supabase.rpc('list_pedidos', {
    p_categoria: params.categoria,
    p_busqueda: params.busqueda,
    p_fecha_referencia: params.fechaReferencia,
    p_page: params.page,
    p_page_size: params.pageSize,
  })

  if (error) throw new Error(describePedidosError(error, 'list'))

  const rows = data ?? []

  return {
    pedidos: rows.map((row) => ({
      id: row.id,
      numeroPedido: Number(row.numero_pedido),
      nombreCliente: row.nombre_cliente,
      telefonoCliente: row.telefono_cliente,
      fechaEntrega: row.fecha_entrega,
      entregado: row.entregado,
      activo: row.activo,
      empresaNombre: row.empresa_nombre,
      total: Number(row.total),
    })),
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
  }
}

export async function fetchPedidosResumen(fechaReferencia: string): Promise<PedidoResumen> {
  const { data, error } = await supabase.rpc('pedidos_resumen', {
    p_fecha_referencia: fechaReferencia,
  })

  if (error) throw new Error(describePedidosError(error, 'list'))

  const row = data?.[0]

  return {
    activos: Number(row?.activos ?? 0),
    atrasados: Number(row?.atrasados ?? 0),
    entregados: Number(row?.entregados ?? 0),
    inactivos: Number(row?.inactivos ?? 0),
  }
}

export async function fetchPedidoDetalle(pedidoId: string): Promise<PedidoDetalle> {
  const [pedidoResult, itemsResult] = await Promise.all([
    supabase.from('pedidos').select(PEDIDO_COLUMNS).eq('id', pedidoId).maybeSingle(),
    supabase
      .from('pedido_items')
      .select(ITEM_COLUMNS)
      .eq('pedido_id', pedidoId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
  ])

  if (pedidoResult.error) throw new Error(describePedidosError(pedidoResult.error, 'load'))
  if (itemsResult.error) throw new Error(describePedidosError(itemsResult.error, 'load'))
  if (!pedidoResult.data) throw new Error('El pedido ya no existe. Actualiza la lista.')

  const pedido = pedidoResult.data

  return {
    id: pedido.id,
    numeroPedido: Number(pedido.numero_pedido),
    nombreCliente: pedido.nombre_cliente,
    telefonoCliente: pedido.telefono_cliente,
    fechaEntrega: pedido.fecha_entrega,
    entregado: pedido.entregado,
    activo: pedido.activo,
    empresaId: pedido.empresa_id,
    createdAt: pedido.created_at,
    updatedAt: pedido.updated_at,
    items: (itemsResult.data ?? []).map((item) => ({
      id: item.id,
      nombre: item.nombre,
      tipoPrenda: item.tipo_prenda,
      medidas: medidasToRecord(item.medidas),
      empresa: item.empresa,
      talla: item.talla,
      precio: Number(item.precio),
      cantidad: Number(item.cantidad),
      completo: item.completo,
    })),
  }
}

/** Todos los pagos registrados de un pedido, en una sola consulta. */
export async function fetchPagosPedido(pedidoId: string): Promise<PedidoPago[]> {
  const { data, error } = await supabase
    .from('pagos')
    .select('id, cuenta_bancaria_id, monto, fecha_pago')
    .eq('pedido_id', pedidoId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(describePedidosError(error, 'load'))

  return (data ?? []).map((pago) => ({
    id: pago.id,
    cuentaBancariaId: pago.cuenta_bancaria_id,
    monto: Number(pago.monto),
    fechaPago: pago.fecha_pago,
  }))
}

/**
 * Operaciones explícitas para la RPC: altas y ediciones. Los pagos existentes
 * que no se envían permanecen intactos; las eliminaciones se indican aparte en
 * p_pagos_eliminar_ids.
 */
function toPagosPayload(pagos: PedidoPagoInput[]): Json {
  const operaciones: Json[] = []

  for (const pago of pagos) {
    if (pago.id) {
      operaciones.push({
        op: 'update',
        id: pago.id,
        cuenta_bancaria_id: pago.cuentaBancariaId,
        monto: pago.monto,
        fecha_pago: pago.fechaPago,
      })
    } else {
      operaciones.push({
        op: 'insert',
        cuenta_bancaria_id: pago.cuentaBancariaId,
        monto: pago.monto,
        fecha_pago: pago.fechaPago,
      })
    }
  }

  return operaciones
}

export async function createPedido(input: PedidoInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_pedido_with_items', {
    p_nombre_cliente: normalizeNombreCliente(input.nombreCliente),
    p_telefono_cliente: input.telefonoCliente,
    p_fecha_entrega: input.fechaEntrega,
    p_empresa_id: input.empresaId,
    p_entregado: input.entregado,
    p_items: toItemsPayload(input.items),
    p_pagos: toPagosPayload(input.pagos),
  })

  if (error) throw new Error(describePedidosError(error, 'create'))

  if (!data) throw new Error('No se pudo crear el pedido. Inténtalo nuevamente.')

  return data
}

export async function updatePedido(pedidoId: string, input: PedidoInput): Promise<void> {
  const { error } = await supabase.rpc('update_pedido_with_items', {
    p_pedido_id: pedidoId,
    p_nombre_cliente: normalizeNombreCliente(input.nombreCliente),
    p_telefono_cliente: input.telefonoCliente,
    p_fecha_entrega: input.fechaEntrega,
    p_empresa_id: input.empresaId,
    p_entregado: input.entregado,
    p_items: toItemsPayload(input.items),
    p_pagos: toPagosPayload(input.pagos),
    p_pagos_eliminar_ids: input.pagosEliminarIds,
  })

  if (error) throw new Error(describePedidosError(error, 'update'))
}

/**
 * Administra exclusivamente los pagos de un pedido: altas, ediciones y
 * eliminaciones físicas. No modifica datos generales, líneas ni entrega, por
 * lo que sigue disponible aunque el pedido esté entregado.
 */
export async function updatePedidoPagos(
  pedidoId: string,
  pagos: PedidoPagoInput[],
  pagosEliminarIds: string[] = [],
): Promise<void> {
  const { error } = await supabase.rpc('update_pedido_pagos', {
    p_pedido_id: pedidoId,
    p_pagos: toPagosPayload(pagos),
    p_pagos_eliminar_ids: pagosEliminarIds,
  })

  if (error) throw new Error(describePedidosError(error, 'pagos'))
}

export async function setPedidoActivo(pedidoId: string, activo: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_pedido_activo', {
    p_pedido_id: pedidoId,
    p_activo: activo,
  })

  if (error) throw new Error(describePedidosError(error, 'status'))
}

/** Marca la entrega global sin modificar los estados de los productos. */
export async function setPedidoEntregado(pedidoId: string): Promise<void> {
  const { error } = await supabase.rpc('set_pedido_entregado', {
    p_pedido_id: pedidoId,
  })

  if (error) throw new Error(describePedidosError(error, 'status'))
}

export async function deletePedido(pedidoId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_pedido', { p_pedido_id: pedidoId })

  if (error) throw new Error(describePedidosError(error, 'delete'))
}