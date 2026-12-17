import { useId, useMemo, useState } from 'react'
import { ChevronDown, Plus, Search } from 'lucide-react'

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

type GrupoProducto = {
  key: string
  nombre: string
  empresa: string | null
  variantes: VarianteSeleccionable[]
}

/**
 * Agrupa las variantes del mismo producto base para la lista visual. La clave
 * incluye el identificador y los datos de referencia para no fusionar
 * registros que no correspondan exactamente a la misma prenda.
 */
function agruparVariantes(items: VarianteSeleccionable[]): GrupoProducto[] {
  const grupos = new Map<string, GrupoProducto>()

  for (const item of items) {
    const key = [item.productoId, item.nombre, item.empresa ?? '', item.tipoPrenda ?? ''].join(
      '\u0000',
    )
    const grupo = grupos.get(key)

    if (grupo) {
      grupo.variantes.push(item)
    } else {
      grupos.set(key, {
        key,
        nombre: item.nombre,
        empresa: item.empresa,
        variantes: [item],
      })
    }
  }

  return Array.from(grupos.values())
}

type PedidoProductoSelectModalProps = {
  items: VarianteSeleccionable[]
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  onSelect: (item: VarianteSeleccionable) => void
  onClose: () => void
  title?: string
  emptyMessage?: string
}

/**
 * Selector de producto y talla para el pedido. Las variantes de una misma
 * prenda se agrupan para elegir la talla exacta; cada selección conserva el
 * producto y la variante originales, con su precio propio.
 */
export function PedidoProductoSelectModal({
  items,
  isLoading,
  errorMessage,
  onRetry,
  onSelect,
  onClose,
  title = 'Agregar producto al pedido',
  emptyMessage = 'No hay productos activos con tallas. Crea un producto y sus variantes antes de agregarlo a un pedido.',
}: PedidoProductoSelectModalProps) {
  const baseId = useId()
  const [searchTerm, setSearchTerm] = useState('')
  const [grupoAbierto, setGrupoAbierto] = useState<string | null>(null)

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const grupos = useMemo(() => agruparVariantes(items), [items])

  const gruposVisibles = useMemo(() => {
    if (!normalizedSearch) return grupos

    return grupos
      .map((grupo) => ({
        ...grupo,
        variantes: grupo.variantes.filter((item) =>
          `${item.nombre} ${item.empresa ?? ''} ${item.talla}`
            .toLocaleLowerCase('es')
            .includes(normalizedSearch),
        ),
      }))
      .filter((grupo) => grupo.variantes.length > 0)
  }, [grupos, normalizedSearch])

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
      return <p className="selector__empty">{emptyMessage}</p>
    }

    if (gruposVisibles.length === 0) {
      return <p className="selector__empty">Ningún producto coincide con la búsqueda.</p>
    }

    return (
      <ul className="selector__list pedido-selector">
        {gruposVisibles.map((grupo) => {
          const abierto = grupoAbierto === grupo.key
          const panelId = `${baseId}-${grupo.variantes[0].varianteId}`
          const tallas = grupo.variantes.map((item) => item.talla)

          return (
            <li
              className={
                abierto ? 'pedido-selector__group is-open' : 'pedido-selector__group'
              }
              key={grupo.key}
            >
              <button
                type="button"
                className="pedido-selector__group-head"
                aria-expanded={abierto}
                aria-controls={panelId}
                onClick={() => setGrupoAbierto(abierto ? null : grupo.key)}
              >
                <span className="selector__item-body">
                  <span className="selector__item-name">{grupo.nombre}</span>

                  {grupo.empresa && (
                    <span className="selector__item-detail">{grupo.empresa}</span>
                  )}

                  <span className="pedido-selector__tallas">
                    {tallas.length === 1 ? 'Talla disponible' : 'Tallas disponibles'}:{' '}
                    {tallas.join(' · ')}
                  </span>
                </span>

                <ChevronDown
                  size={15}
                  strokeWidth={2}
                  className="pedido-selector__chevron"
                  aria-hidden="true"
                />
              </button>

              <div className="pedido-selector__variantes" id={panelId} hidden={!abierto}>
                {grupo.variantes.map((item) => (
                  <button
                    type="button"
                    className="pedido-selector__talla"
                    key={item.varianteId}
                    onClick={() => onSelect(item)}
                  >
                    <span className="pedido-selector__talla-name">Talla {item.talla}</span>
                    <span className="pedido-selector__talla-precio">
                      {formatCLP(item.precio)}
                    </span>
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                ))}
              </div>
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
            aria-label="Buscar producto por nombre, empresa o talla"
            autoComplete="off"
            data-autofocus
          />
        </div>

        {renderContent()}
      </div>
    </Modal>
  )
}
