import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { formatCLP } from '../../lib/currency'
import type { ResumenMesDashboard } from './dashboard-api'
import {
  etiquetaMes,
  etiquetaMesCorta,
  formatearDiferenciaNeta,
  type MesDashboard,
} from './dashboard-utils'

const TOOLTIP_GAP = 8
const VIEWPORT_MARGIN = 8
const ALTURA_MAXIMA = 84

type TooltipPosicion = {
  mes: MesDashboard
  top: number
  left: number
}

type DashboardActividadChartProps = {
  meses: ResumenMesDashboard[]
  mesSeleccionado: MesDashboard
}

/**
 * Actividad de los últimos cinco meses: columnas apiladas con gastos en la
 * base y pagos recibidos encima. El tooltip reutiliza la superficie `.menu` y
 * se abre en portal para no quedar recortado.
 */
export function DashboardActividadChart({
  meses,
  mesSeleccionado,
}: DashboardActividadChartProps) {
  const [hoverKey, setHoverKey] = useState<MesDashboard | null>(null)
  const [pinnedKey, setPinnedKey] = useState<MesDashboard | null>(null)
  const [posicion, setPosicion] = useState<TooltipPosicion | null>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)

  const activeKey = hoverKey ?? pinnedKey
  const mesActivo = activeKey ? meses.find((mes) => mes.mes === activeKey) ?? null : null
  const posicionVisible = posicion && posicion.mes === activeKey ? posicion : null

  useEffect(() => {
    if (!activeKey) return

    const cerrar = () => {
      setHoverKey(null)
      setPinnedKey(null)
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node

      if (tooltipRef.current?.contains(target)) return
      if (plotRef.current?.contains(target)) return

      cerrar()
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') cerrar()
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', cerrar, true)
    window.addEventListener('resize', cerrar)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', cerrar, true)
      window.removeEventListener('resize', cerrar)
    }
  }, [activeKey])

  useLayoutEffect(() => {
    if (!activeKey || !tooltipRef.current || !plotRef.current) return

    const columna = plotRef.current.querySelector<HTMLElement>(`[data-mes="${activeKey}"]`)
    if (!columna) return

    const columnaRect = columna.getBoundingClientRect()
    const tooltipRect = tooltipRef.current.getBoundingClientRect()
    const cabeArriba = columnaRect.top >= tooltipRect.height + TOOLTIP_GAP + VIEWPORT_MARGIN
    const top = cabeArriba
      ? columnaRect.top - tooltipRect.height - TOOLTIP_GAP
      : Math.min(
          columnaRect.bottom + TOOLTIP_GAP,
          window.innerHeight - tooltipRect.height - VIEWPORT_MARGIN,
        )
    const centrado = columnaRect.left + columnaRect.width / 2 - tooltipRect.width / 2
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, centrado),
      window.innerWidth - tooltipRect.width - VIEWPORT_MARGIN,
    )

    setPosicion({ mes: activeKey, top: Math.max(VIEWPORT_MARGIN, top), left })
  }, [activeKey, mesActivo])

  const maxTotal = Math.max(
    1,
    ...meses.map((mes) => mes.pagosRecibidos + mes.gastos),
  )
  const netoActivo = mesActivo
    ? formatearDiferenciaNeta(mesActivo.pagosRecibidos, mesActivo.gastos)
    : null

  return (
    <section className="card dashboard-chart" aria-labelledby="dashboard-actividad-titulo">
      <div className="dashboard-chart__head">
        <h2 className="dashboard-chart__title" id="dashboard-actividad-titulo">
          Actividad mensual
        </h2>
        <p className="dashboard-chart__subtitle">
          Pagos recibidos y gastos durante los últimos cinco meses.
        </p>
      </div>

      <div className="dashboard-chart__plot" ref={plotRef}>
        {meses.map((mes) => {
          const total = mes.pagosRecibidos + mes.gastos
          const altura = total > 0 ? Math.max((total / maxTotal) * ALTURA_MAXIMA, 2) : 0
          const neto = formatearDiferenciaNeta(mes.pagosRecibidos, mes.gastos)
          const activo = mes.mes === activeKey
          const seleccionado = mes.mes === mesSeleccionado
          const descripcion = `${etiquetaMes(mes.mes)}: ${mes.pedidos} ${
            mes.pedidos === 1 ? 'pedido' : 'pedidos'
          }, pagos recibidos ${formatCLP(mes.pagosRecibidos)}, gastos ${formatCLP(
            mes.gastos,
          )}, pagos recibidos menos gastos ${neto.texto}.`
          const clases = [
            'dashboard-chart__columna',
            seleccionado ? 'dashboard-chart__columna--seleccionada' : '',
            activo ? 'dashboard-chart__columna--activa' : '',
          ]
            .filter(Boolean)
            .join(' ')

          return (
            <button
              key={mes.mes}
              type="button"
              className={clases}
              data-mes={mes.mes}
              aria-label={descripcion}
              aria-describedby={activo ? 'dashboard-chart-tooltip' : undefined}
              onMouseEnter={() => setHoverKey(mes.mes)}
              onMouseLeave={() => setHoverKey((actual) => (actual === mes.mes ? null : actual))}
              onFocus={() => setHoverKey(mes.mes)}
              onBlur={() => setHoverKey((actual) => (actual === mes.mes ? null : actual))}
              onClick={() => {
                setPinnedKey(mes.mes)
                setHoverKey(null)
              }}
            >
              <span className="dashboard-chart__barra" aria-hidden="true">
                <span
                  className={`dashboard-chart__neto dashboard-chart__neto--${neto.tono}`}
                  style={{ bottom: `calc(${altura}% + 4px)` }}
                >
                  {neto.texto}
                </span>
                <span
                  className="dashboard-chart__apilado"
                  style={altura > 0 ? { height: `${altura}%` } : undefined}
                >
                  {mes.pagosRecibidos > 0 && (
                    <span
                      className="dashboard-chart__segmento dashboard-chart__segmento--pagos"
                      style={{ flexGrow: mes.pagosRecibidos }}
                    />
                  )}
                  {mes.gastos > 0 && (
                    <span
                      className="dashboard-chart__segmento dashboard-chart__segmento--gastos"
                      style={{ flexGrow: mes.gastos }}
                    />
                  )}
                </span>
              </span>
              <span className="dashboard-chart__mes">{etiquetaMesCorta(mes.mes)}</span>
            </button>
          )
        })}
      </div>

      {mesActivo &&
        createPortal(
          <div
            ref={tooltipRef}
            id="dashboard-chart-tooltip"
            role="tooltip"
            className="menu dashboard-tooltip"
            style={{
              top: posicionVisible?.top ?? -9999,
              left: posicionVisible?.left ?? -9999,
              visibility: posicionVisible ? 'visible' : 'hidden',
            }}
          >
            <p className="dashboard-tooltip__mes">{etiquetaMes(mesActivo.mes).toUpperCase()}</p>

            <dl className="dashboard-tooltip__lista">
              <div className="dashboard-tooltip__fila">
                <dt>Pedidos</dt>
                <dd>{mesActivo.pedidos}</dd>
              </div>
              <div className="dashboard-tooltip__fila">
                <dt>Pagos recibidos</dt>
                <dd>{formatCLP(mesActivo.pagosRecibidos)}</dd>
              </div>
              <div className="dashboard-tooltip__fila">
                <dt>Total de Gastos</dt>
                <dd className="dashboard-tooltip__valor-gastos">{formatCLP(mesActivo.gastos)}</dd>
              </div>
            </dl>

            <div className="dashboard-tooltip__divisor" role="separator" />

            <dl className="dashboard-tooltip__lista dashboard-tooltip__lista--neto">
              <div className="dashboard-tooltip__fila">
                <dt>Pagos recibidos − Gastos</dt>
                <dd
                  className={`dashboard-tooltip__neto dashboard-tooltip__neto--${
                    netoActivo?.tono ?? 'neutral'
                  }`}
                >
                  {netoActivo?.texto ?? formatCLP(0)}
                </dd>
              </div>
            </dl>
          </div>,
          document.body,
        )}
    </section>
  )
}

