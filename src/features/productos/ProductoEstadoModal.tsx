import { Modal } from '../../components/Modal'
import type { Producto } from './productos-api'

type ProductoEstadoModalProps = {
  producto: Producto
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

/** Confirmación de desactivación o reactivación. No elimina ningún dato. */
export function ProductoEstadoModal({
  producto,
  isPending,
  onClose,
  onConfirm,
}: ProductoEstadoModalProps) {
  const seDesactiva = producto.activo

  return (
    <Modal
      title={seDesactiva ? 'Desactivar producto' : 'Reactivar producto'}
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
                ? 'Desactivar producto'
                : 'Reactivar producto'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          {seDesactiva
            ? 'El producto dejará de estar disponible para operaciones nuevas. Sus tallas, precios y stock se conservan y podrás reactivarlo cuando quieras.'
            : 'El producto volverá a estar disponible para operaciones nuevas con las mismas tallas, precios y stock.'}
        </p>

        <p className="confirm__subject">{producto.nombre}</p>
      </div>
    </Modal>
  )
}
