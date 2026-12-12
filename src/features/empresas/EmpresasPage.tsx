import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { DeleteEmpresaModal } from './DeleteEmpresaModal'
import { EmpresaFormModal } from './EmpresaFormModal'
import { EmpresasTable } from './EmpresasTable'
import type { Empresa, EmpresaReorderAction } from './empresas-api'
import {
  useCreateEmpresa,
  useDeleteEmpresa,
  useEmpresasQuery,
  useReorderEmpresa,
  useUpdateEmpresa,
} from './use-empresas'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function EmpresasSkeleton() {
  return (
    <div className="empresas-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando empresas…</span>

      {[0, 1, 2, 3].map((row) => (
        <div className="table-skeleton__row" key={row} aria-hidden="true">
          <span className="skeleton table-skeleton__cell" />
          <span className="skeleton table-skeleton__cell" />
        </div>
      ))}
    </div>
  )
}

type EmpresasLoadErrorProps = {
  message: string
  onRetry: () => void
}

function EmpresasLoadError({ message, onRetry }: EmpresasLoadErrorProps) {
  return (
    <div className="empresas-feedback">
      <div className="banner banner--error" role="alert">
        <span>{message}</span>

        <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export function EmpresasPage() {
  const { session, role } = useAuth()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)

  const empresasQuery = useEmpresasQuery(userId)
  const createMutation = useCreateEmpresa(userId)
  const updateMutation = useUpdateEmpresa(userId)
  const deleteMutation = useDeleteEmpresa(userId)
  const reorderMutation = useReorderEmpresa(userId)

  const [searchTerm, setSearchTerm] = useState('')
  const [formTarget, setFormTarget] = useState<{ empresa: Empresa | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Empresa | null>(null)

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const visibleEmpresas = useMemo(() => {
    const empresas = empresasQuery.data ?? []

    if (!normalizedSearch) return empresas

    return empresas.filter((empresa) =>
      empresa.nombre.toLocaleLowerCase('es').includes(normalizedSearch),
    )
  }, [empresasQuery.data, normalizedSearch])

  // El orden de los movimientos se calcula sobre la lista completa, no sobre
  // el subconjunto filtrado por la búsqueda.
  const orderedIds = useMemo(
    () => (empresasQuery.data ?? []).map((empresa) => empresa.id),
    [empresasQuery.data],
  )

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy =
    isSaving ||
    deleteMutation.isPending ||
    reorderMutation.isPending ||
    empresasQuery.isFetching

  const handleSave = async (nombre: string) => {
    if (!formTarget) return

    const { empresa } = formTarget

    try {
      if (empresa) {
        await updateMutation.mutateAsync({ id: empresa.id, nombre })
        toast.success('Empresa actualizada.')
      } else {
        await createMutation.mutateAsync(nombre)
        toast.success('Empresa creada.')
      }

      setFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar la empresa.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Empresa eliminada.')
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar la empresa.'))
    }
  }

  const handleMove = async (empresa: Empresa, action: EmpresaReorderAction) => {
    try {
      await reorderMutation.mutateAsync({ id: empresa.id, action })
      toast.success('Orden de empresas actualizado.')
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo reordenar la empresa.'))
    }
  }

  const renderPanelContent = () => {
    if (empresasQuery.isPending) {
      return <EmpresasSkeleton />
    }

    if (empresasQuery.isError) {
      return (
        <EmpresasLoadError
          message={getErrorMessage(empresasQuery.error, 'No se pudieron cargar las empresas.')}
          onRetry={() => void empresasQuery.refetch()}
        />
      )
    }

    if (visibleEmpresas.length > 0) {
      return (
        <EmpresasTable
          empresas={visibleEmpresas}
          orderedIds={orderedIds}
          canManage={canManage}
          isBusy={isBusy}
          onMove={(empresa, action) => void handleMove(empresa, action)}
          onEdit={(empresa) => setFormTarget({ empresa })}
          onDelete={(empresa) => setDeleteTarget(empresa)}
        />
      )
    }

    if (normalizedSearch) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">Ninguna empresa coincide con «{searchTerm.trim()}».</p>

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
          <p className="empty-state__title">Todavía no hay empresas</p>
          <p className="empty-state__text">
            Pide a un administrador o manager que cree la primera empresa.
          </p>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay empresas</p>
        <p className="empty-state__text">
          Crea la primera empresa para poder asociarla a los pedidos y cuentas de Prismar.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ empresa: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nueva empresa
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Empresas</h1>
          <p className="page-head__text">Administra las empresas para asignarlas a productos y pedidos.</p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setFormTarget({ empresa: null })}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nueva empresa
          </button>
        )}
      </header>

      <section className="card empresas-panel" aria-label="Listado de empresas">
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
              aria-label="Buscar empresa por nombre"
            />
          </div>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <EmpresaFormModal
          empresa={formTarget.empresa}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(nombre) => void handleSave(nombre)}
        />
      )}

      {deleteTarget && (
        <DeleteEmpresaModal
          empresa={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}
