import { useState } from 'react'
import { Navigate, Outlet } from 'react-router'

import { useAuth } from './auth-context'
import { BUSINESS_ROLES, type AppRole } from './roles'

/** Vista de entrada tras iniciar sesión. */
export const DEFAULT_ROUTE = '/pedidos'

/** Vista accesible para todos los roles; evita bucles de redirección. */
const FALLBACK_ROUTE = '/tallas'

function SessionLoader({ label = 'Verificando sesión…' }: { label?: string }) {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <span className="app-loading__spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

type AccessBlockedProps = {
  title: string
  message: string
  onRetry?: () => void
}

/** Pantalla de bloqueo: nunca renderiza contenido protegido sin perfil válido. */
function AccessBlocked({ title, message, onRetry }: AccessBlockedProps) {
  const { signOut } = useAuth()
  const [isSigningOut, setIsSigningOut] = useState(false)

  const handleSignOut = async () => {
    setIsSigningOut(true)

    const { error } = await signOut()

    if (error) setIsSigningOut(false)
  }

  return (
    <main className="login">
      <section className="login__card" role="alert">
        <p className="login__brand">Prismar Suite</p>
        <h1 className="login__title">{title}</h1>
        <p className="login__message">{message}</p>

        <div className="login__actions">
          {onRetry && (
            <button type="button" className="btn btn--primary" onClick={onRetry}>
              Reintentar
            </button>
          )}

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
          >
            {isSigningOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </section>
    </main>
  )
}

/**
 * Exige sesión y un perfil válido en public.users con un rol admitido.
 * Un usuario autenticado sin perfil no obtiene acceso por defecto.
 */
export function RequireAuth() {
  const { status, profileStatus, profileError, refreshProfile } = useAuth()

  if (status === 'loading') {
    return <SessionLoader />
  }

  if (status === 'anonymous') {
    return <Navigate to="/login" replace />
  }

  if (profileStatus === 'loading' || profileStatus === 'idle') {
    return <SessionLoader label="Verificando permisos…" />
  }

  if (profileStatus === 'missing') {
    return (
      <AccessBlocked
        title="Acceso no autorizado"
        message="Tu cuenta no tiene un perfil autorizado en Prismar Suite. Pide a un administrador que cree o restaure tu acceso."
      />
    )
  }

  if (profileStatus === 'invalid') {
    return (
      <AccessBlocked
        title="Rol no válido"
        message="Tu cuenta tiene un rol no reconocido. Un administrador debe corregirlo antes de continuar."
      />
    )
  }

  if (profileStatus === 'error') {
    return (
      <AccessBlocked
        title="No se pudo verificar tu acceso"
        message={profileError ?? 'No se pudo comprobar tu perfil de usuario.'}
        onRetry={() => void refreshProfile()}
      />
    )
  }

  return <Outlet />
}

/** Exige que el rol del perfil esté entre los permitidos para el módulo. */
export function RequireRole({ allow }: { allow: AppRole[] }) {
  const { role } = useAuth()

  if (!role || !allow.includes(role)) {
    // Los roles sin acceso a la vista de entrada van a una ruta abierta a todos.
    const target = role && BUSINESS_ROLES.includes(role) ? DEFAULT_ROUTE : FALLBACK_ROUTE

    return <Navigate to={target} replace />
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

