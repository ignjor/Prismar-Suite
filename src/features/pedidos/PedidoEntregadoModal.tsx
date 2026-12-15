import { Modal } from '../../components/Modal'
import type { PedidoDetalle } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'

type PedidoEntregadoModalProps = {
  pedido: Pick<PedidoDetalle, 'numeroPedido' | 'nombreCliente' | 'items'>
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

/**
 * Confirmación de entrega global. Solo cambia pedidos.entregado: los estados
 * individuales de los productos se conservan intactos.
 */
export function PedidoEntregadoModal({
  pedido,
  isPending,
  onClose,
  onConfirm,
}: PedidoEntregadoModalProps) {
  const pendientes = pedido.items.filter((item) => !item.completo).length

  return (
    <Modal
      title="Marcar pedido como entregado"
      isBusy={isPending}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isPending}>
            Cancelar
          </button>

          <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={isPending}>
            {isPending ? 'Marcando…' : 'Marcar como entregado'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          El pedido se marcará como <strong>entregado</strong>. El estado de cada producto se
          conserva tal como está: esta acción no marca productos como completos ni modifica
          cantidades, precios o medidas.
        </p>

        {pendientes > 0 && (
          <p className="confirm__text">
            {pendientes === 1
              ? 'Queda 1 producto pendiente que seguirá pendiente después de entregar el pedido.'
              : `Quedan ${pendientes} productos pendientes que seguirán pendientes después de entregar el pedido.`}
          </p>
        )}

        <p className="confirm__subject">
          {formatNumeroPedido(pedido.numeroPedido)} · {pedido.nombreCliente}
        </p>
      </div>
    </Modal>
  )
}
