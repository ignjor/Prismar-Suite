import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'

export type PagoEliminar = {
  id?: string
  cuentaNombre: string
  monto: number
}

type PagoDeleteModalProps = {
  pago: PagoEliminar
  /** Deshabilita las acciones y bloquea el cierre mientras se elimina. */
  isBusy?: boolean
  /** Reemplaza el aviso inferior cuando la eliminación se confirma al momento. */
  aviso?: string
  onClose: () => void
  onConfirm: () => void
}

/**
 * Confirmación de eliminación de un pago. Si el pago ya existe en la base de
 * datos se eliminará físicamente al guardar el pedido; si aún es un borrador
 * local, solo se quita del estado del formulario.
 */
export function PagoDeleteModal({
  pago,
  isBusy = false,
  aviso,
  onClose,
  onConfirm,
}: PagoDeleteModalProps) {
  const esNuevo = !pago.id
  const textoAviso = aviso ?? (esNuevo
    ? 'El pago aún no ha sido guardado: se quitará de este pedido.'
    : 'El pago se eliminará definitivamente al pulsar «Guardar pedido».')

  return (
    <Modal
      title="Eliminar pago"
      isBusy={isBusy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isBusy}
          >
            Cancelar
          </button>

          <button
            type="button"
            className="btn btn--danger"
            onClick={onConfirm}
            disabled={isBusy}
          >
            {isBusy ? 'Eliminando…' : 'Eliminar pago'}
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
          <span>{textoAviso}</span>
        </div>
      </div>
    </Modal>
  )
}
