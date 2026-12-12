import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Pencil,
  Trash2,
} from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { TipoPrenda, TipoPrendaReorderAction } from './tipos-prenda-api'

type TiposPrendaTableProps = {
  tiposPrenda: TipoPrenda[]
  orderedIds: string[]
  canManage: boolean
  isBusy: boolean
  onMove: (tipoPrenda: TipoPrenda, action: TipoPrendaReorderAction) => void
  onEdit: (tipoPrenda: TipoPrenda) => void
  onDelete: (tipoPrenda: TipoPrenda) => void
}

export function TiposPrendaTable({
  tiposPrenda,
  orderedIds,
  canManage,
  isBusy,
  onMove,
  onEdit,
  onDelete,
}: TiposPrendaTableProps) {
  return (
    <div className="table-scroll">
      <table className="data-table tipos-prenda-table">
        <thead>
          <tr>
            <th scope="col">Tipo de prenda</th>
            <th scope="col">Medidas</th>
            {canManage && (
              <th scope="col" className="is-actions">
                Acciones
              </th>
            )}
          </tr>
        </thead>

        <tbody>
          {tiposPrenda.map((tipoPrenda) => {
            const position = orderedIds.indexOf(tipoPrenda.id)
            const isFirst = position <= 0
            const isLast = position === orderedIds.length - 1

            const actions: RowMenuItem[] = [
              {
                label: 'Subir',
                icon: ArrowUp,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(tipoPrenda, 'up'),
              },
              {
                label: 'Bajar',
                icon: ArrowDown,
                disabled: isLast || isBusy,
                onSelect: () => onMove(tipoPrenda, 'down'),
              },
              {
                label: 'Subir al principio',
                icon: ArrowUpToLine,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(tipoPrenda, 'first'),
              },
              {
                label: 'Bajar al final',
                icon: ArrowDownToLine,
                disabled: isLast || isBusy,
                onSelect: () => onMove(tipoPrenda, 'last'),
              },
              {
                label: 'Editar tipo de prenda',
                icon: Pencil,
                disabled: isBusy,
                onSelect: () => onEdit(tipoPrenda),
              },
              {
                label: 'Eliminar tipo de prenda',
                icon: Trash2,
                tone: 'danger',
                disabled: isBusy,
                onSelect: () => onDelete(tipoPrenda),
              },
            ]

            return (
              <tr key={tipoPrenda.id}>
                <td>
                  <span className="cell-primary">{tipoPrenda.nombre}</span>
                </td>

                <td>
                  {tipoPrenda.medidas.length > 0 ? (
                    <ul className="tipos-prenda-medidas">
                      {tipoPrenda.medidas.map((medida) => (
                        <li key={medida}>
                          <span className="pill pill--neutral">{medida}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="cell-muted">Sin medidas</span>
                  )}
                </td>

                {canManage && (
                  <td className="is-actions">
                    <RowActionsMenu
                      label={`Acciones para el tipo de prenda ${tipoPrenda.nombre}`}
                      items={actions}
                      disabled={isBusy}
                    />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
