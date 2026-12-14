import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type ModalProps = {
  title: string
  /** Línea secundaria bajo el título, por ejemplo el número de pedido. */
  description?: string
  children: ReactNode
  footer: ReactNode
  onClose: () => void
  isBusy?: boolean
  /** `wide` para formularios de varias columnas, como el de Productos. */
  size?: 'default' | 'wide'
  /**
   * `dialog` enfoca el panel del diálogo en lugar del primer control, para
   * formularios que no deben enfocar automáticamente ningún campo al abrir.
   */
  initialFocus?: 'first-control' | 'dialog'
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({
  title,
  description,
  children,
  footer,
  onClose,
  isBusy = false,
  size = 'default',
  initialFocus = 'first-control',
}: ModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const isBusyRef = useRef(isBusy)
  const onCloseRef = useRef(onClose)
  const initialFocusRef = useRef(initialFocus)

  useEffect(() => {
    isBusyRef.current = isBusy
  }, [isBusy])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const panel = panelRef.current
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'

    const focusTarget =
      initialFocusRef.current === 'dialog'
        ? panel
        : panel?.querySelector<HTMLElement>('[data-autofocus]') ??
          panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)

    if (focusTarget instanceof HTMLInputElement) {
      focusTarget.focus()
      focusTarget.select()
    } else {
      focusTarget?.focus()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isBusyRef.current) return

        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab' || !panel) return

      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))

      if (focusables.length === 0) return

      const first = focusables[0]
      const last = focusables[focusables.length - 1]

      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [])

  return createPortal(
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget || isBusy) return

        onClose()
      }}
    >
      <div
        className={size === 'wide' ? 'modal modal--wide' : 'modal'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={initialFocus === 'dialog' ? -1 : undefined}
        ref={panelRef}
      >
        <div className="modal__head">
          <h2 className="modal__title" id={titleId}>
            {title}
          </h2>

          {description && (
            <p className="modal__subtitle" id={descriptionId}>
              {description}
            </p>
          )}
        </div>

        <div className="modal__body">{children}</div>

        <div className="modal__footer">{footer}</div>
      </div>
    </div>,
    document.body,
  )
}
