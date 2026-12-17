import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal } from 'lucide-react'

const MENU_MIN_WIDTH = 196
const MENU_GAP = 6
const VIEWPORT_MARGIN = 8

type MenuPosition = { top: number; left: number }

export type RowMenuItem = {
  label: string
  icon: typeof MoreHorizontal
  tone?: 'danger'
  disabled?: boolean
  onSelect: () => void
}

type RowActionsMenuProps = {
  label: string
  items: RowMenuItem[]
  disabled?: boolean
  /**
   * Contenido del disparador cuando no es el botón de tres puntos, por ejemplo
   * un botón con texto e icono. Abre el mismo menú flotante.
   */
  trigger?: ReactNode
  /** Clases del disparador propio; solo se aplican cuando existe `trigger`. */
  triggerClassName?: string
}

/**
 * Menú flotante de acciones por fila. Mismo comportamiento accesible que el
 * menú de Tallas: foco atrapado por teclado, Escape y reposicionamiento en el
 * viewport.
 */
export function RowActionsMenu({
  label,
  items,
  disabled = false,
  trigger,
  triggerClassName = 'btn',
}: RowActionsMenuProps) {
  const [position, setPosition] = useState<MenuPosition | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const isOpen = position !== null

  const closeMenu = useCallback((restoreFocus = false) => {
    setPosition(null)

    if (restoreFocus) {
      buttonRef.current?.focus()
    }
  }, [])

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect()

    if (!rect) return

    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.right - MENU_MIN_WIDTH),
      window.innerWidth - MENU_MIN_WIDTH - VIEWPORT_MARGIN,
    )

    setPosition({ top: rect.bottom + MENU_GAP, left })
  }

  // Ajusta la posición definitiva con el tamaño real del menú ya renderizado.
  useLayoutEffect(() => {
    const menu = menuRef.current
    const button = buttonRef.current

    if (!isOpen || !menu || !button) return

    const buttonRect = button.getBoundingClientRect()
    const menuRect = menu.getBoundingClientRect()
    const spaceBelow = window.innerHeight - buttonRect.bottom
    const fitsBelow = spaceBelow >= menuRect.height + MENU_GAP + VIEWPORT_MARGIN

    const top = fitsBelow
      ? buttonRect.bottom + MENU_GAP
      : Math.max(VIEWPORT_MARGIN, buttonRect.top - menuRect.height - MENU_GAP)

    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, buttonRect.right - menuRect.width),
      window.innerWidth - menuRect.width - VIEWPORT_MARGIN,
    )

    if (Math.abs(menuRect.top - top) > 0.5 || Math.abs(menuRect.left - left) > 0.5) {
      setPosition({ top, left })
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node

      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return

      closeMenu()
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      closeMenu(true)
    }

    const handleViewportChange = () => closeMenu()

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)

    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')
      ?.focus()

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [isOpen, closeMenu])

  const selectAction = (action: () => void) => {
    buttonRef.current?.focus()
    setPosition(null)
    action()
  }

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const menuItems = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? [],
    )

    if (menuItems.length === 0) return

    if (event.key === 'Home') {
      event.preventDefault()
      menuItems[0].focus()
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      menuItems[menuItems.length - 1].focus()
      return
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    event.preventDefault()

    const currentIndex = menuItems.findIndex((item) => item === document.activeElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex = (currentIndex + step + menuItems.length) % menuItems.length
    menuItems[nextIndex].focus()
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={trigger ? triggerClassName : 'row-actions'}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={label}
        disabled={disabled}
      >
        {trigger ?? <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />}
      </button>

      {isOpen &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            className="menu"
            role="menu"
            aria-label={label}
            style={{ top: position.top, left: position.left }}
            onKeyDown={handleMenuKeyDown}
          >
            {items.map((item) => {
              const Icon = item.icon

              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  className={item.tone === 'danger' ? 'menu__item menu__item--danger' : 'menu__item'}
                  disabled={item.disabled}
                  onClick={() => selectAction(item.onSelect)}
                >
                  <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                  {item.label}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
