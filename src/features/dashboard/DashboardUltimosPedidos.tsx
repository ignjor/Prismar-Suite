import { useState } from 'react'
import { Eye } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import { formatNumeroPedido } from '../pedidos/pedido-utils'
import type { PedidoMesDashboard } from './dashboard-api'

type DashboardUltimosPedidosProps = {
  pedidos: PedidoMesDashboard[]
  onVerPedido: (pedidoId: string) => void
}

type FiltroSaldo = 'con-saldo' | 'sin-saldo' | 'todos'

const PEDIDOS_INICIALES = 5

const FILTROS: { value: FiltroSaldo; label: string }[] = [
  { value: 'con-saldo', label: 'Con saldo pendiente' },
  { value: 'sin-saldo', label: 'Sin saldo pendiente' },
  { value: 'todos', label: 'Todos' },
]

function filtrarPedidos(
  pedidos: PedidoMesDashboard[],
  filtro: FiltroSaldo,
): PedidoMesDashboard[] {
  if (filtro === 'con-saldo') return pedidos.filter((pedido) => pedido.saldoPendiente > 0)
  if (filtro === 'sin-saldo') return pedidos.filter((pedido) => pedido.saldoPendiente === 0)

  return pedidos
}

function obtenerEstadoVacio(
  pedidos: PedidoMesDashboard[],
  filtro: FiltroSaldo,
): { titulo: string; texto: string } {
  if (pedidos.length === 0) {
    return {
      titulo: 'Sin pedidos en el mes',
      texto: 'No se registraron pedidos durante el mes seleccionado.',
    }
  }

  if (filtro === 'con-saldo') {
    return {
      titulo: 'Sin pedidos con saldo pendiente',
      texto: 'Todos los pedidos del mes seleccionado están pagados.',
    }
  }

  if (filtro === 'sin-saldo') {
    return {
      titulo: 'Sin pedidos pagados por completo',
      texto: 'Ningún pedido del mes seleccionado tiene el saldo en cero.',
    }
  }

  return {
    titulo: 'Sin pedidos en el mes',
    texto: 'No se registraron pedidos durante el mes seleccionado.',
  }
}

/**
 * Pedidos del mes seleccionado con filtro por saldo pendiente. Muestra cinco
 * inicialmente y permite cargar todos los que cumplen el filtro activo.
 */
export function DashboardUltimosPedidos({ pedidos, onVerPedido }: DashboardUltimosPedidosProps) {
  const [filtro, setFiltro] = useState<FiltroSaldo>('con-saldo')
  const [mostrarTodos, setMostrarTodos] = useState(false)

  const filtrados = filtrarPedidos(pedidos, filtro)
  const visibles = mostrarTodos ? filtrados : filtrados.slice(0, PEDIDOS_INICIALES)
  const hayMasPedidos = filtrados.length > PEDIDOS_INICIALES
  const estadoVacio = obtenerEstadoVacio(pedidos, filtro)

  const cambiarFiltro = (siguiente: FiltroSaldo) => {
    setFiltro(siguiente)
    setMostrarTodos(false)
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
            onChange={(event) => cambiarFiltro(event.target.value as FiltroSaldo)}
          >
            {FILTROS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filtrados.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state__title">{estadoVacio.titulo}</p>
          <p className="empty-state__text">{estadoVacio.texto}</p>
        </div>
      ) : (
        <>
          <div className="dashboard-pedidos__columns" aria-hidden="true">
            <span>Pedido</span>
            <span className="dashboard-pedidos__num">Total</span>
            <span className="dashboard-pedidos__num">Saldo pendiente</span>
            <span />
          </div>

          <ul className="dashboard-pedidos__lista">
            {visibles.map((pedido) => {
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

          {hayMasPedidos && (
            <div className="dashboard-pedidos__footer">
              {mostrarTodos ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setMostrarTodos(false)}
                >
                  Mostrar menos
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setMostrarTodos(true)}
                >
                  Cargar más pedidos
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
