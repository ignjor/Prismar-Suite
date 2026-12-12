import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageUsers } from '../auth/roles'
import { DeleteUserModal } from './DeleteUserModal'
import { UserFormModal } from './UserFormModal'
import { UsersTable } from './UsersTable'
import type { AdminUser } from './users-api'
import type { UserFormValues } from './users-schema'
import {
  useCreateUserMutation,
  useDeleteUserMutation,
  useUpdateUserMutation,
  useUsersQuery,
} from './use-users'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function UsersSkeleton() {
  return (
    <div className="users-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando usuarios…</span>

      {[0, 1, 2, 3].map((row) => (
        <div className="table-skeleton__row" key={row} aria-hidden="true">
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
        </div>
      ))}
    </div>
  )
}

type UsersLoadErrorProps = {
  message: string
  onRetry: () => void
}

function UsersLoadError({ message, onRetry }: UsersLoadErrorProps) {
  return (
    <div className="users-feedback">
      <div className="banner banner--error" role="alert">
        <span>{message}</span>

        <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export function UsersPage() {
  const { session, role } = useAuth()
  const currentUserId = session?.user.id ?? ''
  const isAdmin = canManageUsers(role)

  const usersQuery = useUsersQuery(isAdmin)
  const createMutation = useCreateUserMutation()
  const updateMutation = useUpdateUserMutation()
  const deleteMutation = useDeleteUserMutation()

  const [searchTerm, setSearchTerm] = useState('')
  const [formTarget, setFormTarget] = useState<{ user: AdminUser | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleUsers = useMemo(() => {
    const users = usersQuery.data ?? []

    if (!normalizedSearch) return users

    return users.filter((user) =>
      `${user.nombre} ${user.apellido} ${user.email}`
        .toLocaleLowerCase('es')
        .includes(normalizedSearch),
    )
  }, [usersQuery.data, normalizedSearch])

  const isSaving = createMutation.isPending || updateMutation.isPending

  const handleSave = async (values: UserFormValues) => {
    if (!formTarget) return

    const { user } = formTarget
    const data = {
      nombre: values.nombre.trim(),
      apellido: values.apellido.trim(),
      email: values.email.trim(),
      role: values.role,
    }

    try {
      if (user) {
        await updateMutation.mutateAsync({
          id: user.id,
          ...data,
          password: values.password.length > 0 ? values.password : undefined,
        })
        toast.success('Usuario actualizado.')
      } else {
        await createMutation.mutateAsync({ ...data, password: values.password })
        toast.success('Usuario creado.')
      }

      setFormTarget(null)
    } catch (error) {
      toast.error(
        getErrorMessage(error, user ? 'No se pudo actualizar el usuario.' : 'No se pudo crear el usuario.'),
      )
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Usuario eliminado.')
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el usuario.'))
    }
  }

  const renderPanelContent = () => {
    if (usersQuery.isPending) {
      return <UsersSkeleton />
    }

    if (usersQuery.isError) {
      return (
        <UsersLoadError
          message={getErrorMessage(usersQuery.error, 'No se pudieron cargar los usuarios.')}
          onRetry={() => void usersQuery.refetch()}
        />
      )
    }

    if (visibleUsers.length > 0) {
      return (
        <UsersTable
          users={visibleUsers}
          currentUserId={currentUserId}
          isBusy={isSaving || deleteMutation.isPending}
          onEdit={(user) => setFormTarget({ user })}
          onDelete={(user) => setDeleteTarget(user)}
        />
      )
    }

    if (normalizedSearch) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">
            Ningún usuario coincide con «{searchTerm.trim()}».
          </p>

          <div className="empty-state__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setSearchTerm('')}
            >
              Limpiar búsqueda
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay usuarios</p>
        <p className="empty-state__text">
          Crea el primer usuario para dar acceso a Prismar Suite y asignarle un rol.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ user: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nuevo usuario
          </button>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <>
        <header className="page-head">
          <div>
            <h1 className="page-head__title">Gestionar usuarios</h1>
            <p className="page-head__text">
              Administra los usuarios y sus permisos de acceso a Prismar Suite.
            </p>
          </div>
        </header>

        <section className="card" aria-label="Acceso denegado">
          <div className="users-feedback">
            <div className="banner banner--error" role="alert">
              <span>No tienes permisos para administrar usuarios.</span>
            </div>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Gestionar usuarios</h1>
          <p className="page-head__text">
            Administra los usuarios y sus permisos de acceso a Prismar Suite.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => setFormTarget({ user: null })}
          disabled={isSaving}
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Nuevo usuario
        </button>
      </header>

      <section className="card users-panel" aria-label="Listado de usuarios">
        <div className="toolbar">
          <div className="toolbar__search">
            <Search
              size={15}
              strokeWidth={1.75}
              className="toolbar__search-icon"
              aria-hidden="true"
            />

            <input
              className="input"
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar por nombre o correo"
              aria-label="Buscar usuario por nombre, apellido o correo electrónico"
            />
          </div>

          <span className="toolbar__meta">
            {visibleUsers.length} {visibleUsers.length === 1 ? 'usuario' : 'usuarios'}
          </span>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <UserFormModal
          user={formTarget.user}
          isCurrentUser={formTarget.user?.id === currentUserId}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(values) => void handleSave(values)}
        />
      )}

      {deleteTarget && (
        <DeleteUserModal
          user={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}
