const CONTACT_EMAIL = 'ignaciojorqueradiaz.ij@gmail.com'

type SiteFooterProps = {
  className?: string
}

/**
 * Pie institucional compartido por el App Shell y el login. Vive en el flujo
 * normal del documento: el layout lo empuja al final sin posicionamiento fijo.
 */
export function SiteFooter({ className }: SiteFooterProps) {
  return (
    <footer className={className ? `site-footer ${className}` : 'site-footer'}>
      <p className="site-footer__line site-footer__line--strong">
        © 2026 Prismar Confecciones. Todos los derechos reservados.
      </p>
      <p className="site-footer__line">Herramienta de uso interno exclusivo.</p>
      <p className="site-footer__line site-footer__line--credit">
        Desarrollado por Ignacio Jorquera | {' '}
        <a className="site-footer__email" href={`mailto:${CONTACT_EMAIL}`}>
          Correo de contacto
        </a>
      </p>
    </footer>
  )
}
