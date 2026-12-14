import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { formatCLP } from '../../lib/currency'
import { formatFechaPago } from './pedido-utils'

export type PagoPanelItem = {
  key: string
  id?: string
  cuentaNombre: string
  monto: number
  fechaPago: string
}

type PagosPanelProps = {
  /** Botón Pagos que ancla el panel. */
  anchorRef: RefObject<HTMLElement | null>
  pagos: PagoPanelItem[]
  puedeAgregar: boolean
  onEdit: (key: string) => void
  onDelete: (key: string) => void
  onAdd: () => void
  onClose: () => void
}

const PANEL_GAP = 6
const VIEWPORT_MARGIN = 8

/**
 * Panel flotante contextual de pagos. Se abre hacia arriba porque el botón
 * Pagos está en el pie del modal; conserva la superficie, bordes, sombra y
 * tipografía del menú contextual existente (.menu) y reutiliza RowActionsMenu
 * para el botón de tres puntos y el menú Editar pago / Eliminar pago.
 */
export function PagosPanel({
  anchorRef,
  pagos,
  puedeAgregar,
  onEdit,
  onDelete,
  onAdd,
  onClose,
}: PagosPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<CSSProperties | null>(null)

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current
    const panel = panelRef.current

    if (!anchor || !panel) return

    const anchorRect = anchor.getBoundingClientRect()
    const panelRect = panel.getBoundingClientRect()
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, anchorRect.left),
      Math.max(VIEWPORT_MARGIN, window.innerWidth - panelRect.width - VIEWPORT_MARGIN),
    )
    const bottom = Math.max(VIEWPORT_MARGIN, window.innerHeight - anchorRect.top + PANEL_GAP)

    setPosition({ left, bottom })
  }, [anchorRef])

  useLayoutEffect(() => {
    updatePosition()
    panelRef.current?.focus()
  }, [updatePosition])

  useEffect(() => {
    const handleResize = () => updatePosition()

    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleResize, true)

    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleResize, true)
    }
  }, [updatePosition])

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node

      if (panelRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return

      // Los menús contextuales (RowActionsMenu) viven en un portal: pulsar una
      // acción de una fila no debe cerrar el panel antes de ejecutarla.
      if (target instanceof Element && target.closest('[role="menu"]')) return

      onClose()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return

      // Si hay un menú de fila abierto, su propio manejador lo cierra primero.
      if (document.querySelector('[role="menu"]')) return

      event.preventDefault()
      event.stopPropagation()
      onClose()
      anchorRef.current?.focus()
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [anchorRef, onClose])

  const handleEdit = (item: PagoPanelItem) => onEdit(item.key)
  const handleDelete = (item: PagoPanelItem) => onDelete(item.key)

  return createPortal(
    <div
      ref={panelRef}
      className="menu pagos-panel"
      role="dialog"
      aria-label="Pagos registrados"
      tabIndex={-1}
      style={position ?? { left: 0, bottom: 0, visibility: 'hidden' }}
    >
      <p className="pagos-panel__title">Pagos registrados</p>

      {pagos.length === 0 ? (
        <p className="pagos-panel__empty">Aún no hay pagos registrados en este pedido.</p>
      ) : (
        <ul className="pagos-panel__list">
          {pagos.map((item) => {
            const actions: RowMenuItem[] = [
              {
                label: 'Editar pago',
                icon: Pencil,
                onSelect: () => handleEdit(item),
              },
              {
                label: 'Eliminar pago',
                icon: Trash2,
                tone: 'danger',
                onSelect: () => handleDelete(item),
              },
            ]

            return (
              <li className="pago-fila" key={item.key}>
                <span className="pago-fila__body">
                  <span className="pago-fila__cuenta" title={item.cuentaNombre}>
                    {item.cuentaNombre}
                  </span>
                  <span className="pago-fila__fecha">{formatFechaPago(item.fechaPago)}</span>
                </span>

                <span className="pago-fila__monto">{formatCLP(item.monto)}</span>

                <RowActionsMenu
                  label={`Acciones para el pago de ${item.cuentaNombre}`}
                  items={actions}
                />
              </li>
            )
          })}
        </ul>
      )}

      <div className="pagos-panel__footer">
        <button
          type="button"
          className="btn btn--secondary btn--sm pagos-panel__add"
          onClick={onAdd}
          disabled={!puedeAgregar}
        >
          <Plus size={14} strokeWidth={2} aria-hidden="true" />
          Nuevo pago
        </button>

        {!puedeAgregar && (
          <p className="pagos-panel__hint">El pedido ya está pagado por completo.</p>
        )}
      </div>
    </div>,
    document.body,
  )
}
