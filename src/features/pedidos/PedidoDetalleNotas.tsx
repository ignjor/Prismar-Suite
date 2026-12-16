import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Pencil, Trash2 } from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import { NOTAS_POR_PEDIDO_MAX } from './nota-schema'
import type { NotaPedido } from './notas-api'

type PedidoDetalleNotasProps = {
  notas: NotaPedido[]
  isLoading: boolean
  error: string | null
  isBusy: boolean
  onRetry: () => void
  onCreate: () => void
  onEdit: (nota: NotaPedido) => void
  onDelete: (nota: NotaPedido) => void
}

type NotaTarjetaProps = {
  nota: NotaPedido
  isBusy: boolean
  onEdit: (nota: NotaPedido) => void
  onDelete: (nota: NotaPedido) => void
}

/** Nota individual con menú, contenido plegable a 3 líneas y estado propio. */
function NotaTarjeta({ nota, isBusy, onEdit, onDelete }: NotaTarjetaProps) {
  const [expandida, setExpandida] = useState(false)
  const [desborda, setDesborda] = useState(false)
  const textoRef = useRef<HTMLParagraphElement>(null)
  const textoId = useId()

  const medirDesborde = useCallback(() => {
    const elemento = textoRef.current
    if (!elemento) return

    const estilo = window.getComputedStyle(elemento)
    const lineHeight = Number.parseFloat(estilo.lineHeight)
    const alturaTresLineas =
      Number.isFinite(lineHeight) && lineHeight > 0 ? Math.ceil(lineHeight * 3) + 1 : 0

    if (!alturaTresLineas) return

    const siguiente = elemento.scrollHeight > alturaTresLineas
    setDesborda((anterior) => (anterior === siguiente ? anterior : siguiente))
  }, [])

  useLayoutEffect(() => {
    medirDesborde()
  }, [medirDesborde, nota.texto])

  useEffect(() => {
    const elemento = textoRef.current
    if (!elemento || typeof ResizeObserver === 'undefined') return

    const observador = new ResizeObserver(() => medirDesborde())
    observador.observe(elemento)

    return () => observador.disconnect()
  }, [medirDesborde, nota.texto])

  const contraida = desborda && !expandida
  const acciones: RowMenuItem[] = [
    {
      label: 'Editar nota',
      icon: Pencil,
      disabled: isBusy,
      onSelect: () => onEdit(nota),
    },
    {
      label: 'Eliminar nota',
      icon: Trash2,
      tone: 'danger',
      disabled: isBusy,
      onSelect: () => onDelete(nota),
    },
  ]

  return (
    <li className="pedido-detalle__nota-item">
      <div className="pedido-detalle__nota-head">
        <h3 className="pedido-detalle__nota-titulo">{nota.titulo}</h3>

        <RowActionsMenu
          label={`Acciones para la nota ${nota.titulo}`}
          items={acciones}
          disabled={isBusy}
        />
      </div>

      <p
        ref={textoRef}
        id={textoId}
        className={
          contraida
            ? 'pedido-detalle__nota pedido-detalle__nota--contraida'
            : 'pedido-detalle__nota'
        }
      >
        {nota.texto}
      </p>

      {desborda && (
        <button
          type="button"
          className="pedido-detalle__nota-toggle"
          onClick={() => setExpandida((actual) => !actual)}
          aria-expanded={expandida}
          aria-controls={textoId}
          aria-label={expandida ? 'Contraer nota' : 'Ver nota completa'}
          title={expandida ? 'Contraer nota' : 'Ver nota completa'}
        >
          <ChevronDown
            size={15}
            strokeWidth={1.75}
            className={
              expandida
                ? 'pedido-detalle__nota-chevron is-open'
                : 'pedido-detalle__nota-chevron'
            }
            aria-hidden="true"
          />
        </button>
      )}
    </li>
  )
}

/**
 * Tarjeta «Notas del taller». Las notas se cargan desde Supabase por pedido;
 * la tarjeta solo presenta datos y delega las acciones a la vista.
 */
export function PedidoDetalleNotas({
  notas,
  isLoading,
  error,
  isBusy,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: PedidoDetalleNotasProps) {
  const limiteAlcanzado = notas.length >= NOTAS_POR_PEDIDO_MAX
  const crearDeshabilitado = isLoading || Boolean(error) || isBusy || limiteAlcanzado

  const motivoCrear = limiteAlcanzado
    ? `Alcanzaste el máximo de ${NOTAS_POR_PEDIDO_MAX} notas por pedido.`
    : error
      ? 'No se pudieron cargar las notas del pedido.'
      : undefined

  const contador =
    isLoading || error
      ? `0 notas`
      : `${notas.length} notas`

  return (
    <section
      className="card pedido-detalle__side-card pedido-detalle__notas"
      aria-labelledby="pedido-notas-title"
    >
      <div className="pedido-detalle__card-head pedido-detalle__notas-head">
        <div className="pedido-detalle__notas-titulo">
          <h2 className="pedido-detalle__card-title" id="pedido-notas-title">
            Notas del pedido
          </h2>

          <span className="pedido-detalle__notas-contador">{contador}</span>
        </div>

        <button
          type="button"
          className="btn btn--ghost btn--icon btn--sm"
          onClick={onCreate}
          disabled={crearDeshabilitado}
          aria-label="Crear nota"
          aria-describedby={
            limiteAlcanzado && !isLoading && !error ? 'pedido-notas-limite' : undefined
          }
          title={motivoCrear ?? 'Crear nota'}
        >
          <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <div className="pedido-detalle__feedback">
          <div className="banner banner--error" role="alert">
            <span>{error}</span>

            <button type="button" className="btn btn--sm btn--secondary" onClick={onRetry}>
              Reintentar
            </button>
          </div>
        </div>
      ) : (
        <div className="pedido-detalle__card-body">
          {isLoading ? (
            <div
              className="pedido-detalle__notas-cargando"
              role="status"
              aria-live="polite"
            >
              <span className="visually-hidden">Cargando notas…</span>
              <span
                className="skeleton pedido-detalle__nota-skeleton"
                aria-hidden="true"
              />
              <span
                className="skeleton pedido-detalle__nota-skeleton pedido-detalle__nota-skeleton--short"
                aria-hidden="true"
              />
            </div>
          ) : notas.length === 0 ? (
            <p className="pedido-detalle__vacio">Este pedido no tiene notas. Puedes agregar notas seleccionando el ícono del lápiz en la esquina superior derecha.</p>
          ) : (
            <ul className="pedido-detalle__notas-lista">
              {notas.map((nota) => (
                <NotaTarjeta
                  key={nota.id}
                  nota={nota}
                  isBusy={isBusy}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          )}

          {!isLoading && !error && limiteAlcanzado && (
            <p
              className="field__hint pedido-detalle__notas-limite"
              id="pedido-notas-limite"
              role="status"
            >
              Alcanzaste el máximo de {NOTAS_POR_PEDIDO_MAX} notas por pedido. Elimina una nota
              para crear otra.
            </p>
          )}
        </div>
      )}
    </section>
  )
}


