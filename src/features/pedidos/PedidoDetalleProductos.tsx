import { useMemo, useState } from 'react'
import { Check, ChevronDown, Search, ToggleLeft } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import type { PedidoItem } from './pedidos-api'
import { filtrarProductos } from './pedido-detalle-utils'
import { formatFechaEntrega, tiempoRestante, type TonoTiempo } from './pedido-utils'

type PedidoDetalleProductosProps = {
  items: PedidoItem[]
  fechaEntrega: string
  hoy: string
  entregado: boolean
  isBusy: boolean
  onEntregar: () => void
  onCambiarEstadoItem: (item: PedidoItem) => void
}

const TONO_CLASE: Record<TonoTiempo, string> = {
  neutral: 'pedido-tiempo--neutral',
  soon: 'pedido-tiempo--soon',
  urgent: 'pedido-tiempo--urgent',
}

type FilaProductoProps = {
  item: PedidoItem
  entregado: boolean
  isBusy: boolean
  abierto: boolean
  onToggleMedidas: () => void
  onCambiarEstado: () => void
}

function FilaProducto({
  item,
  entregado,
  isBusy,
  abierto,
  onToggleMedidas,
  onCambiarEstado,
}: FilaProductoProps) {
  const panelId = `pedido-detalle-medidas-${item.id}`
  const medidas = Object.entries(item.medidas)
  const subtotal = item.precio * item.cantidad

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
          <span className="pedido-detalle-item__nombre">{item.nombre}</span>

          <div className="pedido-detalle-item__tags">
            <span className="pedido-detalle-item__tag">Talla {item.talla}</span>
            {item.empresa && <span className="pedido-detalle-item__tag">{item.empresa}</span>}
          </div>

          <span className="pedido-detalle-item__precio">
            Precio unitario <strong>{formatCLP(item.precio)}</strong>
          </span>

          <button
            type="button"
            className="pedido-item__medidas-toggle pedido-detalle-item__medidas-toggle"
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

            <span>Ver medidas y edición</span>
          </button>
        </div>
      </div>

      <div className="pedido-detalle-item__estado">
        <span className={item.completo ? 'pill pill--new' : 'pill pill--used'}>
          {item.completo ? 'Completo' : 'Pendiente'}
        </span>
      </div>

      <div className="pedido-detalle-item__cantidad">
        <span className="pedido-detalle-item__unidades">
          {item.cantidad} {item.cantidad === 1 ? 'unidad' : 'unidades'}
        </span>
        <span className="pedido-detalle-item__subtotal">{formatCLP(subtotal)}</span>
      </div>

      <div className="pedido-detalle-item__acciones">
        <RowActionsMenu
          label={`Acciones para ${item.nombre} talla ${item.talla}`}
          items={acciones}
          disabled={isBusy}
        />
      </div>

      <div className="pedido-detalle-item__medidas" id={panelId} hidden={!abierto}>
        {medidas.length === 0 ? (
          <p className="pedido-item__sin-medidas">
            Sin medidas registradas para este producto.
          </p>
        ) : (
          <div className="pedido-medidas">
            {medidas.map(([nombre, valor]) => (
              <div className="pedido-medida" key={nombre}>
                <span className="pedido-medida__name">{nombre}</span>
                <span className="pedido-detalle-medida__valor">{valor || '—'}</span>
              </div>
            ))}
          </div>
        )}

        <p className="field__hint">
          Para modificar medidas, precio o cantidad usa «Editar pedido» en el menú del pedido.
        </p>
      </div>
    </li>
  )
}

/**
 * Tarjeta «Productos del pedido». La entrega comprometida se muestra fuera de
 * la tabla, antes del título. La cantidad es solo lectura en esta vista.
 */
export function PedidoDetalleProductos({
  items,
  fechaEntrega,
  hoy,
  entregado,
  isBusy,
  onEntregar,
  onCambiarEstadoItem,
}: PedidoDetalleProductosProps) {
  const [busqueda, setBusqueda] = useState('')
  const [medidasAbiertas, setMedidasAbiertas] = useState<Set<string>>(() => new Set())

  const visibles = useMemo(() => filtrarProductos(items, busqueda), [items, busqueda])
  const tiempo = tiempoRestante(fechaEntrega, hoy)
  const claseTiempo = entregado ? 'pedido-tiempo--neutral' : TONO_CLASE[tiempo.tono]
  const textoTiempo = entregado ? 'Pedido entregado' : tiempo.texto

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
            Ningún producto coincide con la búsqueda «{busqueda.trim()}».
          </p>

          <div className="empty-state__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setBusqueda('')}
            >
              Limpiar búsqueda
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="pedido-detalle-items">
        <div className="pedido-detalle-items__head" aria-hidden="true">
          <span>Producto</span>
          <span>Estado de confección</span>
          <span className="is-num">Cantidad y total</span>
          <span className="is-actions">Acciones</span>
        </div>

        <ul className="pedido-detalle-items__list">
          {visibles.map((item) => (
            <FilaProducto
              key={item.id}
              item={item}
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
    <section
      className="card pedido-detalle__productos"
      aria-labelledby="pedido-productos-title"
    >
      <p className="pedido-detalle__entrega">
        Entrega comprometida: <strong>{formatFechaEntrega(fechaEntrega)}</strong>.{' '}
        <span className={`pedido-tiempo ${claseTiempo}`}>{textoTiempo}</span>.
      </p>

      <div className="pedido-detalle__card-head">
        <h2 className="pedido-detalle__card-title" id="pedido-productos-title">
          Productos del pedido
        </h2>
      </div>

      <div className="toolbar pedido-detalle__toolbar">
        <div className="toolbar__search pedido-detalle__search">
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

        {entregado ? (
          <button
            type="button"
            className="btn btn--secondary pedido-detalle__entregar"
            disabled
            title="El pedido ya fue entregado."
          >
            <Check size={15} strokeWidth={2} aria-hidden="true" />
            Pedido entregado
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary pedido-detalle__entregar"
            onClick={onEntregar}
            disabled={isBusy || items.length === 0}
          >
            <Check size={15} strokeWidth={2} aria-hidden="true" />
            Marcar pedido como entregado
          </button>
        )}
      </div>

      {renderContenido()}
    </section>
  )
}

