import { useMemo } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import type { CuentaBancaria } from '../cuentas-bancarias/cuentas-bancarias-api'
import type { PedidoPago } from './pedidos-api'
import { calcularAbonado, obtenerEstadoPago } from './pedido-detalle-utils'
import { formatFechaPago } from './pedido-utils'

type PedidoDetallePagosProps = {
  pagos: PedidoPago[]
  cuentas: CuentaBancaria[]
  cuentasCargando: boolean
  total: number
  isBusy: boolean
  bloqueadoPorEntrega: boolean
  error: string | null
  onRetry: () => void
  onNuevoPago: () => void
  onEditarPago: (pago: PedidoPago) => void
  onEliminarPago: (pago: PedidoPago) => void
}

/** Tarjeta «Pagos»: totales derivados, historial real y acciones por pago. */
export function PedidoDetallePagos({
  pagos,
  cuentas,
  cuentasCargando,
  total,
  isBusy,
  bloqueadoPorEntrega,
  error,
  onRetry,
  onNuevoPago,
  onEditarPago,
  onEliminarPago,
}: PedidoDetallePagosProps) {
  const abonado = useMemo(() => calcularAbonado(pagos), [pagos])
  const saldo = Math.max(total - abonado, 0)
  const estadoPago = obtenerEstadoPago(total, abonado)

  const cuentasPorId = useMemo(
    () => new Map(cuentas.map((cuenta) => [cuenta.id, cuenta.nombre])),
    [cuentas],
  )

  const nombreCuenta = (cuentaBancariaId: string) => {
    const nombre = cuentasPorId.get(cuentaBancariaId)

    if (nombre) return nombre

    return cuentasCargando ? 'Cargando cuenta…' : 'CUENTA NO DISPONIBLE'
  }

  const nuevoPagoDeshabilitado = bloqueadoPorEntrega || saldo <= 0 || isBusy || Boolean(error)
  const motivoNuevoPago = bloqueadoPorEntrega
    ? 'Un pedido entregado ya no puede modificarse.'
    : saldo <= 0
      ? 'El pedido ya está pagado por completo.'
      : undefined

  return (
    <section className="card pedido-detalle__pagos" aria-labelledby="pedido-pagos-title">
      <div className="pedido-detalle__card-head pedido-detalle__pagos-head">
        <div className="pedido-detalle__pagos-titulo">
          <h2 className="pedido-detalle__card-title" id="pedido-pagos-title">
            Pagos
          </h2>

          {!error && <span className={estadoPago.pillClass}>{estadoPago.label}</span>}
        </div>

        {!error && (
          <div className="pedido-detalle__pagos-acciones">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={onNuevoPago}
              disabled={nuevoPagoDeshabilitado}
              title={motivoNuevoPago}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              Nuevo pago
            </button>

            {motivoNuevoPago && (
              <p className="field__hint pedido-detalle__pagos-hint">{motivoNuevoPago}</p>
            )}
          </div>
        )}
      </div>

      {error ? (
        <div className="pedido-detalle__feedback">
          <div className="banner banner--error" role="alert">
            <span>{error}</span>

            <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
              Reintentar
            </button>
          </div>
        </div>
      ) : (
        <div className="pedido-detalle__card-body">
          <dl className="pedido-detalle__totales">
            <div className="pedido-detalle__total-row">
              <dt className="pedido-detalle__total-label">Total del pedido</dt>
              <dd className="pedido-detalle__total-value">{formatCLP(total)}</dd>
            </div>

            <div className="pedido-detalle__total-row">
              <dt className="pedido-detalle__total-label">Total abonado</dt>
              <dd className="pedido-detalle__total-value">{formatCLP(abonado)}</dd>
            </div>

            <div className="pedido-detalle__total-row pedido-detalle__total-row--saldo">
              <dt className="pedido-detalle__total-label">Saldo pendiente</dt>
              <dd className="pedido-detalle__total-value">{formatCLP(saldo)}</dd>
            </div>
          </dl>

          <p className="pedido-detalle__historial-titulo">Historial de pagos</p>

          {pagos.length === 0 ? (
            <p className="pedido-detalle__vacio">Aún no hay pagos registrados en este pedido.</p>
          ) : (
            <div className="pedido-detalle-pagos">
              <div className="pedido-detalle-pagos__head" aria-hidden="true">
                <span>Cuenta bancaria</span>
                <span>Fecha</span>
                <span className="is-num">Monto</span>
                <span className="is-actions">Acciones</span>
              </div>

              <ul className="pedido-detalle-pagos__list">
                {pagos.map((pago) => {
                  const cuentaNombre = nombreCuenta(pago.cuentaBancariaId)
                  const fecha = formatFechaPago(pago.fechaPago)

                  const acciones: RowMenuItem[] = [
                    {
                      label: 'Editar pago',
                      icon: Pencil,
                      disabled: bloqueadoPorEntrega || isBusy,
                      onSelect: () => onEditarPago(pago),
                    },
                    {
                      label: 'Eliminar pago',
                      icon: Trash2,
                      tone: 'danger',
                      disabled: bloqueadoPorEntrega || isBusy,
                      onSelect: () => onEliminarPago(pago),
                    },
                  ]

                  return (
                    <li className="pedido-detalle-pago" key={pago.id}>
                      <span className="pedido-detalle-pago__cuenta" title={cuentaNombre}>
                        {cuentaNombre}
                      </span>

                      <span className="pedido-detalle-pago__fecha">{fecha}</span>

                      <span className="pedido-detalle-pago__monto">
                        {formatCLP(pago.monto)}
                      </span>

                      <span className="pedido-detalle-pago__acciones">
                        <RowActionsMenu
                          label={`Acciones para el pago de ${cuentaNombre} del ${fecha}`}
                          items={acciones}
                          disabled={isBusy}
                        />
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
