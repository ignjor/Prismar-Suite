import { ClipboardList, Minus, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react'

import { formatCLP } from '../../lib/currency'
import type { ResumenMesDashboard } from './dashboard-api'
import {
  etiquetaMes,
  formatearCantidad,
  formatearVariacionPorcentaje,
  sumarMeses,
  type MesDashboard,
} from './dashboard-utils'

type DashboardResumenCardsProps = {
  meses: ResumenMesDashboard[]
  mesSeleccionado: MesDashboard
}

function calcularVariacion(valorActual: number, valorAnterior: number): number | null {
  if (valorAnterior <= 0) return null

  return ((valorActual - valorAnterior) / valorAnterior) * 100
}

/**
 * Cuatro indicadores del mes seleccionado. Pagos recibidos y su variación usan
 * la fecha del pago; pedidos creados y valor de pedidos usan la fecha de creación.
 */
export function DashboardResumenCards({ meses, mesSeleccionado }: DashboardResumenCardsProps) {
  const actual = meses[meses.length - 1]
  const mesAnterior = sumarMeses(mesSeleccionado, -1)
  const anterior = meses.find((mes) => mes.mes === mesAnterior)
  const pagosAnterior = anterior?.pagosRecibidos ?? 0
  const variacion = calcularVariacion(actual.pagosRecibidos, pagosAnterior)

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

        <p className="dashboard-card__value">{formatCLP(actual.pagosRecibidos)}</p>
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

        <p className="dashboard-card__value">{formatearCantidad(actual.pedidos)}</p>
        <p className="dashboard-card__meta">Según fecha de creación</p>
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

        <p className="dashboard-card__value">{formatCLP(actual.valorPedidos)}</p>
        <p className="dashboard-card__meta">Total oficial de los pedidos</p>
      </article>

      <article className={`card dashboard-card dashboard-card--${tonoVariacion}`}>
        <div className="dashboard-card__head">
          <h2 className="dashboard-card__label">Variación del valor de pagos recibidos</h2>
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
