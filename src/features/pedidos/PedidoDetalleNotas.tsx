import { useId, useState } from 'react'
import { Pencil } from 'lucide-react'

import { Modal } from '../../components/Modal'

type PedidoNotasModalProps = {
  nota: string
  onClose: () => void
  onGuardar: (nota: string) => void
}

function PedidoNotasModal({ nota, onClose, onGuardar }: PedidoNotasModalProps) {
  const [texto, setTexto] = useState(nota)
  const inputId = useId()
  const hintId = useId()

  return (
    <Modal
      title="Notas del taller"
      description="Observaciones internas de confección del pedido."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancelar
          </button>

          <button type="submit" form="pedido-nota-form" className="btn btn--primary">
            Guardar nota
          </button>
        </>
      }
    >
      <form
        id="pedido-nota-form"
        className="form"
        onSubmit={(event) => {
          event.preventDefault()
          onGuardar(texto.trim())
        }}
        noValidate
      >
        <div className="field">
          <label className="field__label" htmlFor={inputId}>
            Observaciones
          </label>

          <textarea
            id={inputId}
            className="input pedido-detalle__textarea"
            rows={5}
            maxLength={500}
            placeholder="Ej.: entregar antes del acto cívico; bordado en delantal…"
            aria-describedby={hintId}
            data-autofocus
            value={texto}
            onChange={(event) => setTexto(event.target.value)}
          />

          <p className="field__hint" id={hintId}>
            Por ahora las notas son solo visuales: no se guardan en la base de datos y se pierden
            al recargar la página.
          </p>
        </div>
      </form>
    </Modal>
  )
}

type PedidoDetalleNotasProps = {
  nota: string
  onGuardar: (nota: string) => void
}

/**
 * Tarjeta «Notas del taller». El texto vive únicamente en el estado local de
 * la vista: no existe columna ni persistencia en la base de datos.
 */
export function PedidoDetalleNotas({ nota, onGuardar }: PedidoDetalleNotasProps) {
  const [edicionAbierta, setEdicionAbierta] = useState(false)

  return (
    <section
      className="card pedido-detalle__side-card pedido-detalle__notas"
      aria-labelledby="pedido-notas-title"
    >
      <div className="pedido-detalle__card-head">
        <h2 className="pedido-detalle__card-title" id="pedido-notas-title">
          Notas del taller
        </h2>

        <button
          type="button"
          className="btn btn--ghost btn--icon btn--sm"
          onClick={() => setEdicionAbierta(true)}
          aria-label="Editar notas del taller"
          title="Editar notas del taller"
        >
          <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="pedido-detalle__card-body">
        {nota ? (
          <p className="pedido-detalle__nota">{nota}</p>
        ) : (
          <p className="pedido-detalle__vacio">Sin notas del taller.</p>
        )}

        <p className="field__hint">
          Las notas son solo visuales por ahora: no se guardan en la base de datos y se pierden al
          recargar.
        </p>
      </div>

      {edicionAbierta && (
        <PedidoNotasModal
          nota={nota}
          onClose={() => setEdicionAbierta(false)}
          onGuardar={(siguiente) => {
            onGuardar(siguiente)
            setEdicionAbierta(false)
          }}
        />
      )}
    </section>
  )
}
