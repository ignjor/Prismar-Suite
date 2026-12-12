import { Modal } from '../../components/Modal'
import type { AdminUser } from './users-api'

type DeleteUserModalProps = {
  user: AdminUser
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DeleteUserModal({ user, isDeleting, onClose, onConfirm }: DeleteUserModalProps) {
  return (
    <Modal
      title="Eliminar usuario"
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
        <p className="confirm__text">¿Estás seguro de que deseas eliminar este usuario?</p>
        <p className="confirm__subject">
          {user.nombre} {user.apellido}
          <br />
          {user.email}
        </p>
        <p className="confirm__text">
          Se eliminará su cuenta de acceso. Los registros históricos de la empresa no se borran.
        </p>
      </div>
    </Modal>
  )
}
