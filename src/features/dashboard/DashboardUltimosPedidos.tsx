import { Eye } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import { formatNumeroPedido } from '../pedidos/pedido-utils'
import type { UltimoPedidoDashboard } from './dashboard-api'

type DashboardUltimosPedidosProps = {
  pedidos: UltimoPedidoDashboard[]
  onVerPedido: (pedidoId: string) => void
}

/** Cinco pedidos más recientes del mes seleccionado, con acceso a su detalle real. */
export function DashboardUltimosPedidos({ pedidos, onVerPedido }: DashboardUltimosPedidosProps) {
  return (
    <section className="card dashboard-pedidos" aria-labelledby="dashboard-ultimos-pedidos">
      <div className="dashboard-pedidos__head">
        <h2 className="dashboard-pedidos__title" id="dashboard-ultimos-pedidos">
          Últimos pedidos
        </h2>
      </div>

      {pedidos.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state__title">Sin pedidos en el mes</p>
          <p className="empty-state__text">
            No se registraron pedidos durante el mes seleccionado.
          </p>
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
            {pedidos.map((pedido) => {
              const numero = formatNumeroPedido(pedido.numeroPedido)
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
                        pedido.saldoPendiente > 0
                          ? 'dashboard-pedido__valor'
                          : 'dashboard-pedido__valor dashboard-pedido__valor--cero'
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
        </>
      )}
    </section>
  )
}
