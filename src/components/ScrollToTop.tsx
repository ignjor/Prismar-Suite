import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router'

/**
 * Restablece el scroll al inicio en cada cambio de ruta.
 *
 * El documento es el único contenedor de scroll de la aplicación: `.shell`
 * crece con el contenido y la barra lateral es `sticky`, así que no existe un
 * contenedor interno que desplazar. Los scrolls propios de modales y selectores
 * no se ven afectados porque viven en sus propios elementos con `overflow`.
 *
 * Se usa `useLayoutEffect` para restablecerlo antes del pintado y evitar que la
 * página nueva aparezca durante un instante en la posición anterior.
 */
export function ScrollToTop() {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    // Evita que el navegador restaure la posición anterior al usar atrás/adelante
    // y que compita con el reinicio de la ruta actual.
    window.history.scrollRestoration = 'manual'
  }, [])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}
