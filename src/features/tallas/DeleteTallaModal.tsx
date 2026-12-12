import { Modal } from '../../components/Modal'
import type { Talla } from './tallas-api'

type DeleteTallaModalProps = {
  talla: Talla
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DeleteTallaModal({ talla, isDeleting, onClose, onConfirm }: DeleteTallaModalProps) {
  return (
    <Modal
      title="Eliminar talla"
      isBusy={isDeleting}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isDeleting}>
            Cancelar
          </button>

          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={isDeleting}>
            {isDeleting ? 'Eliminando…' : 'Eliminar'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">¿Estás seguro de que deseas eliminar esta talla?</p>
        <p className="confirm__subject">{talla.nombre}</p>
      </div>
    </Modal>
  )
}
