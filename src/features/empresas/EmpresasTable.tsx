import { Pencil, Trash2 } from 'lucide-react'

import { RowActionsMenu } from '../../components/RowActionsMenu'
import type { Empresa } from './empresas-api'

type EmpresasTableProps = {
  empresas: Empresa[]
  canManage: boolean
  isBusy: boolean
  onEdit: (empresa: Empresa) => void
  onDelete: (empresa: Empresa) => void
}

export function EmpresasTable({
  empresas,
  canManage,
  isBusy,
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
          {empresas.map((empresa) => (
            <tr key={empresa.id}>
              <td>
                <span className="cell-primary">{empresa.nombre}</span>
              </td>

              {canManage && (
                <td className="is-actions">
                  <RowActionsMenu
                    label={`Acciones para la empresa ${empresa.nombre}`}
                    items={[
                      {
                        label: 'Editar empresa',
                        icon: Pencil,
                        onSelect: () => onEdit(empresa),
                      },
                      {
                        label: 'Eliminar empresa',
                        icon: Trash2,
                        tone: 'danger',
                        onSelect: () => onDelete(empresa),
                      },
                    ]}
                    disabled={isBusy}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
