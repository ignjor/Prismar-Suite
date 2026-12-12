import { Navigate, Outlet } from 'react-router'

import { useAuth } from './auth-context'

export const DEFAULT_ROUTE = '/tallas'

function SessionLoader() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <span className="app-loading__spinner" aria-hidden="true" />
      <span>Verificando sesión…</span>
    </div>
  )
}

/** Bloquea el contenido interno mientras no exista una sesión válida. */
export function RequireAuth() {
  const { status } = useAuth()

  if (status === 'loading') {
    return <SessionLoader />
  }

  if (status === 'anonymous') {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

/** Evita que un usuario autenticado vuelva al formulario de acceso. */
export function RedirectIfAuthenticated() {
  const { status } = useAuth()

  if (status === 'loading') {
    return <SessionLoader />
  }

  if (status === 'authenticated') {
    return <Navigate to={DEFAULT_ROUTE} replace />
  }

  return <Outlet />
}
