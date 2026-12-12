import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'

import { Modal } from '../../components/Modal'
import type { Talla } from '../tallas/tallas-api'

type TallasSelectModalProps = {
  /** Tallas del catálogo, ya ordenadas por `"order"`. */
  tallas: Talla[]
  /** Tallas que el producto ya tiene agregadas; no se vuelven a seleccionar. */
  ocupadas: Set<string>
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  onConfirm: (tallaIds: string[]) => void
  onClose: () => void
}

/**
 * Selección múltiple de tallas para el formulario de producto. Solo agrega:
 * quitar una talla se hace desde la fila de la variante (con los permisos del
 * rol). Las tallas ya presentes aparecen deshabilitadas.
 */
export function TallasSelectModal({
  tallas,
  ocupadas,
  isLoading,
  errorMessage,
  onRetry,
  onConfirm,
  onClose,
}: TallasSelectModalProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleTallas = useMemo(() => {
    if (!normalizedSearch) return tallas

    return tallas.filter((talla) =>
      talla.nombre.toLocaleLowerCase('es').includes(normalizedSearch),
    )
  }, [tallas, normalizedSearch])

  const toggleTalla = (tallaId: string) => {
    setSelectedIds((current) =>
      current.includes(tallaId)
        ? current.filter((id) => id !== tallaId)
        : [...current, tallaId],
    )
  }

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="selector__skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando tallas…</span>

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

    if (tallas.length === 0) {
      return (
        <p className="selector__empty">
          Todavía no hay tallas en el catálogo. Crea una talla antes de asignar precios.
        </p>
      )
    }

    if (visibleTallas.length === 0) {
      return <p className="selector__empty">Ninguna talla coincide con la búsqueda.</p>
    }

    return (
      <ul className="selector__list">
        {visibleTallas.map((talla) => {
          const isOcupada = ocupadas.has(talla.id)
          const isSelected = selectedIds.includes(talla.id)

          return (
            <li key={talla.id}>
              <button
                type="button"
                className={
                  isSelected ? 'selector__item selector__item--multi is-selected' : 'selector__item selector__item--multi'
                }
                aria-pressed={isSelected}
                disabled={isOcupada}
                onClick={() => toggleTalla(talla.id)}
              >
                <span className="selector__mark" aria-hidden="true">
                  {isSelected && <Check size={12} strokeWidth={2.5} />}
                </span>

                <span className="selector__item-body">
                  <span className="selector__item-name">{talla.nombre}</span>
                  {isOcupada && <span className="selector__item-detail">Ya agregada</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Modal
      title="Agregar tallas"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancelar
          </button>

          <button
            type="button"
            className="btn btn--primary"
            disabled={selectedIds.length === 0}
            onClick={() => onConfirm(selectedIds)}
          >
            {selectedIds.length === 0
              ? 'Agregar tallas'
              : `Agregar ${selectedIds.length} ${selectedIds.length === 1 ? 'talla' : 'tallas'}`}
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
            placeholder="Buscar talla"
            aria-label="Buscar talla por nombre"
            autoComplete="off"
            data-autofocus
          />
        </div>

        {renderContent()}
      </div>
    </Modal>
  )
}
