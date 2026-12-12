import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Pencil,
  Trash2,
} from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { Talla, TallaReorderAction } from './tallas-api'

type TallasTableProps = {
  tallas: Talla[]
  orderedIds: string[]
  canManage: boolean
  isBusy: boolean
  onMove: (talla: Talla, action: TallaReorderAction) => void
  onEdit: (talla: Talla) => void
  onDelete: (talla: Talla) => void
}

export function TallasTable({
  tallas,
  orderedIds,
  canManage,
  isBusy,
  onMove,
  onEdit,
  onDelete,
}: TallasTableProps) {
  return (
    <div className="table-scroll">
      <table className="data-table tallas-table">
        <thead>
          <tr>
            <th scope="col">Talla</th>
            {canManage && (
              <th scope="col" className="is-actions">
                Acciones
              </th>
            )}
          </tr>
        </thead>

        <tbody>
          {tallas.map((talla) => {
            const position = orderedIds.indexOf(talla.id)
            const isFirst = position <= 0
            const isLast = position === orderedIds.length - 1

            const actions: RowMenuItem[] = [
              {
                label: 'Subir',
                icon: ArrowUp,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(talla, 'up'),
              },
              {
                label: 'Bajar',
                icon: ArrowDown,
                disabled: isLast || isBusy,
                onSelect: () => onMove(talla, 'down'),
              },
              {
                label: 'Subir al principio',
                icon: ArrowUpToLine,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(talla, 'first'),
              },
              {
                label: 'Bajar al final',
                icon: ArrowDownToLine,
                disabled: isLast || isBusy,
                onSelect: () => onMove(talla, 'last'),
              },
              {
                label: 'Editar talla',
                icon: Pencil,
                disabled: isBusy,
                onSelect: () => onEdit(talla),
              },
              {
                label: 'Eliminar talla',
                icon: Trash2,
                tone: 'danger',
                disabled: isBusy,
                onSelect: () => onDelete(talla),
              },
            ]

            return (
              <tr key={talla.id}>
                <td>
                  <span className="cell-primary">{talla.nombre}</span>
                </td>

                {canManage && (
                  <td className="is-actions">
                    <RowActionsMenu
                      label={`Acciones para la talla ${talla.nombre}`}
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
