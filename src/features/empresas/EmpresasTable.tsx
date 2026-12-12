import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Pencil,
  Trash2,
} from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { Empresa, EmpresaReorderAction } from './empresas-api'

type EmpresasTableProps = {
  empresas: Empresa[]
  orderedIds: string[]
  canManage: boolean
  isBusy: boolean
  onMove: (empresa: Empresa, action: EmpresaReorderAction) => void
  onEdit: (empresa: Empresa) => void
  onDelete: (empresa: Empresa) => void
}

export function EmpresasTable({
  empresas,
  orderedIds,
  canManage,
  isBusy,
  onMove,
  onEdit,
  onDelete,
}: EmpresasTableProps) {
  return (
    <div className="table-scroll">
      <table className="data-table empresas-table">
        <thead>
          <tr>
            <th scope="col">Empresa</th>
            {canManage && (
              <th scope="col" className="is-actions">
                Acciones
              </th>
            )}
          </tr>
        </thead>

        <tbody>
          {empresas.map((empresa) => {
            const position = orderedIds.indexOf(empresa.id)
            const isFirst = position <= 0
            const isLast = position === orderedIds.length - 1

            const actions: RowMenuItem[] = [
              {
                label: 'Subir',
                icon: ArrowUp,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(empresa, 'up'),
              },
              {
                label: 'Bajar',
                icon: ArrowDown,
                disabled: isLast || isBusy,
                onSelect: () => onMove(empresa, 'down'),
              },
              {
                label: 'Subir al principio',
                icon: ArrowUpToLine,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(empresa, 'first'),
              },
              {
                label: 'Bajar al final',
                icon: ArrowDownToLine,
                disabled: isLast || isBusy,
                onSelect: () => onMove(empresa, 'last'),
              },
              {
                label: 'Editar empresa',
                icon: Pencil,
                disabled: isBusy,
                onSelect: () => onEdit(empresa),
              },
              {
                label: 'Eliminar empresa',
                icon: Trash2,
                tone: 'danger',
                disabled: isBusy,
                onSelect: () => onDelete(empresa),
              },
            ]

            return (
              <tr key={empresa.id}>
                <td>
                  <span className="cell-primary">{empresa.nombre}</span>
                </td>

                {canManage && (
                  <td className="is-actions">
                    <RowActionsMenu
                      label={`Acciones para la empresa ${empresa.nombre}`}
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
