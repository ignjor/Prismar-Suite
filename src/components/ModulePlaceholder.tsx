type ModulePlaceholderProps = {
  title: string
  description: string
}

export function ModulePlaceholder({ title, description }: ModulePlaceholderProps) {
  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">{title}</h1>
          <p className="page-head__text">{description}</p>
        </div>
      </header>

      <section className="card" aria-label={`${title} en preparación`}>
        <div className="empty-state">
          <p className="empty-state__title">Módulo en preparación</p>
          <p className="empty-state__text">
            Estamos construyendo la gestión de {title.toLowerCase()} de Prismar Suite. Esta sección
            estará disponible en una próxima entrega.
          </p>
        </div>
      </section>
    </>
  )
}
