import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { supabase } from './lib/supabase'
import type { Database } from './types/database'

type Empresa = Database['public']['Tables']['empresas']['Row']

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [loadingEmpresas, setLoadingEmpresas] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [error, setError] = useState<string | null>(null)

  // 1. Recuperar la sesión y escuchar cambios de autenticación.
  useEffect(() => {
    let active = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return

      setSession(nextSession)
      setAuthReady(true)
    })

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return

      if (error) {
        setError('No se pudo recuperar la sesión.')
      }

      setSession(data.session)
      setAuthReady(true)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  // 2. Consultar empresas solamente con una sesión activa.
  useEffect(() => {
    if (!authReady || !session) {
      setEmpresas([])
      setLoadingEmpresas(false)
      return
    }

    let active = true

    const loadEmpresas = async () => {
      setLoadingEmpresas(true)
      setError(null)

      const { data, error } = await supabase
        .from('empresas')
        .select('id, nombre, created_at')
        .order('nombre', { ascending: true })

      if (!active) return

      if (error) {
        setEmpresas([])
        setError('No se pudieron cargar las empresas.')
      } else {
        setEmpresas(data ?? [])
      }

      setLoadingEmpresas(false)
    }

    void loadEmpresas()

    return () => {
      active = false
    }
  }, [authReady, session])

  // 3. Iniciar sesión.
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setError(null)
    setIsSubmitting(true)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setError('No se pudo iniciar sesión. Verifica tus credenciales.')
      } else {
        setPassword('')
      }
    } catch {
      setError('No se pudo conectar con el servicio de autenticación.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // 4. Cerrar sesión.
  const handleLogout = async () => {
    setError(null)

    const { error } = await supabase.auth.signOut()

    if (error) {
      setError('No se pudo cerrar la sesión.')
    }
  }

  // 5. Esperar a comprobar la sesión inicial.
  if (!authReady) {
    return <main>Cargando sesión...</main>
  }

  // 6. Si no existe sesión, mostrar el formulario.
  if (!session) {
    return (
      <main>
        <h1>Acceso a empresas</h1>

        <p>Inicia sesión para consultar los registros.</p>

        <form onSubmit={handleLogin}>
          <div>
            <label htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>

        {error && <p role="alert">{error}</p>}
      </main>
    )
  }

  // 7. Usuario autenticado: mostrar empresas.
  return (
    <main>
      <header>
        <h1>Empresas</h1>

        <p>Sesión: {session.user.email}</p>

        <button type="button" onClick={() => void handleLogout()}>
          Cerrar sesión
        </button>
      </header>

      <section>
        <h2>Listado de empresas</h2>

        {loadingEmpresas ? (
          <p>Cargando empresas...</p>
        ) : (
          <>
            {empresas.length === 0 ? (
              <p>No hay empresas registradas.</p>
            ) : (
              <ul>
                {empresas.map((empresa) => (
                  <li key={empresa.id}>
                    {empresa.nombre}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  )
}

export default App