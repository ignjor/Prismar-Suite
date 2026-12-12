import { Modal } from '../../components/Modal'
import type { Producto } from './productos-api'

type ProductoDeleteModalProps = {
  producto: Producto
  variantesCount: number
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

/**
 * Eliminación definitiva (solo Admin). Advertir explícitamente que las
 * variantes se eliminan en cascada evita borrados accidentales.
 */
export function ProductoDeleteModal({
  producto,
  variantesCount,
  isDeleting,
  onClose,
  onConfirm,
}: ProductoDeleteModalProps) {
  const variantesTexto =
    variantesCount === 1 ? '1 variante' : `${variantesCount} variantes`

  return (
    <Modal
      title="Eliminar producto"
      isBusy={isDeleting}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isDeleting}>
            Cancelar
          </button>

          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={isDeleting}>
            {isDeleting ? 'Eliminando…' : 'Eliminar definitivamente'}
          </button>
        </>
      }
    >
      <div className="confirm">
        <p className="confirm__text">
          Se eliminará <strong>definitivamente</strong> este producto junto con sus{' '}
          {variantesTexto} (tallas, precios y stock). Esta acción no se puede deshacer.
        </p>

        <p className="confirm__subject">{producto.nombre}</p>

        <div className="banner banner--warning" role="note">
          <span>
            Si solo quieres dejar de ofrecerlo, desactívalo: conserva sus tallas, precios y stock.
          </span>
        </div>
      </div>
    </Modal>
  )
}
