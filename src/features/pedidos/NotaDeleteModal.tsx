import { Modal } from '../../components/Modal'
import type { NotaPedido } from './notas-api'

type NotaDeleteModalProps = {
  nota: Pick<NotaPedido, 'titulo' | 'texto'>
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

/** Confirmación de eliminación física de una nota del taller. */
export function NotaDeleteModal({
  nota,
  isDeleting,
  onClose,
  onConfirm,
}: NotaDeleteModalProps) {
  return (
    <Modal
      title="Eliminar nota"
      isBusy={isDeleting}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancelar
          </button>

          <button
            type="button"
            className="btn btn--danger"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? 'Eliminando…' : 'Eliminar nota'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          Se eliminará <strong>definitivamente</strong> esta nota. Esta acción no se puede
          deshacer y liberará un espacio para crear otra nota.
        </p>

        <p className="confirm__subject">{nota.titulo}</p>

        <p className="confirm__text pedido-nota-delete__texto">{nota.texto}</p>
      </div>
    </Modal>
  )
}
