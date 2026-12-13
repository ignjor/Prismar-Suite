import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'

export type VarianteSeleccionable = {
  productoId: string
  varianteId: string
  nombre: string
  tipoPrenda: string | null
  empresa: string | null
  talla: string
  precio: number
  medidasTemplate: string[]
}

type PedidoProductoSelectModalProps = {
  items: VarianteSeleccionable[]
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  onSelect: (item: VarianteSeleccionable) => void
  onClose: () => void
}

/**
 * Selector de producto y talla para el pedido. Cada opción es una variante real
 * del catálogo activo; los datos mostrados son solo de referencia, porque la
 * copia histórica la construye PostgreSQL al guardar.
 */
export function PedidoProductoSelectModal({
  items,
  isLoading,
  errorMessage,
  onRetry,
  onSelect,
  onClose,
}: PedidoProductoSelectModalProps) {
  const [searchTerm, setSearchTerm] = useState('')

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleItems = useMemo(() => {
    if (!normalizedSearch) return items

    return items.filter((item) =>
      `${item.nombre} ${item.tipoPrenda ?? ''} ${item.empresa ?? ''} ${item.talla}`
        .toLocaleLowerCase('es')
        .includes(normalizedSearch),
    )
  }, [items, normalizedSearch])

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="selector__skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando productos…</span>

          {[0, 1, 2, 3].map((row) => (
            <span className="skeleton selector__skeleton-row" key={row} aria-hidden="true" />
          ))}
        </div>
      )
    }

    if (errorMessage) {
      return (
        <div className="banner banner--error" role="alert">
          <span>{errorMessage}</span>

          <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      )
    }

    if (items.length === 0) {
      return (
        <p className="selector__empty">
          No hay productos activos con tallas. Crea un producto y sus variantes antes de
          agregarlo a un pedido.
        </p>
      )
    }

    if (visibleItems.length === 0) {
      return <p className="selector__empty">Ningún producto coincide con la búsqueda.</p>
    }

    return (
      <ul className="selector__list">
        {visibleItems.map((item) => (
          <li key={item.varianteId}>
            <button
              type="button"
              className="selector__item"
              onClick={() => onSelect(item)}
            >
              <span className="selector__item-body">
                <span className="selector__item-name">{item.nombre}</span>

                <span className="selector__item-detail">
                  {[item.empresa, item.tipoPrenda, `Talla ${item.talla}`, formatCLP(item.precio)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>

              <Plus size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Modal
      title="Agregar producto al pedido"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn--secondary" onClick={onClose}>
          Cancelar
        </button>
      }
    >
      <div className="selector">
        <div className="selector__search">
          <Search
            size={15}
            strokeWidth={1.75}
            className="selector__search-icon"
            aria-hidden="true"
          />

          <input
            className="input"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar producto, empresa o talla"
            aria-label="Buscar producto por nombre, empresa, tipo de prenda o talla"
            autoComplete="off"
            data-autofocus
          />
        </div>

        {renderContent()}
      </div>
    </Modal>
  )
}
