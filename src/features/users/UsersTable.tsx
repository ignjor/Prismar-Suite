import { Pencil, Trash2 } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { ROLE_LABELS } from '../auth/roles'
import type { AdminUser } from './users-api'

type UsersTableProps = {
  users: AdminUser[]
  currentUserId: string
  isBusy: boolean
  onEdit: (user: AdminUser) => void
  onDelete: (user: AdminUser) => void
}

export function UsersTable({
  users,
  currentUserId,
  isBusy,
  onEdit,
  onDelete,
}: UsersTableProps) {
  return (
    <div className="table-scroll">
      <table className="data-table users-table">
        <thead>
          <tr>
            <th scope="col">Usuario</th>
            <th scope="col">Correo electrónico</th>
            <th scope="col">Rol</th>
            <th scope="col" className="is-actions">
              Acciones
            </th>
          </tr>
        </thead>

        <tbody>
          {users.map((user) => {
            const isCurrentUser = user.id === currentUserId
            const actions: RowMenuItem[] = [
              {
                label: 'Editar usuario',
                icon: Pencil,
                onSelect: () => onEdit(user),
              },
            ]

            if (!isCurrentUser) {
              actions.push({
                label: 'Eliminar usuario',
                icon: Trash2,
                tone: 'danger',
                onSelect: () => onDelete(user),
              })
            }

            return (
              <tr key={user.id}>
                <td>
                  <span className="cell-primary">
                    {user.nombre} {user.apellido}
                  </span>
                  {isCurrentUser && <span className="cell-secondary">Tú</span>}
                </td>

                <td>
                  <span className="cell-email">{user.email}</span>
                </td>

                <td>
                  <span className={`role-pill role-pill--${user.role}`}>
                    {ROLE_LABELS[user.role]}
                  </span>
                </td>

                <td className="is-actions">
                  <RowActionsMenu
                    label={`Acciones para ${user.nombre} ${user.apellido}`}
                    items={actions}
                    disabled={isBusy}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
