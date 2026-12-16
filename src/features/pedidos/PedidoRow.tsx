import { Eye, Pencil, Printer, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import type { PedidoListado } from './pedidos-api'
import {
  formatFechaEntrega,
  formatNumeroPedido,
  formatPhoneForDisplay,
  tiempoRestante,
  type TonoTiempo,
} from './pedido-utils'

type PedidoRowProps = {
  pedido: PedidoListado
  hoy: string
  isBusy: boolean
  canDelete: boolean
  onView: () => void
  onEdit: () => void
  onPrint: () => void
  onToggleActivo: () => void
  onDelete: () => void
}

const TONO_CLASE: Record<TonoTiempo, string> = {
  neutral: 'pedido-tiempo--neutral',
  soon: 'pedido-tiempo--soon',
  warning: 'pedido-tiempo--warning',
  urgent: 'pedido-tiempo--urgent',
}

/**
 * Fila compacta del listado. No muestra productos ni medidas: solo los datos
 * solicitados, el total agregado y las acciones autorizadas.
 */
export function PedidoRow({
  pedido,
  hoy,
  isBusy,
  canDelete,
  onView,
  onEdit,
  onPrint,
  onToggleActivo,
  onDelete,
}: PedidoRowProps) {
  const tiempo = tiempoRestante(pedido.fechaEntrega, hoy)
  const numero = formatNumeroPedido(pedido.numeroPedido)

  const acciones: RowMenuItem[] = [
    {
      label: 'Ver pedido',
      icon: Eye,
      onSelect: onView,
    },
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
      label: pedido.activo ? 'Desactivar pedido' : 'Reactivar pedido',
      icon: pedido.activo ? ToggleLeft : ToggleRight,
      disabled: isBusy,
      onSelect: onToggleActivo,
    },
  ]

  if (canDelete) {
    acciones.push({
      label: 'Eliminar pedido',
      icon: Trash2,
      tone: 'danger',
      disabled: isBusy,
      onSelect: onDelete,
    })
  }

  return (
    <li className="pedido-row">
      <div className="pedido-row__cliente">
        <span className="pedido-row__nombre">{pedido.nombreCliente}</span>
        <span className="pedido-row__telefono">
          {formatPhoneForDisplay(pedido.telefonoCliente)}
        </span>
      </div>

      <div className="pedido-row__entrega">
        <span className="pedido-row__fecha">{formatFechaEntrega(pedido.fechaEntrega)}</span>

        {pedido.entregado ? (
          <span className="pedido-tiempo pedido-tiempo--entregado">Pedido Entregado</span>
        ) : (
          <span className={`pedido-tiempo ${TONO_CLASE[tiempo.tono]}`}>{tiempo.texto}</span>
        )}
      </div>

      <div className="pedido-row__empresa">
        {pedido.empresaNombre ? (
          <span className="pedido-row__empresa-nombre">{pedido.empresaNombre}</span>
        ) : (
          <span className="pedido-row__vacio">Sin empresa</span>
        )}
      </div>

      <div className="pedido-row__total">{formatCLP(pedido.total)}</div>

      <div className="pedido-row__estado">
        <span className={pedido.entregado ? 'pill pill--new' : 'pill pill--used'}>
          {pedido.entregado ? 'Entregado' : 'Pendiente'}
        </span>
      </div>

      <div className="pedido-row__actions">
        <span className="pedido-row__numero">{numero}</span>

        <RowActionsMenu
          label={`Acciones para el pedido ${numero} de ${pedido.nombreCliente}`}
          items={acciones}
          disabled={isBusy}
        />
      </div>
    </li>
  )
}
