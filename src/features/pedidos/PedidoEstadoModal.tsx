import { Modal } from '../../components/Modal'
import type { PedidoListado } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'

type PedidoEstadoModalProps = {
  pedido: Pick<PedidoListado, 'numeroPedido' | 'nombreCliente' | 'activo'>
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

/** Confirmación de desactivación o reactivación. No modifica productos. */
export function PedidoEstadoModal({
  pedido,
  isPending,
  onClose,
  onConfirm,
}: PedidoEstadoModalProps) {
  const seDesactiva = pedido.activo

  return (
    <Modal
      title={seDesactiva ? 'Desactivar pedido' : 'Reactivar pedido'}
      isBusy={isPending}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isPending}>
            Cancelar
          </button>

          <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={isPending}>
            {isPending
              ? seDesactiva
                ? 'Desactivando…'
                : 'Reactivando…'
              : seDesactiva
                ? 'Desactivar pedido'
                : 'Reactivar pedido'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          {seDesactiva
            ? 'El pedido dejará de aparecer en Activos, Atrasados y Entregados. Se conservan sus datos, su número y sus productos; podrás reactivarlo cuando quieras.'
            : 'El pedido volverá a la clasificación que le corresponda según su fecha de entrega y su estado de entrega.'}
        </p>

        <p className="confirm__subject">
          {formatNumeroPedido(pedido.numeroPedido)} · {pedido.nombreCliente}
        </p>
      </div>
    </Modal>
  )
}
