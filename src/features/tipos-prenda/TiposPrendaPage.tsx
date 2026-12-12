import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { DeleteTipoPrendaModal } from './DeleteTipoPrendaModal'
import { TipoPrendaFormModal } from './TipoPrendaFormModal'
import { TiposPrendaTable } from './TiposPrendaTable'
import type {
  TipoPrenda,
  TipoPrendaInput,
  TipoPrendaReorderAction,
} from './tipos-prenda-api'
import {
  useCreateTipoPrenda,
  useDeleteTipoPrenda,
  useReorderTipoPrenda,
  useTiposPrendaQuery,
  useUpdateTipoPrenda,
} from './use-tipos-prenda'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function TiposPrendaSkeleton() {
  return (
    <div className="tipos-prenda-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando tipos de prenda…</span>

      {[0, 1, 2, 3].map((row) => (
        <div className="table-skeleton__row" key={row} aria-hidden="true">
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
        </div>
      ))}
    </div>
  )
}

type TiposPrendaLoadErrorProps = {
  message: string
  onRetry: () => void
}

function TiposPrendaLoadError({ message, onRetry }: TiposPrendaLoadErrorProps) {
  return (
    <div className="tipos-prenda-feedback">
      <div className="banner banner--error" role="alert">
        <span>{message}</span>

        <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export function TiposPrendaPage() {
  const { session, role } = useAuth()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)

  const tiposPrendaQuery = useTiposPrendaQuery(userId)
  const createMutation = useCreateTipoPrenda(userId)
  const updateMutation = useUpdateTipoPrenda(userId)
  const deleteMutation = useDeleteTipoPrenda(userId)
  const reorderMutation = useReorderTipoPrenda(userId)

  const [searchTerm, setSearchTerm] = useState('')
  const [formTarget, setFormTarget] = useState<{ tipoPrenda: TipoPrenda | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TipoPrenda | null>(null)

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleTiposPrenda = useMemo(() => {
    const tiposPrenda = tiposPrendaQuery.data ?? []

    if (!normalizedSearch) return tiposPrenda

    return tiposPrenda.filter((tipoPrenda) =>
      tipoPrenda.nombre.toLocaleLowerCase('es').includes(normalizedSearch),
    )
  }, [tiposPrendaQuery.data, normalizedSearch])

  // El orden de los movimientos se calcula sobre la lista completa, no sobre
  // el subconjunto filtrado por la búsqueda.
  const orderedIds = useMemo(
    () => (tiposPrendaQuery.data ?? []).map((tipoPrenda) => tipoPrenda.id),
    [tiposPrendaQuery.data],
  )

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy =
    isSaving ||
    deleteMutation.isPending ||
    reorderMutation.isPending ||
    tiposPrendaQuery.isFetching

  const handleSave = async (input: TipoPrendaInput) => {
    if (!formTarget) return

    const { tipoPrenda } = formTarget

    try {
      if (tipoPrenda) {
        await updateMutation.mutateAsync({ id: tipoPrenda.id, ...input })
        toast.success('Tipo de prenda actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Tipo de prenda creado.')
      }

      setFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el tipo de prenda.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Tipo de prenda eliminado.')
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el tipo de prenda.'))
    }
  }

  const handleMove = async (tipoPrenda: TipoPrenda, action: TipoPrendaReorderAction) => {
    try {
      await reorderMutation.mutateAsync({ id: tipoPrenda.id, action })
      toast.success('Orden de tipos de prenda actualizado.')
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo reordenar el tipo de prenda.'))
    }
  }

  const renderPanelContent = () => {
    if (tiposPrendaQuery.isPending) {
      return <TiposPrendaSkeleton />
    }

    if (tiposPrendaQuery.isError) {
      return (
        <TiposPrendaLoadError
          message={getErrorMessage(
            tiposPrendaQuery.error,
            'No se pudieron cargar los tipos de prenda.',
          )}
          onRetry={() => void tiposPrendaQuery.refetch()}
        />
      )
    }

    if (visibleTiposPrenda.length > 0) {
      return (
        <TiposPrendaTable
          tiposPrenda={visibleTiposPrenda}
          orderedIds={orderedIds}
          canManage={canManage}
          isBusy={isBusy}
          onMove={(tipoPrenda, action) => void handleMove(tipoPrenda, action)}
          onEdit={(tipoPrenda) => setFormTarget({ tipoPrenda })}
          onDelete={(tipoPrenda) => setDeleteTarget(tipoPrenda)}
        />
      )
    }

    if (normalizedSearch) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">
            Ningún tipo de prenda coincide con «{searchTerm.trim()}».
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

    if (!canManage) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Todavía no hay tipos de prenda</p>
          <p className="empty-state__text">
            Pide a un administrador o manager que cree el primer tipo de prenda.
          </p>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay tipos de prenda</p>
        <p className="empty-state__text">
          Crea el primer tipo de prenda para definir las medidas que se pedirán en los pedidos.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ tipoPrenda: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nuevo tipo de prenda
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Tipos de prenda</h1>
          <p className="page-head__text">
            Define los tipos de prenda y las medidas que requiere cada uno.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setFormTarget({ tipoPrenda: null })}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nuevo tipo de prenda
          </button>
        )}
      </header>

      <section className="card tipos-prenda-panel" aria-label="Listado de tipos de prenda">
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
              aria-label="Buscar tipo de prenda por nombre"
            />
          </div>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <TipoPrendaFormModal
          tipoPrenda={formTarget.tipoPrenda}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(input) => void handleSave(input)}
        />
      )}

      {deleteTarget && (
        <DeleteTipoPrendaModal
          tipoPrenda={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}
