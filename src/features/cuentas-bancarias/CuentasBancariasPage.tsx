import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { CuentaBancariaFormModal } from './CuentaBancariaFormModal'
import { CuentasBancariasTable } from './CuentasBancariasTable'
import { DeleteCuentaBancariaModal } from './DeleteCuentaBancariaModal'
import type {
  CuentaBancaria,
  CuentaBancariaInput,
  CuentaBancariaReorderAction,
} from './cuentas-bancarias-api'
import {
  useCreateCuentaBancaria,
  useCuentasBancariasQuery,
  useCuentasConPagosQuery,
  useDeleteCuentaBancaria,
  useReorderCuentaBancaria,
  useUpdateCuentaBancaria,
} from './use-cuentas-bancarias'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function CuentasBancariasSkeleton() {
  return (
    <div className="cuentas-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando cuentas bancarias…</span>

      {[0, 1, 2].map((row) => (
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

type CuentasBancariasLoadErrorProps = {
  message: string
  onRetry: () => void
}

function CuentasBancariasLoadError({ message, onRetry }: CuentasBancariasLoadErrorProps) {
  return (
    <div className="cuentas-feedback">
      <div className="banner banner--error" role="alert">
        <span>{message}</span>

        <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export function CuentasBancariasPage() {
  const { session, role } = useAuth()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)

  const cuentasQuery = useCuentasBancariasQuery(userId)
  const cuentasConPagosQuery = useCuentasConPagosQuery(userId)
  const createMutation = useCreateCuentaBancaria(userId)
  const updateMutation = useUpdateCuentaBancaria(userId)
  const deleteMutation = useDeleteCuentaBancaria(userId)
  const reorderMutation = useReorderCuentaBancaria(userId)

  const [formTarget, setFormTarget] = useState<{ cuenta: CuentaBancaria | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CuentaBancaria | null>(null)

  // El orden de los movimientos se calcula sobre la lista completa.
  const orderedIds = useMemo(
    () => (cuentasQuery.data ?? []).map((cuenta) => cuenta.id),
    [cuentasQuery.data],
  )

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy =
    isSaving ||
    deleteMutation.isPending ||
    reorderMutation.isPending ||
    cuentasQuery.isFetching

  const handleSave = async (input: CuentaBancariaInput) => {
    if (!formTarget) return

    try {
      if (formTarget.cuenta) {
        await updateMutation.mutateAsync({ id: formTarget.cuenta.id, input })
        toast.success('Cuenta bancaria actualizada.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Cuenta bancaria creada.')
      }

      setFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar la cuenta bancaria.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Cuenta bancaria eliminada.')
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar la cuenta bancaria.'))
    }
  }

  const handleMove = async (cuenta: CuentaBancaria, action: CuentaBancariaReorderAction) => {
    try {
      await reorderMutation.mutateAsync({ id: cuenta.id, action })
      toast.success('Orden de cuentas bancarias actualizado.')
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo reordenar la cuenta bancaria.'))
    }
  }

  const renderPanelContent = () => {
    if (cuentasQuery.isPending) {
      return <CuentasBancariasSkeleton />
    }

    if (cuentasQuery.isError) {
      return (
        <CuentasBancariasLoadError
          message={getErrorMessage(
            cuentasQuery.error,
            'No se pudieron cargar las cuentas bancarias.',
          )}
          onRetry={() => void cuentasQuery.refetch()}
        />
      )
    }

    if ((cuentasQuery.data ?? []).length > 0) {
      return (
        <CuentasBancariasTable
          cuentas={cuentasQuery.data ?? []}
          orderedIds={orderedIds}
          canManage={canManage}
          isBusy={isBusy}
          cuentasConPagos={cuentasConPagosQuery.data ?? []}
          isPagosPending={cuentasConPagosQuery.isPending}
          onMove={(cuenta, action) => void handleMove(cuenta, action)}
          onEdit={(cuenta) => setFormTarget({ cuenta })}
          onDelete={(cuenta) => setDeleteTarget(cuenta)}
        />
      )
    }

    if (!canManage) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Todavía no hay cuentas bancarias</p>
          <p className="empty-state__text">
            Pide a un administrador o manager que registre la primera cuenta bancaria.
          </p>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay cuentas bancarias</p>
        <p className="empty-state__text">
          Crea la primera cuenta bancaria para poder registrar pagos en los pedidos.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ cuenta: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nueva cuenta bancaria
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Cuentas Bancarias</h1>
          <p className="page-head__text">
            Administra las cuentas disponibles para registrar los pagos de los pedidos.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setFormTarget({ cuenta: null })}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nueva cuenta bancaria
          </button>
        )}
      </header>

      <section className="card cuentas-panel" aria-label="Listado de cuentas bancarias">
        {renderPanelContent()}
      </section>

      {formTarget && (
        <CuentaBancariaFormModal
          cuenta={formTarget.cuenta}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(input) => void handleSave(input)}
        />
      )}

      {deleteTarget && (
        <DeleteCuentaBancariaModal
          cuenta={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}
