import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'

import { Modal } from '../../components/Modal'

export type SelectorItem = {
  id: string
  nombre: string
  /** Texto secundario opcional, por ejemplo las medidas del tipo de prenda. */
  detalle?: string
}

type ProductoSelectModalProps = {
  title: string
  searchAriaLabel: string
  searchPlaceholder: string
  emptyMessage: string
  clearLabel: string
  items: SelectorItem[]
  selectedId: string | null
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  onSelect: (id: string | null) => void
  onClose: () => void
}

/**
 * Modal de selección simple reutilizado por Empresa y Tipo de prenda. El
 * catálogo llega ya ordenado por su `"order"` y el buscador filtra sin alterar
 * ese orden. Seleccionar un elemento cierra el modal desde el componente padre.
 */
export function ProductoSelectModal({
  title,
  searchAriaLabel,
  searchPlaceholder,
  emptyMessage,
  clearLabel,
  items,
  selectedId,
  isLoading,
  errorMessage,
  onRetry,
  onSelect,
  onClose,
}: ProductoSelectModalProps) {
  const [searchTerm, setSearchTerm] = useState('')

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleItems = useMemo(() => {
    if (!normalizedSearch) return items

    return items.filter((item) =>
      `${item.nombre} ${item.detalle ?? ''}`.toLocaleLowerCase('es').includes(normalizedSearch),
    )
  }, [items, normalizedSearch])

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="selector__skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando opciones…</span>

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

    if (visibleItems.length === 0) {
      return (
        <p className="selector__empty">
          {normalizedSearch ? 'Ninguna opción coincide con la búsqueda.' : emptyMessage}
        </p>
      )
    }

    return (
      <ul className="selector__list">
        {visibleItems.map((item) => {
          const isSelected = item.id === selectedId

          return (
            <li key={item.id}>
              <button
                type="button"
                className={isSelected ? 'selector__item is-selected' : 'selector__item'}
                aria-pressed={isSelected}
                onClick={() => onSelect(item.id)}
              >
                <span className="selector__item-body">
                  <span className="selector__item-name">{item.nombre}</span>
                  {item.detalle && <span className="selector__item-detail">{item.detalle}</span>}
                </span>

                <Check
                  size={15}
                  strokeWidth={2}
                  className="selector__item-check"
                  aria-hidden="true"
                />
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          {selectedId && (
            <button
              type="button"
              className="btn btn--danger-quiet selector__clear"
              onClick={() => onSelect(null)}
            >
              {clearLabel}
            </button>
          )}

          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancelar
          </button>
        </>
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
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            autoComplete="off"
            data-autofocus
          />
        </div>

        {renderContent()}
      </div>
    </Modal>
  )
}
