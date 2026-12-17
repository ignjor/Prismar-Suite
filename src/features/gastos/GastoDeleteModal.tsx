import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import { formatFechaPago } from '../pedidos/pedido-utils'
import type { GastoMesDashboard } from './gastos-api'

type GastoDeleteModalProps = {
  gasto: GastoMesDashboard
  /** Deshabilita las acciones y bloquea el cierre mientras se elimina. */
  isBusy?: boolean
  onClose: () => void
  onConfirm: () => void
}

export function GastoDeleteModal({
  gasto,
  isBusy = false,
  onClose,
  onConfirm,
}: GastoDeleteModalProps) {
  return (
    <Modal
      title="Eliminar gasto"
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
            {isBusy ? 'Eliminando…' : 'Eliminar gasto'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          ¿Estás seguro de que deseas eliminar este gasto? Dejará de contabilizarse en la
          actividad mensual y en la tabla de gastos del mes.
        </p>

        <p className="confirm__subject">
          {gasto.motivo} · {formatCLP(gasto.monto)} · {formatFechaPago(gasto.fechaCargo)}
        </p>

        <div className="banner banner--warning" role="note">
          <span>Esta acción no se puede deshacer.</span>
        </div>
      </div>
    </Modal>
  )
}
