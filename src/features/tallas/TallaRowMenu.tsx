import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'

const MENU_MIN_WIDTH = 188
const MENU_GAP = 6
const VIEWPORT_MARGIN = 8

type MenuPosition = { top: number; left: number }

type TallaRowMenuProps = {
  tallaNombre: string
  onEdit: () => void
  onDelete: () => void
}

export function TallaRowMenu({ tallaNombre, onEdit, onDelete }: TallaRowMenuProps) {
  const [position, setPosition] = useState<MenuPosition | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const isOpen = position !== null
  const menuLabel = `Acciones para la talla ${tallaNombre}`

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

    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()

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
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    )

    if (items.length === 0) return

    if (event.key === 'Home') {
      event.preventDefault()
      items[0].focus()
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1].focus()
      return
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    event.preventDefault()

    const currentIndex = items.findIndex((item) => item === document.activeElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex = (currentIndex + step + items.length) % items.length
    items[nextIndex].focus()
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="row-actions"
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={menuLabel}
      >
        <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>

      {isOpen &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            className="menu"
            role="menu"
            aria-label={menuLabel}
            style={{ top: position.top, left: position.left }}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              type="button"
              role="menuitem"
              className="menu__item"
              onClick={() => selectAction(onEdit)}
            >
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
              Editar talla
            </button>

            <button
              type="button"
              role="menuitem"
              className="menu__item menu__item--danger"
              onClick={() => selectAction(onDelete)}
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
              Eliminar talla
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
