import { Modal } from '../../components/Modal'
import type { PedidoListado } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'

type PedidoDeleteModalProps = {
  pedido: Pick<PedidoListado, 'numeroPedido' | 'nombreCliente'>
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

/**
 * Eliminación definitiva, solo para Admin. La FK ON DELETE CASCADE elimina las
 * líneas; el número de pedido nunca se reutiliza.
 */
export function PedidoDeleteModal({
  pedido,
  isDeleting,
  onClose,
  onConfirm,
}: PedidoDeleteModalProps) {
  return (
    <Modal
      title="Eliminar pedido"
      isBusy={isDeleting}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isDeleting}>
            Cancelar
          </button>

          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={isDeleting}>
            {isDeleting ? 'Eliminando…' : 'Eliminar definitivamente'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          Se eliminará <strong>definitivamente</strong> este pedido junto con todos sus
          productos. Esta acción no se puede deshacer y el número no volverá a utilizarse.
        </p>

        <p className="confirm__subject">
          {formatNumeroPedido(pedido.numeroPedido)} · {pedido.nombreCliente}
        </p>

        <div className="banner banner--warning" role="note">
          <span>
            Si solo quieres ocultarlo, desactívalo: conserva los datos y permite reactivarlo.
          </span>
        </div>
      </div>
    </Modal>
  )
}
