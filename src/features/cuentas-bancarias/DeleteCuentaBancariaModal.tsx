import { Modal } from '../../components/Modal'
import type { CuentaBancaria } from './cuentas-bancarias-api'

type DeleteCuentaBancariaModalProps = {
  cuenta: CuentaBancaria
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DeleteCuentaBancariaModal({
  cuenta,
  isDeleting,
  onClose,
  onConfirm,
}: DeleteCuentaBancariaModalProps) {
  return (
    <Modal
      title="Eliminar cuenta bancaria"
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
          ¿Estás seguro de que deseas eliminar esta cuenta bancaria? Solo es posible si no tiene
          pagos asociados.
        </p>
        <p className="confirm__subject">{cuenta.nombre}</p>
      </div>
    </Modal>
  )
}
