import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { LogOut, Menu, X } from 'lucide-react'
import { toast } from 'sonner'

import { NAV_ITEMS } from './navigation'
import { useAuth } from '../features/auth/auth-context'

function getUserInitials(email: string): string {
  const [localPart = ''] = email.split('@')
  const words = localPart.split(/[._-]+/).filter(Boolean)

  if (words.length > 1) {
    return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase()
  }

  return localPart.slice(0, 2).toUpperCase()
}

export function AppShell() {
  const { session, signOut } = useAuth()
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const email = session?.user.email ?? ''
  const initials = email ? getUserInitials(email) : ''

  useEffect(() => {
    if (!isNavOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsNavOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isNavOpen])

  const handleSignOut = async () => {
    setIsSigningOut(true)

    const { error } = await signOut()

    if (error) {
      setIsSigningOut(false)
      toast.error(error)
    }
  }

  return (
    <div className={isNavOpen ? 'shell is-nav-open' : 'shell'}>
      {isNavOpen && (
        <div className="shell__scrim" aria-hidden="true" onClick={() => setIsNavOpen(false)} />
      )}

      <aside className="shell__sidebar" id="app-sidebar" aria-label="Navegación principal">
        <p className="shell__brand">Prismar Suite</p>

        <nav className="shell__nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => (isActive ? 'nav-item is-active' : 'nav-item')}
              onClick={() => setIsNavOpen(false)}
            >
              <item.icon size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="shell__user">
          {initials && (
            <span className="shell__avatar" aria-hidden="true">
              {initials}
            </span>
          )}

          {email && (
            <span className="shell__user-email" title={email}>
              {email}
            </span>
          )}

          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm shell__signout"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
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
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <span className="shell__topbar-brand">Prismar Suite</span>
        </header>

        <main className="shell__container">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
