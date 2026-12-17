import { useRef, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import { useCuentasBancariasQuery } from '../cuentas-bancarias/use-cuentas-bancarias'
import { GastoDeleteModal } from '../gastos/GastoDeleteModal'
import { GastoFormModal } from '../gastos/GastoFormModal'
import type { GastoInput } from '../gastos/gasto-schema'
import type { GastoMesDashboard } from '../gastos/gastos-api'
import {
  useCreateGasto,
  useDeleteGasto,
  useGastosDashboardMesQuery,
  useUpdateGasto,
} from '../gastos/use-gastos'
import { formatFechaPago } from '../pedidos/pedido-utils'
import type { MesDashboard } from './dashboard-utils'

type DashboardGastosMesProps = {
  userId: string | undefined
  mesSeleccionado: MesDashboard
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * Tabla «Gastos del mes» del Dashboard. Reutiliza la estructura visual de
 * Últimos pedidos, filtra por fecha_cargo del mes seleccionado en PostgreSQL y
 * pagina por cursor con cinco registros por carga.
 */
export function DashboardGastosMes({ userId, mesSeleccionado }: DashboardGastosMesProps) {
  const gastosQuery = useGastosDashboardMesQuery(userId, mesSeleccionado)
  const cuentasQuery = useCuentasBancariasQuery(userId)
  const createMutation = useCreateGasto(userId)
  const updateMutation = useUpdateGasto(userId)
  const deleteMutation = useDeleteGasto(userId)

  const [paginasVisibles, setPaginasVisibles] = useState(1)
  const [formTarget, setFormTarget] = useState<{ gasto: GastoMesDashboard | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<GastoMesDashboard | null>(null)
  const guardandoRef = useRef(false)
  const eliminandoRef = useRef(false)
  const cargandoMasRef = useRef(false)

  const paginas = gastosQuery.data?.pages ?? []
  const gastosVisibles = paginas.slice(0, paginasVisibles).flatMap((pagina) => pagina.gastos)
  const totalPaginasCargadas = paginas.length
  const puedeCargarMas =
    paginasVisibles < totalPaginasCargadas || Boolean(gastosQuery.hasNextPage)
  const mostrarPie = paginasVisibles > 1 || puedeCargarMas
  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy = isSaving || deleteMutation.isPending

  const solicitarSiguientePagina = async () => {
    if (cargandoMasRef.current) return

    cargandoMasRef.current = true

    try {
      const resultado = await gastosQuery.fetchNextPage()

      if (resultado.isSuccess) {
        setPaginasVisibles((actual) => actual + 1)
      }
    } finally {
      cargandoMasRef.current = false
    }
  }

  const cargarMas = async () => {
    if (cargandoMasRef.current) return

    if (paginasVisibles < totalPaginasCargadas) {
      setPaginasVisibles((actual) => actual + 1)
      return
    }

    if (!gastosQuery.hasNextPage) return

    await solicitarSiguientePagina()
  }

  const handleSave = async (input: GastoInput) => {
    if (!formTarget || guardandoRef.current) return

    guardandoRef.current = true

    try {
      if (formTarget.gasto) {
        await updateMutation.mutateAsync({ id: formTarget.gasto.id, input })
        toast.success('Gasto actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Gasto registrado.')
      }

      setFormTarget(null)
      setPaginasVisibles(1)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el gasto.'))
    } finally {
      guardandoRef.current = false
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget || eliminandoRef.current) return

    eliminandoRef.current = true

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Gasto eliminado.')
      setDeleteTarget(null)
      setPaginasVisibles(1)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el gasto.'))
    } finally {
      eliminandoRef.current = false
    }
  }

  const renderContenido = () => {
    if (gastosQuery.isPending) {
      return (
        <div className="dashboard-gastos__skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando gastos del mes…</span>

          {[0, 1, 2].map((row) => (
            <span className="skeleton dashboard-skeleton__fila-ancha" key={row} aria-hidden="true" />
          ))}
        </div>
      )
    }

    if (gastosQuery.isError) {
      return (
        <div className="dashboard-gastos__feedback">
          <div className="banner banner--error" role="alert">
            <span>
              {getErrorMessage(
                gastosQuery.error,
                'No se pudieron cargar los gastos del mes.',
              )}
            </span>

            <button
              type="button"
              className="btn btn--sm btn--secondary"
              onClick={() => void gastosQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        </div>
      )
    }

    if (gastosVisibles.length === 0) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin gastos en el mes</p>
          <p className="empty-state__text">
            No se registraron gastos durante el mes seleccionado.
          </p>
        </div>
      )
    }

    return (
      <>
        <div className="dashboard-gastos__columns" aria-hidden="true">
          <span>Motivo</span>
          <span className="dashboard-pedidos__num">Total</span>
          <span className="dashboard-pedidos__num">Fecha</span>
          <span />
        </div>

        <ul className="dashboard-pedidos__lista">
          {gastosVisibles.map((gasto) => {
            const acciones: RowMenuItem[] = [
              {
                label: 'Editar gasto',
                icon: Pencil,
                disabled: isBusy,
                onSelect: () => setFormTarget({ gasto }),
              },
              {
                label: 'Eliminar gasto',
                icon: Trash2,
                tone: 'danger',
                disabled: isBusy,
                onSelect: () => setDeleteTarget(gasto),
              },
            ]

            return (
              <li className="dashboard-gasto" key={gasto.id}>
                <span className="dashboard-gasto__motivo" title={gasto.motivo}>
                  {gasto.motivo}
                </span>

                <span className="dashboard-pedido__celda dashboard-pedido__total dashboard-gasto__total">
                  <span className="dashboard-pedido__etiqueta">Total</span>
                  <span className="dashboard-pedido__valor">{formatCLP(gasto.monto)}</span>
                </span>

                <span className="dashboard-pedido__celda dashboard-gasto__fecha">
                  <span className="dashboard-pedido__etiqueta">Fecha</span>
                  <span className="dashboard-pedido__valor">
                    {formatFechaPago(gasto.fechaCargo)}
                  </span>
                </span>

                <span className="dashboard-pedido__actions dashboard-gasto__actions">
                  <RowActionsMenu
                    label={`Acciones para el gasto ${gasto.motivo}`}
                    items={acciones}
                    disabled={isBusy}
                  />
                </span>
              </li>
            )
          })}
        </ul>


        {gastosQuery.isFetchNextPageError && (
          <div className="dashboard-gastos__feedback">
            <div className="banner banner--error" role="alert">
              <span>No se pudieron cargar más gastos.</span>

              <button
                type="button"
                className="btn btn--sm btn--secondary"
                onClick={() => void solicitarSiguientePagina()}
              >
                Reintentar
              </button>
            </div>
          </div>
        )}

        {mostrarPie && (
          <div className="dashboard-pedidos__footer">
            {puedeCargarMas && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => void cargarMas()}
                disabled={gastosQuery.isFetchingNextPage}
              >
                {gastosQuery.isFetchingNextPage ? 'Cargando…' : 'Cargar más gastos'}
              </button>
            )}

            {paginasVisibles > 1 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setPaginasVisibles(1)}
                disabled={gastosQuery.isFetchingNextPage}
              >
                Mostrar menos
              </button>
            )}
          </div>
        )}
      </>
    )
  }

  return (
    <>
      <section
        className="card dashboard-pedidos dashboard-gastos"
        aria-labelledby="dashboard-gastos-titulo"
      >
        <div className="dashboard-pedidos__head">
          <h2 className="dashboard-pedidos__title" id="dashboard-gastos-titulo">
            Gastos del mes
          </h2>

          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ gasto: null })}
            disabled={isBusy}
          >
            <Plus size={14} strokeWidth={2} aria-hidden="true" />
            Nuevo gasto
          </button>
        </div>

        {renderContenido()}
      </section>

      {formTarget && (
        <GastoFormModal
          gasto={formTarget.gasto}
          cuentas={cuentasQuery.data ?? []}
          cuentasError={cuentasQuery.isError}
          isBusy={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(input) => void handleSave(input)}
        />
      )}

      {deleteTarget && (
        <GastoDeleteModal
          gasto={deleteTarget}
          isBusy={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}

