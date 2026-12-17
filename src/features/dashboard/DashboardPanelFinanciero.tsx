import { formatCLP } from '../../lib/currency'
import type { CuentaPagoDashboard, CuentaPorCobrarDashboard } from './dashboard-api'

type DashboardPanelFinancieroProps = {
  cuentasPorCobrar: CuentaPorCobrarDashboard
  pagosPorCuenta: CuentaPagoDashboard[]
}

/** Panel lateral: saldos pendientes de los pedidos del mes y pagos por cuenta. */
export function DashboardPanelFinanciero({
  cuentasPorCobrar,
  pagosPorCuenta,
}: DashboardPanelFinancieroProps) {
  const { totalPendiente, pedidosPendientes } = cuentasPorCobrar

  return (
    <aside className="card dashboard-panel" aria-label="Información financiera del mes">
      <section className="dashboard-panel__block" aria-labelledby="dashboard-cxc-titulo">
        <h2 className="dashboard-panel__title" id="dashboard-cxc-titulo">
          Cuentas por cobrar
        </h2>

        <p className="dashboard-panel__monto">{formatCLP(totalPendiente)}</p>
        <p className="dashboard-panel__meta">
          {pedidosPendientes === 0
            ? 'Sin saldos pendientes en los pedidos del mes.'
            : `${pedidosPendientes} ${
                pedidosPendientes === 1
                  ? 'pedido mantiene saldo pendiente.'
                  : 'pedidos mantienen saldo pendiente.'
              }`}
        </p>
      </section>

      <section className="dashboard-panel__block" aria-labelledby="dashboard-cuentas-titulo">
        <h2 className="dashboard-panel__title" id="dashboard-cuentas-titulo">
          Pagos por cuenta
        </h2>

        {pagosPorCuenta.length === 0 ? (
          <p className="dashboard-panel__vacio">Sin pagos registrados en el mes.</p>
        ) : (
          <ul className="dashboard-panel__lista">
            {pagosPorCuenta.map((cuenta) => (
              <li className="dashboard-panel__fila" key={cuenta.cuentaBancariaId}>
                <span className="dashboard-panel__cuenta">{cuenta.nombre}</span>
                <span className="dashboard-panel__importe">{formatCLP(cuenta.monto)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  )
}
