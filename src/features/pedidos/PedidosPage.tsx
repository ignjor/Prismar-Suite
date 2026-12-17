import { useEffect, useMemo, useState } from 'react'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { PedidoCotizacionModal } from './PedidoCotizacionModal'
import { PedidoDeleteModal } from './PedidoDeleteModal'
import { PedidoEstadoModal } from './PedidoEstadoModal'
import { PedidoFormModal } from './PedidoFormModal'
import { PedidoImpresionModal } from './PedidoImpresionModal'
import { PedidosTable } from './PedidosTable'
import type { PedidoCategoria, PedidoInput, PedidoListado } from './pedidos-api'
import { PEDIDOS_PAGE_SIZE } from './pedido-schema'
import { getSantiagoToday } from './pedido-utils'
import {
  useCreatePedido,
  useDeletePedido,
  usePedidosQuery,
  useSetPedidoActivo,
  useUpdatePedido,
} from './use-pedidos'

const CATEGORIAS: { value: PedidoCategoria; label: string }[] = [
  { value: 'activos', label: 'Activos' },
  { value: 'atrasados', label: 'Atrasados' },
  { value: 'entregados', label: 'Entregados' },
  { value: 'todos', label: 'Todos' },
  { value: 'inactivos', label: 'Inactivos' },
]

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function PedidosSkeleton() {
  return (
    <div className="pedidos-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando pedidos…</span>

      {[0, 1, 2].map((group) => (
        <div className="pedidos-skeleton__group" key={group} aria-hidden="true">
          <span className="skeleton pedidos-skeleton__title" />

          {[0, 1].map((row) => (
            <span className="skeleton pedidos-skeleton__row" key={row} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function PedidosPage() {
  const { session, role } = useAuth()
  const navigate = useNavigate()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)
  const canDelete = role === 'admin'
  const hoy = useMemo(() => getSantiagoToday(), [])

  const [categoria, setCategoria] = useState<PedidoCategoria>('activos')
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)

  const [formTarget, setFormTarget] = useState<{ pedidoId: string | null } | null>(null)
  const [cotizacionOpen, setCotizacionOpen] = useState(false)
  const [estadoTarget, setEstadoTarget] = useState<PedidoListado | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PedidoListado | null>(null)
  const [printTarget, setPrintTarget] = useState<PedidoListado | null>(null)

  const pedidosQuery = usePedidosQuery(userId, {
    categoria,
    busqueda: debouncedSearch,
    fechaReferencia: hoy,
    page,
    pageSize: PEDIDOS_PAGE_SIZE,
  })

  const createMutation = useCreatePedido(userId)
  const updateMutation = useUpdatePedido(userId)
  const estadoMutation = useSetPedidoActivo(userId)
  const deleteMutation = useDeletePedido(userId)

  const snapshot = pedidosQuery.data
  const pedidos = snapshot?.pedidos ?? []
  const total = snapshot?.total ?? 0
  const totalPaginas = Math.max(1, Math.ceil(total / PEDIDOS_PAGE_SIZE))

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy =
    isSaving ||
    estadoMutation.isPending ||
    deleteMutation.isPending ||
    pedidosQuery.isFetching

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim())
      setPage(1)
    }, 300)

    return () => window.clearTimeout(timer)
  }, [searchTerm])

  const cambiarCategoria = (siguiente: PedidoCategoria) => {
    setCategoria(siguiente)
    setPage(1)
  }

  const limpiarFiltros = () => {
    setSearchTerm('')
    setDebouncedSearch('')
    setCategoria('activos')
    setPage(1)
  }

  const handleSave = async (input: PedidoInput) => {
    if (!formTarget) return

    try {
      if (formTarget.pedidoId) {
        await updateMutation.mutateAsync({ id: formTarget.pedidoId, input })
        toast.success('Pedido actualizado.')
        setFormTarget(null)
      } else {
        const pedidoId = await createMutation.mutateAsync(input)
        toast.success('Pedido creado.')
        setFormTarget(null)
        navigate(`/pedido/${pedidoId}`)
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el pedido.'))
    }
  }

  const handleEstado = async () => {
    if (!estadoTarget) return

    try {
      await estadoMutation.mutateAsync({ id: estadoTarget.id, activo: !estadoTarget.activo })
      toast.success(estadoTarget.activo ? 'Pedido desactivado.' : 'Pedido reactivado.')
      setPage(1)
      setEstadoTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo cambiar el estado del pedido.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Pedido eliminado.')
      setPage(1)
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el pedido.'))
    }
  }

  const categoriaActual = CATEGORIAS.find((item) => item.value === categoria)
  const tieneFiltros = Boolean(debouncedSearch) || categoria !== 'activos'

  const accionesNuevo = useMemo<RowMenuItem[]>(
    () => [
      {
        label: 'Nuevo pedido',
        icon: Plus,
        onSelect: () => setFormTarget({ pedidoId: null }),
      },
      {
        label: 'Enviar cotización',
        icon: MessageCircle,
        onSelect: () => setCotizacionOpen(true),
      },
    ],
    [],
  )

  const renderPanelContent = () => {
    if (pedidosQuery.isPending) {
      return <PedidosSkeleton />
    }

    if (pedidosQuery.isError) {
      return (
        <div className="pedidos-feedback">
          <div className="banner banner--error" role="alert">
            <span>{getErrorMessage(pedidosQuery.error, 'No se pudieron cargar los pedidos.')}</span>

            <button
              type="button"
              className="btn btn--sm btn--secondary"
              onClick={() => void pedidosQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        </div>
      )
    }

    if (pedidos.length > 0) {
      return (
        <>
          <PedidosTable
            pedidos={pedidos}
            hoy={hoy}
            isBusy={isBusy}
            canDelete={canDelete}
            onView={(pedido) => navigate(`/pedido/${pedido.id}`)}
            onEdit={(pedido) => setFormTarget({ pedidoId: pedido.id })}
            onPrint={setPrintTarget}
            onToggleActivo={setEstadoTarget}
            onDelete={setDeleteTarget}
          />

          <div className="pedidos-paginacion">
            <span className="pedidos-paginacion__meta">
              {pedidos.length} de {total} {total === 1 ? 'pedido' : 'pedidos'}
            </span>

            <div className="pedidos-paginacion__controls">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || pedidosQuery.isFetching}
              >
                Anterior
              </button>

              <span className="pedidos-paginacion__page">
                Página {page} de {totalPaginas}
              </span>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setPage((current) => Math.min(totalPaginas, current + 1))}
                disabled={page >= totalPaginas || pedidosQuery.isFetching}
              >
                Siguiente
              </button>
            </div>
          </div>
        </>
      )
    }

    if (tieneFiltros) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">
            Ningún pedido coincide con la búsqueda o el filtro seleccionado.
          </p>

          <div className="empty-state__actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">
          No hay pedidos en {categoriaActual?.label ?? categoria}
        </p>
        <p className="empty-state__text">
          {canManage
            ? 'Crea un pedido y agrega sus productos para comenzar a organizar las entregas.'
            : 'Pide a un administrador o manager que registre el primer pedido.'}
        </p>

        {canManage && (
          <div className="empty-state__actions">
            <RowActionsMenu
              label="Nuevo pedido"
              items={accionesNuevo}
              triggerClassName="btn btn--primary btn--sm"
              trigger={
                <>
                  <Plus size={15} aria-hidden="true" />
                  Nuevo pedido
                </>
              }
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Pedidos</h1>
          <p className="page-head__text">
            Registra entregas, productos personalizados y el avance de cada pedido.
          </p>
        </div>

        {canManage && (
          <RowActionsMenu
            label="Nuevo pedido"
            items={accionesNuevo}
            triggerClassName="btn btn--primary"
            trigger={
              <>
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                Nuevo pedido
              </>
            }
          />
        )}
      </header>

      <section className="card pedidos-panel" aria-label="Listado de pedidos">
        <div className="toolbar pedidos-toolbar">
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
              placeholder="Buscar cliente, empresa o PED-100001"
              aria-label="Buscar pedido por cliente, empresa o número"
            />
          </div>

          <label className="pedidos-filtro">
            <span className="visually-hidden">Filtrar pedidos por estado</span>

            <select
              className="select toolbar__filter"
              value={categoria}
              onChange={(event) =>
                cambiarCategoria(event.target.value as PedidoCategoria)
              }
            >
              {CATEGORIAS.map((item) => {

                return (
                  <option key={item.value} value={item.value}>
                    {item.label}
  
                  </option>
                )
              })}
            </select>
          </label>

          <span className="toolbar__meta">
            {total} {total === 1 ? 'pedido' : 'pedidos'}
          </span>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <PedidoFormModal
          pedidoId={formTarget.pedidoId}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(input) => void handleSave(input)}
        />
      )}

      {cotizacionOpen && <PedidoCotizacionModal onClose={() => setCotizacionOpen(false)} />}

      {estadoTarget && (
        <PedidoEstadoModal
          pedido={estadoTarget}
          isPending={estadoMutation.isPending}
          onClose={() => setEstadoTarget(null)}
          onConfirm={() => void handleEstado()}
        />
      )}

      {deleteTarget && (
        <PedidoDeleteModal
          pedido={deleteTarget}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}

      {printTarget && (
        <PedidoImpresionModal
          key={printTarget.id}
          pedido={printTarget}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </>
  )
}
