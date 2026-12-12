import { Modal } from '../../components/Modal'
import type { TipoPrenda } from './tipos-prenda-api'

type DeleteTipoPrendaModalProps = {
  tipoPrenda: TipoPrenda
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DeleteTipoPrendaModal({
  tipoPrenda,
  isDeleting,
  onClose,
  onConfirm,
}: DeleteTipoPrendaModalProps) {
  return (
    <Modal
      title="Eliminar tipo de prenda"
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
        <p className="confirm__text">
          ¿Estás seguro de que deseas eliminar este tipo de prenda y su plantilla de medidas?
        </p>
        <p className="confirm__subject">{tipoPrenda.nombre}</p>
      </div>
    </Modal>
  )
}
