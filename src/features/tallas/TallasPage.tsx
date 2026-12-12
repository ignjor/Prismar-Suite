import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { DeleteTallaModal } from './DeleteTallaModal'
import { TallaFormModal } from './TallaFormModal'
import { TallasTable } from './TallasTable'
import type { Talla, TallaReorderAction } from './tallas-api'
import {
  useCreateTalla,
  useDeleteTalla,
  useReorderTalla,
  useTallasQuery,
  useUpdateTalla,
} from './use-tallas'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function TallasSkeleton() {
  return (
    <div className="tallas-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando tallas…</span>

      {[0, 1, 2, 3].map((row) => (
        <div className="table-skeleton__row" key={row} aria-hidden="true">
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
        </div>
      ))}
    </div>
  )
}

type TallasLoadErrorProps = {
  message: string
  onRetry: () => void
}

function TallasLoadError({ message, onRetry }: TallasLoadErrorProps) {
  return (
    <div className="tallas-feedback">
      <div className="banner banner--error" role="alert">
        <span>{message}</span>

        <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export function TallasPage() {
  const { session, role } = useAuth()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)

  const tallasQuery = useTallasQuery(userId)
  const createMutation = useCreateTalla(userId)
  const updateMutation = useUpdateTalla(userId)
  const deleteMutation = useDeleteTalla(userId)
  const reorderMutation = useReorderTalla(userId)

  const [searchTerm, setSearchTerm] = useState('')
  const [formTarget, setFormTarget] = useState<{ talla: Talla | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Talla | null>(null)

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleTallas = useMemo(() => {
    const tallas = tallasQuery.data ?? []

    if (!normalizedSearch) return tallas

    return tallas.filter((talla) =>
      talla.nombre.toLocaleLowerCase('es').includes(normalizedSearch),
    )
  }, [tallasQuery.data, normalizedSearch])

  // El orden de los movimientos se calcula sobre la lista completa, no sobre
  // el subconjunto filtrado por la búsqueda.
  const orderedIds = useMemo(
    () => (tallasQuery.data ?? []).map((talla) => talla.id),
    [tallasQuery.data],
  )

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy =
    isSaving ||
    deleteMutation.isPending ||
    reorderMutation.isPending ||
    tallasQuery.isFetching

  const handleSave = async (nombre: string) => {
    if (!formTarget) return

    const { talla } = formTarget

    try {
      if (talla) {
        await updateMutation.mutateAsync({ id: talla.id, nombre })
        toast.success('Talla actualizada.')
      } else {
        await createMutation.mutateAsync(nombre)
        toast.success('Talla creada.')
      }

      setFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar la talla.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Talla eliminada.')
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar la talla.'))
    }
  }

  const handleMove = async (talla: Talla, action: TallaReorderAction) => {
    try {
      await reorderMutation.mutateAsync({ id: talla.id, action })
      toast.success('Orden de tallas actualizado.')
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo reordenar la talla.'))
    }
  }

  const renderPanelContent = () => {
    if (tallasQuery.isPending) {
      return <TallasSkeleton />
    }

    if (tallasQuery.isError) {
      return (
        <TallasLoadError
          message={getErrorMessage(tallasQuery.error, 'No se pudieron cargar las tallas.')}
          onRetry={() => void tallasQuery.refetch()}
        />
      )
    }

    if (visibleTallas.length > 0) {
      return (
        <TallasTable
          tallas={visibleTallas}
          orderedIds={orderedIds}
          canManage={canManage}
          isBusy={isBusy}
          onMove={(talla, action) => void handleMove(talla, action)}
          onEdit={(talla) => setFormTarget({ talla })}
          onDelete={(talla) => setDeleteTarget(talla)}
        />
      )
    }

    if (normalizedSearch) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">Ninguna talla coincide con «{searchTerm.trim()}».</p>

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

    if (!normalizedSearch && !canManage) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Todavía no hay tallas</p>
          <p className="empty-state__text">
            Pide a un administrador o manager que cree la primera talla del catálogo.
          </p>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay tallas</p>
        <p className="empty-state__text">
          Crea la primera talla para poder asignarla con precio a cada producto.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ talla: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nueva talla
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Tallas</h1>
          <p className="page-head__text">
            Administra las tallas disponibles para los productos.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setFormTarget({ talla: null })}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nueva talla
          </button>
        )}
      </header>

      <section className="card tallas-panel" aria-label="Listado de tallas">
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
              placeholder="Buscar por nombre"
              aria-label="Buscar talla por nombre"
            />
          </div>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <TallaFormModal
          talla={formTarget.talla}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(nombre) => void handleSave(nombre)}
        />
      )}

      {deleteTarget && (
        <DeleteTallaModal
          talla={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}


