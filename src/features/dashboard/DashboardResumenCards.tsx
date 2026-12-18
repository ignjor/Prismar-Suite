import { ClipboardList, Minus, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react'

import { formatCLP } from '../../lib/currency'
import type { IndicadoresDashboard } from './dashboard-api'
import {
  etiquetaMes,
  formatearCantidad,
  formatearVariacionPorcentaje,
  sumarMeses,
  type MesDashboard,
} from './dashboard-utils'

type DashboardResumenCardsProps = {
  indicadores: IndicadoresDashboard
  mesSeleccionado: MesDashboard
}

/**
 * Cuatro indicadores del mes seleccionado. Pagos recibidos y su variación usan
 * la fecha del pago; pedidos creados y valor de pedidos usan la fecha de creación
 * y contabilizan únicamente pedidos activos.
 */
export function DashboardResumenCards({
  indicadores,
  mesSeleccionado,
}: DashboardResumenCardsProps) {
  const mesAnterior = sumarMeses(mesSeleccionado, -1)
  const pagosAnterior = indicadores.pagosMesAnterior
  const variacion = indicadores.variacionPorcentaje

  const tonoVariacion =
    variacion === null ? 'sin-base' : variacion > 0 ? 'positiva' : variacion < 0 ? 'negativa' : 'neutral'
  const IconoVariacion =
    variacion !== null && variacion > 0
      ? TrendingUp
      : variacion !== null && variacion < 0
        ? TrendingDown
        : Minus

  return (
    <section className="dashboard-cards" aria-label={`Indicadores de ${etiquetaMes(mesSeleccionado)}`}>
      <article className="card dashboard-card">
        <div className="dashboard-card__head">
          <h2 className="dashboard-card__label">Pagos recibidos</h2>
          <Wallet
            size={16}
            strokeWidth={1.75}
            className="dashboard-card__icon"
            aria-hidden="true"
          />
        </div>

        <p className="dashboard-card__value">{formatCLP(indicadores.pagosRecibidos)}</p>
        <p className="dashboard-card__meta">Pagos con fecha en el período</p>
      </article>

      <article className="card dashboard-card">
        <div className="dashboard-card__head">
          <h2 className="dashboard-card__label">Pedidos creados</h2>
          <ClipboardList
            size={16}
            strokeWidth={1.75}
            className="dashboard-card__icon"
            aria-hidden="true"
          />
        </div>

        <p className="dashboard-card__value">{formatearCantidad(indicadores.pedidosCreados)}</p>
        <p className="dashboard-card__meta">Activos según fecha de creación</p>
      </article>

      <article className="card dashboard-card">
        <div className="dashboard-card__head">
          <h2 className="dashboard-card__label">Valor de pedidos</h2>
          <Receipt
            size={16}
            strokeWidth={1.75}
            className="dashboard-card__icon"
            aria-hidden="true"
          />
        </div>

        <p className="dashboard-card__value">{formatCLP(indicadores.valorPedidos)}</p>
        <p className="dashboard-card__meta">Total oficial de pedidos activos</p>
      </article>

      <article className={`card dashboard-card dashboard-card--${tonoVariacion}`}>
        <div className="dashboard-card__head">
          <h2 className="dashboard-card__label">Comparación de pagos</h2>
          <IconoVariacion
            size={16}
            strokeWidth={1.75}
            className="dashboard-card__icon"
            aria-hidden="true"
          />
        </div>

        {variacion === null ? (
          <p className="dashboard-card__value dashboard-card__value--texto">
            Sin base de comparación
          </p>
        ) : (
          <p className="dashboard-card__value">{formatearVariacionPorcentaje(variacion)}</p>
        )}

        <p className="dashboard-card__meta">
          {variacion === null
            ? `Pagos del mes anterior: ${formatCLP(pagosAnterior)}`
            : `Frente a ${etiquetaMes(mesAnterior).toLowerCase()}`}
        </p>
      </article>
    </section>
  )
}
