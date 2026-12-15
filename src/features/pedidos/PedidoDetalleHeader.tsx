import { ArrowLeft, MessageCircle, Pencil, Printer, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react'
import { Link } from 'react-router'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { PedidoDetalle } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'

type PedidoDetalleHeaderProps = {
  detalle: PedidoDetalle
  whatsappUrl: string | null
  isBusy: boolean
  canDelete: boolean
  eliminarDeshabilitado: boolean
  onPrint: () => void
  onEdit: () => void
  onToggleActivo: () => void
  onDelete: () => void
}

/**
 * Cabecera del detalle: regreso al listado, número permanente, estado general,
 * menú de tres puntos y envío de WhatsApp al teléfono real del pedido.
 */
export function PedidoDetalleHeader({
  detalle,
  whatsappUrl,
  isBusy,
  canDelete,
  eliminarDeshabilitado,
  onPrint,
  onEdit,
  onToggleActivo,
  onDelete,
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
    <header className="page-head pedido-detalle__head">
      <div className="pedido-detalle__title-group">
        <Link
          to="/pedidos"
          className="btn btn--ghost btn--icon pedido-detalle__back"
          aria-label="Volver al listado de pedidos"
          title="Volver a Pedidos"
        >
          <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>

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

          <p className="pedido-detalle__subtitle">{detalle.nombreCliente}</p>
        </div>
      </div>

      <div className="pedido-detalle__head-actions">
        {whatsappUrl ? (
          <a
            className="btn btn--secondary"
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir WhatsApp con el mensaje predeterminado"
          >
            <MessageCircle size={15} strokeWidth={1.75} aria-hidden="true" />
            Enviar WhatsApp
          </a>
        ) : (
          <button
            type="button"
            className="btn btn--secondary"
            disabled
            title="El pedido no tiene un teléfono válido para WhatsApp."
          >
            <MessageCircle size={15} strokeWidth={1.75} aria-hidden="true" />
            Enviar WhatsApp
          </button>
        )}
      </div>
    </header>
  )
}
