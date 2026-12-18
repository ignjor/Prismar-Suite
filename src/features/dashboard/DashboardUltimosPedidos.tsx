import { useRef, useState } from 'react'
import { Eye } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import { formatNumeroPedido } from '../pedidos/pedido-utils'
import type { FiltroSaldoDashboard } from './dashboard-api'
import type { MesDashboard } from './dashboard-utils'
import { useDashboardUltimosPedidosQuery } from './use-dashboard'

type DashboardUltimosPedidosProps = {
  userId: string | undefined
  mesSeleccionado: MesDashboard
  /** Cantidad de pedidos activos creados en el mes (indicador del resumen). */
  pedidosEnMes: number
  onVerPedido: (pedidoId: string) => void
}

const FILTROS: { value: FiltroSaldoDashboard; label: string }[] = [
  { value: 'con-saldo', label: 'Con saldo pendiente' },
  { value: 'sin-saldo', label: 'Sin saldo pendiente' },
  { value: 'todos', label: 'Todos' },
]

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function obtenerEstadoVacio(
  pedidosEnMes: number,
  filtro: FiltroSaldoDashboard,
): { titulo: string; texto: string } {
  if (pedidosEnMes === 0) {
    return {
      titulo: 'Sin pedidos activos en el mes',
      texto: 'No hay pedidos activos creados durante el mes seleccionado.',
    }
  }

  if (filtro === 'con-saldo') {
    return {
      titulo: 'Sin pedidos activos con saldo pendiente',
      texto: 'Los pedidos activos del mes seleccionado están pagados por completo.',
    }
  }

  if (filtro === 'sin-saldo') {
    return {
      titulo: 'Sin pedidos activos pagados por completo',
      texto: 'Ningún pedido activo del mes seleccionado tiene el saldo en cero.',
    }
  }

  return {
    titulo: 'Sin pedidos activos en el mes',
    texto: 'No hay pedidos activos creados durante el mes seleccionado.',
  }
}

/**
 * Pedidos activos del mes seleccionado con filtro de saldo aplicado en
 * PostgreSQL y paginación por cursor en el servidor: cinco registros por página,
 * sin duplicados, con reinicio al cambiar de mes o filtro.
 */
export function DashboardUltimosPedidos({
  userId,
  mesSeleccionado,
  pedidosEnMes,
  onVerPedido,
}: DashboardUltimosPedidosProps) {
  const [filtro, setFiltro] = useState<FiltroSaldoDashboard>('con-saldo')
  const [paginasVisibles, setPaginasVisibles] = useState(1)
  const cargandoMasRef = useRef(false)

  const pedidosQuery = useDashboardUltimosPedidosQuery(userId, mesSeleccionado, filtro)

  const paginas = pedidosQuery.data?.pages ?? []
  const pedidos = paginas.slice(0, paginasVisibles).flatMap((pagina) => pagina.pedidos)
  const totalPaginasCargadas = paginas.length
  const puedeCargarMas =
    paginasVisibles < totalPaginasCargadas || Boolean(pedidosQuery.hasNextPage)
  const mostrarPie = paginasVisibles > 1 || puedeCargarMas
  const estadoVacio = obtenerEstadoVacio(pedidosEnMes, filtro)

  const cambiarFiltro = (siguiente: FiltroSaldoDashboard) => {
    setFiltro(siguiente)
    setPaginasVisibles(1)
  }

  const solicitarSiguientePagina = async () => {
    if (cargandoMasRef.current) return

    cargandoMasRef.current = true

    try {
      const resultado = await pedidosQuery.fetchNextPage()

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

    if (!pedidosQuery.hasNextPage) return

    await solicitarSiguientePagina()
  }

  const renderContenido = () => {
    if (pedidosQuery.isPending) {
      return (
        <div className="dashboard-pedidos__skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando últimos pedidos…</span>

          {[0, 1, 2].map((row) => (
            <span className="skeleton dashboard-skeleton__fila-ancha" key={row} aria-hidden="true" />
          ))}
        </div>
      )
    }

    if (pedidosQuery.isError) {
      return (
        <div className="dashboard-pedidos__feedback">
          <div className="banner banner--error" role="alert">
            <span>
              {getErrorMessage(
                pedidosQuery.error,
                'No se pudieron cargar los últimos pedidos.',
              )}
            </span>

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

    if (pedidos.length === 0) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">{estadoVacio.titulo}</p>
          <p className="empty-state__text">{estadoVacio.texto}</p>
        </div>
      )
    }

    return (
      <>
        <div className="dashboard-pedidos__columns" aria-hidden="true">
          <span>Cliente</span>
          <span>Pedido</span>
          <span className="dashboard-pedidos__num">Total</span>
          <span className="dashboard-pedidos__num">Saldo pendiente</span>
          <span />
        </div>

        <ul className="dashboard-pedidos__lista">
          {pedidos.map((pedido) => {
            const numero = formatNumeroPedido(pedido.numeroPedido)
            const tieneSaldo = pedido.saldoPendiente > 0
            const acciones: RowMenuItem[] = [
              {
                label: 'Ver pedido',
                icon: Eye,
                onSelect: () => onVerPedido(pedido.id),
              },
            ]

            return (
              <li className="dashboard-pedido" key={pedido.id}>
                <span className="dashboard-pedido__cliente" title={pedido.nombreCliente}>
                  {pedido.nombreCliente}
                </span>

                <span className="dashboard-pedido__numero">{numero}</span>

                <span className="dashboard-pedido__celda dashboard-pedido__total">
                  <span className="dashboard-pedido__etiqueta">Total</span>
                  <span className="dashboard-pedido__valor">{formatCLP(pedido.total)}</span>
                </span>

                <span className="dashboard-pedido__celda dashboard-pedido__saldo">
                  <span className="dashboard-pedido__etiqueta">Saldo pendiente</span>
                  <span
                    className={
                      tieneSaldo
                        ? 'dashboard-pedido__saldo-valor dashboard-pedido__saldo-valor--pendiente'
                        : 'dashboard-pedido__saldo-valor dashboard-pedido__saldo-valor--pagado'
                    }
                  >
                    {formatCLP(pedido.saldoPendiente)}
                  </span>
                </span>

                <span className="dashboard-pedido__actions">
                  <RowActionsMenu
                    label={`Acciones para el pedido ${numero}`}
                    items={acciones}
                  />
                </span>
              </li>
            )
          })}
        </ul>


        {pedidosQuery.isFetchNextPageError && (
          <div className="dashboard-pedidos__feedback">
            <div className="banner banner--error" role="alert">
              <span>No se pudieron cargar más pedidos.</span>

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
                disabled={pedidosQuery.isFetchingNextPage}
              >
                {pedidosQuery.isFetchingNextPage ? 'Cargando…' : 'Cargar más pedidos'}
              </button>
            )}

            {paginasVisibles > 1 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setPaginasVisibles(1)}
                disabled={pedidosQuery.isFetchingNextPage}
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
    <section className="card dashboard-pedidos" aria-labelledby="dashboard-ultimos-pedidos">
      <div className="dashboard-pedidos__head">
        <h2 className="dashboard-pedidos__title" id="dashboard-ultimos-pedidos">
          Últimos pedidos
        </h2>

        <label className="dashboard-pedidos__filtro">
          <span className="visually-hidden">Filtrar últimos pedidos por saldo pendiente</span>

          <select
            className="select dashboard-pedidos__select"
            value={filtro}
            onChange={(event) => cambiarFiltro(event.target.value as FiltroSaldoDashboard)}
          >
            {FILTROS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {renderContenido()}
    </section>
  )
}

