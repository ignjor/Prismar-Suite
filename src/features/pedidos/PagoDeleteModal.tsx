import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'

export type PagoEliminar = {
  id?: string
  cuentaNombre: string
  monto: number
}

type PagoDeleteModalProps = {
  pago: PagoEliminar
  onClose: () => void
  onConfirm: () => void
}

/**
 * Confirmación de eliminación de un pago. Si el pago ya existe en la base de
 * datos se anulará lógicamente al guardar el pedido; si aún es un borrador
 * local, solo se quita del estado del formulario.
 */
export function PagoDeleteModal({ pago, onClose, onConfirm }: PagoDeleteModalProps) {
  const esNuevo = !pago.id

  return (
    <Modal
      title="Eliminar pago"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancelar
          </button>

          <button type="button" className="btn btn--danger" onClick={onConfirm}>
            Eliminar pago
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          ¿Estás seguro de que deseas eliminar este pago? Dejará de contabilizarse en el total
          abonado del pedido.
        </p>

        <p className="confirm__subject">
          {pago.cuentaNombre} · {formatCLP(pago.monto)}
        </p>

        <div className="banner banner--warning" role="note">
          <span>
            {esNuevo
              ? 'El pago aún no ha sido guardado: se quitará de este pedido.'
              : 'El pago se conservará en el historial como anulado. El cambio se guardará al pulsar «Guardar pedido».'}
          </span>
        </div>
      </div>
    </Modal>
  )
}
