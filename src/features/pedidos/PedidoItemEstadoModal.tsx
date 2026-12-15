import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import type { PedidoItem } from './pedidos-api'

type PedidoItemEstadoModalProps = {
  item: PedidoItem
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

/**
 * Confirmación del cambio de estado de confección de un producto. Solo se
 * modifica pedido_items.completo del producto elegido.
 */
export function PedidoItemEstadoModal({
  item,
  isPending,
  onClose,
  onConfirm,
}: PedidoItemEstadoModalProps) {
  const seCompleta = !item.completo

  return (
    <Modal
      title={seCompleta ? 'Marcar producto como completado' : 'Marcar producto como pendiente'}
      isBusy={isPending}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isPending}>
            Cancelar
          </button>

          <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={isPending}>
            {isPending
              ? 'Guardando…'
              : seCompleta
                ? 'Marcar como completado'
                : 'Marcar como pendiente'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          {seCompleta ? (
            <>
              El producto se marcará como <strong>completado</strong>. No se modifican otros
              productos, cantidades, precios ni el estado de entrega del pedido.
            </>
          ) : (
            <>
              El producto se marcará como <strong>pendiente</strong>. No se modifican otros
              productos, cantidades, precios ni el estado de entrega del pedido.
            </>
          )}
        </p>

        <p className="confirm__subject">
          {item.nombre} · Talla {item.talla} · {item.cantidad}{' '}
          {item.cantidad === 1 ? 'unidad' : 'unidades'} · {formatCLP(item.precio)}
        </p>
      </div>
    </Modal>
  )
}
