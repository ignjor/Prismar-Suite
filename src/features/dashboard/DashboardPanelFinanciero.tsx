import { formatCLP } from '../../lib/currency'
import type { CuentaPagoDashboard, CuentaPorCobrarDashboard } from './dashboard-api'
import { type MesDashboard } from './dashboard-utils'

type DashboardPanelFinancieroProps = {
  cuentasPorCobrar: CuentaPorCobrarDashboard
  pagosPorCuenta: CuentaPagoDashboard[]
  mesSeleccionado: MesDashboard
}

/**
 * Panel lateral: cuentas por cobrar de los pedidos creados hasta el mes
 * seleccionado y pagos del mes agrupados por cuenta bancaria.
 */
export function DashboardPanelFinanciero({
  cuentasPorCobrar,
  pagosPorCuenta,
}: DashboardPanelFinancieroProps) {
  const { totalPendiente, saldoMesesAnteriores } = cuentasPorCobrar

  return (
    <aside className="card dashboard-panel" aria-label="Información financiera del mes">
      <section className="dashboard-panel__block" aria-labelledby="dashboard-cxc-titulo">
        <h2 className="dashboard-panel__title" id="dashboard-cxc-titulo">
          Cuentas por cobrar
        </h2>

        <p className="dashboard-panel__monto">{formatCLP(totalPendiente)}</p>
        <p className="dashboard-panel__meta">
          {`${formatCLP(saldoMesesAnteriores)} del saldo pendiente corresponde a pedidos de meses anteriores.`}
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
