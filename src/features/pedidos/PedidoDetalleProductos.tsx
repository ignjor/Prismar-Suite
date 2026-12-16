import { useMemo, useState } from 'react'
import { Calendar, Check, ChevronDown, Search, ToggleLeft } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import type { TipoPrenda } from '../tipos-prenda/tipos-prenda-api'
import type { PedidoItem } from './pedidos-api'
import { filtrarProductos } from './pedido-detalle-utils'
import { formatFechaEntrega, tiempoRestante, type TonoTiempo } from './pedido-utils'

type PedidoDetalleProductosProps = {
  items: PedidoItem[]
  tiposPrenda: TipoPrenda[]
  fechaEntrega: string
  hoy: string
  entregado: boolean
  isBusy: boolean
  onCambiarEstadoItem: (item: PedidoItem) => void
}

const TONO_CLASE: Record<TonoTiempo, string> = {
  neutral: 'pedido-tiempo--neutral',
  soon: 'pedido-tiempo--soon',
  warning: 'pedido-tiempo--warning',
  urgent: 'pedido-tiempo--urgent',
}

type EstadoProductoFiltro = 'todos' | 'pendientes' | 'completos'

type FilaProductoProps = {
  item: PedidoItem
  tipoPrenda: TipoPrenda | null
  entregado: boolean
  isBusy: boolean
  abierto: boolean
  onToggleMedidas: () => void
  onCambiarEstado: () => void
}

function FilaProducto({
  item,
  tipoPrenda,
  entregado,
  isBusy,
  abierto,
  onToggleMedidas,
  onCambiarEstado,
}: FilaProductoProps) {
  const panelId = `pedido-detalle-medidas-${item.id}`
  const medidas = Object.entries(item.medidas)
  const subtotal = item.precio * item.cantidad
  const tieneValores = medidas.some(([, valor]) => valor.trim() !== '')
  const tipoAdmiteMedidas = tipoPrenda ? tipoPrenda.medidas.length > 0 : medidas.length > 0

  const acciones: RowMenuItem[] = [
    {
      label: item.completo ? 'Marcar como pendiente' : 'Marcar como completado',
      icon: item.completo ? ToggleLeft : Check,
      disabled: entregado || isBusy,
      onSelect: onCambiarEstado,
    },
  ]

  return (
    <li className="pedido-detalle-item">
      <div className="pedido-detalle-item__producto">
        <div className="pedido-detalle-item__info">
          <span className="pedido-detalle-item__nombre" title={item.nombre}>
            {item.nombre}
          </span>

          <div className="pedido-detalle-item__tags">
            <span className="pedido-detalle-item__tag">Talla {item.talla}</span>
          </div>
        </div>
      </div>

      <div className="pedido-detalle-item__empresa">
        {item.empresa ? (
          <span className="pedido-row__empresa-nombre" title={item.empresa}>
            {item.empresa}
          </span>
        ) : (
          <span className="pedido-row__vacio">Sin empresa</span>
        )}
      </div>

      <div className="pedido-detalle-item__total">
        <span className="pedido-detalle-item__cantidad">
          {item.cantidad} {item.cantidad === 1 ? 'unidad' : 'unidades'}
        </span>

        <span className="pedido-row__total pedido-detalle-item__importe">
          {formatCLP(subtotal)}
        </span>
      </div>

      <div className="pedido-detalle-item__estado">
        <span className={item.completo ? 'pill pill--new' : 'pill pill--used'}>
          {item.completo ? 'Completo' : 'Pendiente'}
        </span>
      </div>

      <div className="pedido-detalle-item__acciones">
        <RowActionsMenu
          label={`Acciones para ${item.nombre} talla ${item.talla}`}
          items={acciones}
          disabled={isBusy}
        />
      </div>

      {tieneValores ? (
        <div className="pedido-item__medidas pedido-detalle-item__medidas">
          <button
            type="button"
            className="pedido-item__medidas-toggle"
            aria-expanded={abierto}
            aria-controls={panelId}
            onClick={onToggleMedidas}
          >
            <ChevronDown
              size={13}
              strokeWidth={2}
              className={
                abierto
                  ? 'pedido-item__medidas-chevron is-open'
                  : 'pedido-item__medidas-chevron'
              }
              aria-hidden="true"
            />

            <span className="pedido-item__label">Medidas personalizadas</span>
          </button>

          <div className="pedido-medidas" id={panelId} hidden={!abierto}>
            {medidas.map(([nombre, valor]) => (
              <div className="pedido-medida" key={nombre}>
                <span className="pedido-medida__name">{nombre}</span>
                <span className="pedido-detalle-medida__valor">{valor || '—'}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="pedido-item__sin-medidas pedido-detalle-item__medidas-nota">
          {tipoAdmiteMedidas
            ? 'Sin medidas para este producto'
            : 'Sin medidas para este tipo de prenda.'}
        </p>
      )}
    </li>
  )
}

/**
 * Productos del pedido con buscador y filtro de estado. La entrega comprometida
 * es un bloque independiente encima de la tarjeta de productos. La cantidad es
 * solo lectura en esta vista.
 */
export function PedidoDetalleProductos({
  items,
  tiposPrenda,
  fechaEntrega,
  hoy,
  entregado,
  isBusy,
  onCambiarEstadoItem,
}: PedidoDetalleProductosProps) {
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoProductoFiltro>('todos')
  const [medidasAbiertas, setMedidasAbiertas] = useState<Set<string>>(() => new Set())

  const visibles = useMemo(() => {
    const porBusqueda = filtrarProductos(items, busqueda)

    if (estadoFiltro === 'todos') return porBusqueda

    return porBusqueda.filter((item) =>
      estadoFiltro === 'completos' ? item.completo : !item.completo,
    )
  }, [items, busqueda, estadoFiltro])

  const hayBusqueda = busqueda.trim() !== ''
  const hayFiltros = hayBusqueda || estadoFiltro !== 'todos'
  const tipoPorNombre = useMemo(
    () => new Map(tiposPrenda.map((tipo) => [tipo.nombre, tipo])),
    [tiposPrenda],
  )
  const tiempo = tiempoRestante(fechaEntrega, hoy)
  const tonoBanner = entregado ? 'neutral' : tiempo.tono
  const claseTiempo = entregado ? 'pedido-tiempo--entregado' : TONO_CLASE[tiempo.tono]
  const textoTiempo = entregado ? 'Pedido Entregado' : tiempo.texto

  const limpiarFiltros = () => {
    setBusqueda('')
    setEstadoFiltro('todos')
  }

  const toggleMedidas = (itemId: string) => {
    setMedidasAbiertas((actuales) => {
      const siguientes = new Set(actuales)

      if (siguientes.has(itemId)) siguientes.delete(itemId)
      else siguientes.add(itemId)

      return siguientes
    })
  }

  const renderContenido = () => {
    if (items.length === 0) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Este pedido no tiene productos</p>
          <p className="empty-state__text">
            Agrega productos desde «Editar pedido» para poder verlos y entregar el pedido.
          </p>
        </div>
      )
    }

    if (visibles.length === 0) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">
            {hayBusqueda && estadoFiltro === 'todos'
              ? `Ningún producto coincide con la búsqueda «${busqueda.trim()}».`
              : 'Ningún producto coincide con la búsqueda o el filtro seleccionado.'}
          </p>

          {hayFiltros && (
            <div className="empty-state__actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={limpiarFiltros}
              >
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
      )
    }

    return (
      <div className="pedido-detalle-items">
        <div className="pedido-detalle-items__head" aria-hidden="true">
          <span>Producto</span>
          <span>Empresa</span>
          <span className="is-num">Total</span>
          <span>Estado</span>
          <span />
        </div>

        <ul className="pedido-detalle-items__list">
          {visibles.map((item) => (
            <FilaProducto
              key={item.id}
              item={item}
              tipoPrenda={item.tipoPrenda ? tipoPorNombre.get(item.tipoPrenda) ?? null : null}
              entregado={entregado}
              isBusy={isBusy}
              abierto={medidasAbiertas.has(item.id)}
              onToggleMedidas={() => toggleMedidas(item.id)}
              onCambiarEstado={() => onCambiarEstadoItem(item)}
            />
          ))}
        </ul>
      </div>
    )
  }

  return (
    <>
      <div className={`pedido-detalle__entrega pedido-detalle__entrega--${tonoBanner}`}>
        <Calendar size={15} strokeWidth={1.75} aria-hidden="true" />

        <p className="pedido-detalle__entrega-texto">
          Entrega comprometida: <strong>{formatFechaEntrega(fechaEntrega)}</strong>.{' '}
          <span className={`pedido-tiempo ${claseTiempo}`}>{textoTiempo}</span>.
        </p>
      </div>

      <section className="card pedido-detalle__productos" aria-label="Productos del pedido">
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
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar producto, talla o empresa"
              aria-label="Buscar productos del pedido"
              autoComplete="off"
            />
          </div>

          <label className="pedidos-filtro">
            <span className="visually-hidden">Filtrar productos por estado</span>

            <select
              className="select toolbar__filter"
              value={estadoFiltro}
              onChange={(event) => setEstadoFiltro(event.target.value as EstadoProductoFiltro)}
            >
              <option value="todos">Todos</option>
              <option value="pendientes">Pendientes</option>
              <option value="completos">Completos</option>
            </select>
          </label>

          <span className="toolbar__meta">
            {visibles.length} {visibles.length === 1 ? 'producto' : 'productos'}
          </span>
        </div>

        {renderContenido()}
      </section>
    </>
  )
}

