import { Modal } from '../../components/Modal'
import type { Empresa } from './empresas-api'

type DeleteEmpresaModalProps = {
  empresa: Empresa
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DeleteEmpresaModal({
  empresa,
  isDeleting,
  onClose,
  onConfirm,
}: DeleteEmpresaModalProps) {
  return (
    <Modal
      title="Eliminar empresa"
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
        <p className="confirm__text">¿Estás seguro de que deseas eliminar esta empresa?</p>
        <p className="confirm__subject">{empresa.nombre}</p>
      </div>
    </Modal>
  )
}
