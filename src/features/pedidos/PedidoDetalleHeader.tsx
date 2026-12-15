import { Check, Pencil, Printer, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react'
import { Link } from 'react-router'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { PedidoDetalle } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'

type PedidoDetalleHeaderProps = {
  detalle: PedidoDetalle
  isBusy: boolean
  entregarDeshabilitado: boolean
  canDelete: boolean
  eliminarDeshabilitado: boolean
  onPrint: () => void
  onEdit: () => void
  onToggleActivo: () => void
  onDelete: () => void
  onEntregar: () => void
}

/**
 * Cabecera del detalle: regreso al listado, número permanente, estado general,
 * menú de tres puntos y acción principal para marcar el pedido como entregado.
 */
export function PedidoDetalleHeader({
  detalle,
  isBusy,
  entregarDeshabilitado,
  canDelete,
  eliminarDeshabilitado,
  onPrint,
  onEdit,
  onToggleActivo,
  onDelete,
  onEntregar,
}: PedidoDetalleHeaderProps) {
  const numero = formatNumeroPedido(detalle.numeroPedido)

  const acciones: RowMenuItem[] = [
    {
      label: 'Imprimir pedido',
      icon: Printer,
      disabled: isBusy,
      onSelect: onPrint,
    },
    {
      label: 'Editar pedido',
      icon: Pencil,
      disabled: isBusy,
      onSelect: onEdit,
    },
    {
      label: detalle.activo ? 'Desactivar pedido' : 'Reactivar pedido',
      icon: detalle.activo ? ToggleLeft : ToggleRight,
      disabled: isBusy,
      onSelect: onToggleActivo,
    },
  ]

  if (canDelete) {
    acciones.push({
      label: 'Eliminar pedido',
      icon: Trash2,
      tone: 'danger',
      disabled: isBusy || eliminarDeshabilitado,
      onSelect: onDelete,
    })
  }

  return (
    <>
      <Link to="/pedidos" className="btn btn--ghost btn--sm pedido-detalle__volver">
        {'< Volver a pedidos'}
      </Link>

      <header className="page-head pedido-detalle__head">
        <div className="pedido-detalle__title-block">
          <div className="pedido-detalle__title-row">
            <h1 className="page-head__title">{numero}</h1>

            <span className={detalle.entregado ? 'pill pill--new' : 'pill pill--used'}>
              {detalle.entregado ? 'Entregado' : 'Pendiente'}
            </span>

            {!detalle.activo && <span className="pill pill--neutral">Inactivo</span>}

            <RowActionsMenu
              label={`Más acciones del pedido ${numero}`}
              items={acciones}
              disabled={isBusy}
            />
          </div>

          <p className="page-head__text">{detalle.nombreCliente}</p>
        </div>

        {detalle.entregado ? (
          <button
            type="button"
            className="btn btn--secondary"
            disabled
            title="El pedido ya fue entregado."
          >
            <Check size={16} strokeWidth={2} aria-hidden="true" />
            Pedido entregado
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary"
            onClick={onEntregar}
            disabled={isBusy || entregarDeshabilitado}
          >
            <Check size={16} strokeWidth={2} aria-hidden="true" />
            Marcar como entregado
          </button>
        )}
      </header>
    </>
  )
}
