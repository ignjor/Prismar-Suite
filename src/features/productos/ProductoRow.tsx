import { ChevronRight, Eye, Pencil, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { Empresa } from '../empresas/empresas-api'
import type { Talla } from '../tallas/tallas-api'
import type { TipoPrenda } from '../tipos-prenda/tipos-prenda-api'
import { ProductoVariantesDetail } from './ProductoVariantesDetail'
import type { Producto, ProductoVariante } from './productos-api'

type ProductoRowProps = {
  producto: Producto
  tipo: TipoPrenda | null
  empresa: Empresa | null
  variantes: ProductoVariante[]
  tallas: Talla[]
  isExpanded: boolean
  isBusy: boolean
  canDelete: boolean
  onToggle: () => void
  onEdit: () => void
  onToggleActivo: () => void
  onDelete: () => void
}

/**
 * Fila de producto. El estado normal muestra nombre, tipo de prenda con sus
 * medidas y empresa; el detalle de tallas, precios y stock solo aparece al
 * expandir. Las acciones respetan el rol y PostgreSQL vuelve a autorizarlas.
 */
export function ProductoRow({
  producto,
  tipo,
  empresa,
  variantes,
  tallas,
  isExpanded,
  isBusy,
  canDelete,
  onToggle,
  onEdit,
  onToggleActivo,
  onDelete,
}: ProductoRowProps) {
  const detalleId = `producto-detalle-${producto.id}`

  const acciones: RowMenuItem[] = [
    {
      label: isExpanded ? 'Ocultar detalle' : 'Ver producto',
      icon: Eye,
      onSelect: onToggle,
    },
    {
      label: 'Editar producto',
      icon: Pencil,
      disabled: isBusy,
      onSelect: onEdit,
    },
    {
      label: producto.activo ? 'Desactivar producto' : 'Reactivar producto',
      icon: producto.activo ? ToggleLeft : ToggleRight,
      disabled: isBusy,
      onSelect: onToggleActivo,
    },
  ]

  if (canDelete) {
    acciones.push({
      label: 'Eliminar producto',
      icon: Trash2,
      tone: 'danger',
      disabled: isBusy,
      onSelect: onDelete,
    })
  }

  return (
    <li
      className={isExpanded ? 'producto is-expanded' : 'producto'}
      data-producto-id={producto.id}
    >
      <div className="producto__row">
        <div className="producto__main">
          <button
            type="button"
            className="producto__toggle"
            aria-expanded={isExpanded}
            aria-controls={detalleId}
            onClick={onToggle}
          >
            <ChevronRight
              size={15}
              strokeWidth={2}
              className={isExpanded ? 'producto__chevron is-open' : 'producto__chevron'}
              aria-hidden="true"
            />

            <span className="producto__nombre">{producto.nombre}</span>
          </button>

          {!producto.activo && <span className="pill pill--neutral">Inactivo</span>}
        </div>

        <div className="producto__tipo">
          <span className="producto__label">Tipo de prenda</span>

          {tipo ? (
            <span className="producto__tipo-body">
              <span className="producto__tipo-nombre">{tipo.nombre}</span>

              {tipo.medidas.length > 0 && (
                <span className="producto__tipo-medidas">{tipo.medidas.join(' · ')}</span>
              )}
            </span>
          ) : (
            <span className="producto__vacio">Sin tipo de prenda</span>
          )}
        </div>

        <div className="producto__empresa">
          <span className="producto__label">Empresa</span>

          <span className={empresa ? 'producto__empresa-nombre' : 'producto__vacio'}>
            {empresa?.nombre ?? 'Sin empresa asignada'}
          </span>
        </div>

        <div className="producto__actions">
          <RowActionsMenu
            label={`Acciones para el producto ${producto.nombre}`}
            items={acciones}
            disabled={isBusy}
          />
        </div>
      </div>

      {isExpanded && (
        <ProductoVariantesDetail
          detalleId={detalleId}
          variantes={variantes}
          tallas={tallas}
        />
      )}
    </li>
  )
}
