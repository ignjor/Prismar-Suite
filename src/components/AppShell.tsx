import { useCallback, useEffect, useState, type FocusEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Outlet } from 'react-router'
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { toast } from 'sonner'

import { DressIcon } from './DressIcon'
import { SiteFooter } from './SiteFooter'
import { getNavGroupsForRole } from './navigation'
import { useAuth } from '../features/auth/auth-context'
import { ROLE_LABELS } from '../features/auth/roles'

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)'

type SidebarTooltipState = {
  label: string
  top: number
  left: number
}

function getUserInitials(email: string): string {
  const [localPart = ''] = email.split('@')
  const words = localPart.split(/[._-]+/).filter(Boolean)

  if (words.length > 1) {
    return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase()
  }

  return localPart.slice(0, 2).toUpperCase()
}

export function AppShell() {
  const { session, profile, role, signOut } = useAuth()
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [tooltip, setTooltip] = useState<SidebarTooltipState | null>(null)

  const navGroups = getNavGroupsForRole(role)
  const email = profile?.email ?? session?.user.email ?? ''
  const displayName = profile ? `${profile.nombre} ${profile.apellido}`.trim() : email
  const initials = profile
    ? `${profile.nombre.charAt(0)}${profile.apellido.charAt(0)}`.toUpperCase()
    : email
      ? getUserInitials(email)
      : ''
  const roleLabel = profile ? ROLE_LABELS[profile.role] : ''

  useEffect(() => {
    if (!isNavOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsNavOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isNavOpen])

  useEffect(() => {
    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)

    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsNavOpen(false)
      } else {
        setTooltip(null)
      }
    }

    mediaQuery.addEventListener('change', handleChange)

    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  const showTooltip = useCallback(
    (label: string, target: HTMLElement) => {
      if (!isSidebarCollapsed || !window.matchMedia(DESKTOP_MEDIA_QUERY).matches) return

      const rect = target.getBoundingClientRect()
      setTooltip({
        label,
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      })
    },
    [isSidebarCollapsed],
  )

  const hideTooltip = useCallback(() => {
    setTooltip(null)
  }, [])

  const handleToggleCollapse = () => {
    setTooltip(null)
    setIsSidebarCollapsed((collapsed) => !collapsed)
  }

  const handleTooltipMouseEnter = (label: string) => (event: MouseEvent<HTMLElement>) => {
    showTooltip(label, event.currentTarget)
  }

  const handleTooltipFocus = (label: string) => (event: FocusEvent<HTMLElement>) => {
    if (event.currentTarget.matches(':focus-visible')) {
      showTooltip(label, event.currentTarget)
    }
  }

  const handleSignOut = async () => {
    setIsSigningOut(true)

    const { error } = await signOut()

    if (error) {
      setIsSigningOut(false)
      toast.error(error)
    }
  }

  const shellClassName = [
    'shell',
    isNavOpen ? 'is-nav-open' : '',
    isSidebarCollapsed ? 'is-sidebar-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={shellClassName}>
      {isNavOpen && (
        <div className="shell__scrim" aria-hidden="true" onClick={() => setIsNavOpen(false)} />
      )}

      <aside className="shell__sidebar" id="app-sidebar" aria-label="Navegación principal">
        <div className="shell__sidebar-head">
          <p className="shell__brand">
            <DressIcon size={17} strokeWidth={2} className="shell__brand-icon" />
            <span className="shell__brand-text">Prismar Suite</span>
          </p>

          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm shell__collapse-btn"
            onClick={handleToggleCollapse}
            aria-label="Contraer menú lateral"
            title="Contraer menú lateral"
            aria-expanded={!isSidebarCollapsed}
            aria-controls="app-sidebar"
          >
            <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn--ghost btn--icon shell__expand-btn"
            onClick={handleToggleCollapse}
            aria-label="Expandir menú lateral"
            aria-expanded={!isSidebarCollapsed}
            aria-controls="app-sidebar"
            onMouseEnter={handleTooltipMouseEnter('Expandir menú lateral')}
            onMouseLeave={hideTooltip}
            onFocus={handleTooltipFocus('Expandir menú lateral')}
            onBlur={hideTooltip}
          >
            <span className="shell__expand-icon shell__expand-icon--brand" aria-hidden="true">
              <DressIcon size={17} strokeWidth={2} />
            </span>
            <span className="shell__expand-icon shell__expand-icon--open" aria-hidden="true">
              <PanelLeftOpen size={16} strokeWidth={1.75} />
            </span>
          </button>
        </div>

        <nav className="shell__nav" onScroll={hideTooltip}>
          {navGroups.map((group) => (
            <div className="shell__nav-group" key={group[0].group}>
              {group.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => (isActive ? 'nav-item is-active' : 'nav-item')}
                  aria-label={item.label}
                  onClick={() => {
                    setIsNavOpen(false)
                    hideTooltip()
                  }}
                  onMouseEnter={handleTooltipMouseEnter(item.label)}
                  onMouseLeave={hideTooltip}
                  onFocus={handleTooltipFocus(item.label)}
                  onBlur={hideTooltip}
                >
                  <item.icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="nav-item__label">{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="shell__user">
          {initials && (
            <span className="shell__avatar" aria-hidden="true" title={displayName || email}>
              {initials}
            </span>
          )}

          {email && (
            <span className="shell__user-info">
              <span className="shell__user-name" title={email}>
                {displayName || email}
              </span>
              {roleLabel && <span className="shell__user-role">{roleLabel}</span>}
            </span>
          )}

          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm shell__signout"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            aria-label="Cerrar sesión"
            title={isSidebarCollapsed ? undefined : 'Cerrar sesión'}
            onMouseEnter={handleTooltipMouseEnter('Cerrar sesión')}
            onMouseLeave={hideTooltip}
            onFocus={handleTooltipFocus('Cerrar sesión')}
            onBlur={hideTooltip}
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="shell__main">
        <header className="shell__topbar">
          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm shell__nav-toggle"
            onClick={() => setIsNavOpen((isOpen) => !isOpen)}
            aria-label={isNavOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={isNavOpen}
            aria-controls="app-sidebar"
          >
            {isNavOpen ? (
              <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <span className="shell__topbar-brand">
            <DressIcon size={15} strokeWidth={2} className="shell__topbar-brand-icon" />
            <span>Prismar Suite</span>
          </span>
        </header>

        <main className="shell__container">
          <Outlet />
        </main>

        <SiteFooter className="shell__footer" />
      </div>

      {tooltip &&
        createPortal(
          <div
            className="shell-tooltip"
            role="tooltip"
            style={{ top: tooltip.top, left: tooltip.left }}
          >
            {tooltip.label}
          </div>,
          document.body,
        )}
    </div>
  )
}
