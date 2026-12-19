import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from '../auth/auth-context'
import { DashboardActividadChart } from './DashboardActividadChart'
import { DashboardGastosMes } from './DashboardGastosMes'
import { DashboardPanelFinanciero } from './DashboardPanelFinanciero'
import { DashboardResumenCards } from './DashboardResumenCards'
import { DashboardUltimosPedidos } from './DashboardUltimosPedidos'
import {
  etiquetaMes,
  getSantiagoMesActual,
  listarMesesSelector,
  type MesDashboard,
} from './dashboard-utils'
import { useDashboardMesesQuery, useDashboardResumenQuery } from './use-dashboard'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando dashboard…</span>

      <div className="dashboard-cards" aria-hidden="true">
        {[0, 1, 2, 3].map((card) => (
          <div className="card dashboard-card" key={card}>
            <span className="skeleton dashboard-skeleton__label" />
            <span className="skeleton dashboard-skeleton__valor" />
            <span className="skeleton dashboard-skeleton__meta" />
          </div>
        ))}
      </div>

      <div className="dashboard-central" aria-hidden="true">
        <div className="card dashboard-chart">
          <div className="dashboard-chart__head">
            <span className="skeleton dashboard-skeleton__titulo" />
            <span className="skeleton dashboard-skeleton__subtitulo" />
          </div>
          <span className="skeleton dashboard-skeleton__grafico" />
        </div>

        <div className="card dashboard-panel">
          <div className="dashboard-panel__block">
            <span className="skeleton dashboard-skeleton__titulo" />
            <span className="skeleton dashboard-skeleton__valor" />
            <span className="skeleton dashboard-skeleton__meta" />
          </div>
          <div className="dashboard-panel__block">
            <span className="skeleton dashboard-skeleton__titulo" />
            <span className="skeleton dashboard-skeleton__fila" />
            <span className="skeleton dashboard-skeleton__fila" />
          </div>
        </div>
      </div>

      <div className="card dashboard-pedidos" aria-hidden="true">
        <div className="dashboard-pedidos__head">
          <span className="skeleton dashboard-skeleton__titulo" />
        </div>
        {[0, 1, 2].map((row) => (
          <span className="skeleton dashboard-skeleton__fila-ancha" key={row} />
        ))}
      </div>

      <div className="card dashboard-pedidos" aria-hidden="true">
        <div className="dashboard-pedidos__head">
          <span className="skeleton dashboard-skeleton__titulo" />
        </div>
        {[0, 1, 2].map((row) => (
          <span className="skeleton dashboard-skeleton__fila-ancha" key={row} />
        ))}
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const userId = session?.user.id
  const mesActual = useMemo(() => getSantiagoMesActual(), [])
  const [mes, setMes] = useState<MesDashboard>(mesActual)

  const mesesQuery = useDashboardMesesQuery(userId)
  const datosQuery = useDashboardResumenQuery(userId, mes)

  const mesesDisponibles = useMemo(
    () => listarMesesSelector(mesesQuery.data ?? null, mesActual, mes),
    [mesesQuery.data, mesActual, mes],
  )

  const datos = datosQuery.data

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Dashboard financiero</h1>
          <p className="page-head__text">Datos divididos y comparados por meses.</p>
        </div>

        <div className="dashboard-mes">
          <label className="visually-hidden" htmlFor="dashboard-mes">
            Seleccionar mes
          </label>

          <select
            id="dashboard-mes"
            className="select dashboard-mes__select"
            value={mes}
            onChange={(event) => setMes(event.target.value)}
          >
            {mesesDisponibles.map((opcion) => (
              <option key={opcion} value={opcion}>
                {etiquetaMes(opcion)}
              </option>
            ))}
          </select>
        </div>
      </header>

      {datosQuery.isPending ? (
        <DashboardSkeleton />
      ) : datosQuery.isError ? (
        <section className="card dashboard-feedback" aria-label="Error al cargar el dashboard">
          <div className="banner banner--error" role="alert">
            <span>
              {getErrorMessage(datosQuery.error, 'No se pudieron cargar los datos del dashboard.')}
            </span>

            <button
              type="button"
              className="btn btn--sm btn--secondary"
              onClick={() => void datosQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        </section>
      ) : datos ? (
        <>
          <DashboardResumenCards indicadores={datos.indicadores} mesSeleccionado={mes} />

          <div className="dashboard-central">
            <DashboardActividadChart
              key={`actividad-${mes}`}
              meses={datos.meses}
              mesSeleccionado={mes}
            />
            <DashboardPanelFinanciero
              cuentasPorCobrar={datos.cuentasPorCobrar}
              pagosPorCuenta={datos.pagosPorCuenta}
            />
          </div>

          <DashboardGastosMes 
            key={`gastos-${mes}`} 
            userId={userId} 
            mesSeleccionado={mes} />

          <DashboardUltimosPedidos
            key={`ultimos-${mes}`}
            userId={userId}
            mesSeleccionado={mes}
            pedidosEnMes={datos.indicadores.pedidosCreados}
            onVerPedido={(pedidoId) => navigate(`/pedido/${pedidoId}`)}
          />
        </>
      ) : null}
    </>
  )
}
