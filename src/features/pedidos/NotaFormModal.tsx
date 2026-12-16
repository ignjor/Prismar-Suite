import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import {
  NOTA_TEXTO_MAX_LENGTH,
  NOTA_TITULO_MAX_LENGTH,
  notaSchema,
  type NotaFormValues,
} from './nota-schema'
import type { NotaPedido } from './notas-api'

type NotaFormModalProps = {
  /** `null` crea una nota nueva; un registro abre la edición. */
  nota: Pick<NotaPedido, 'id' | 'titulo' | 'texto'> | null
  isSaving: boolean
  onClose: () => void
  onSave: (values: NotaFormValues) => void
}

/** Modal reutilizable para crear y editar notas del taller. */
export function NotaFormModal({ nota, isSaving, onClose, onSave }: NotaFormModalProps) {
  const isEditing = nota !== null
  const tituloId = useId()
  const textoId = useId()
  const tituloAyudaId = useId()
  const textoAyudaId = useId()

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<NotaFormValues>({
    resolver: createZodResolver(notaSchema),
    defaultValues: {
      titulo: nota?.titulo ?? '',
      texto: nota?.texto ?? '',
    },
  })

  const tituloValue = useWatch({ control, name: 'titulo' }) ?? ''
  const textoValue = useWatch({ control, name: 'texto' }) ?? ''

  const submitForm = (values: NotaFormValues) => {
    if (isSaving) return

    onSave(values)
  }

  const tituloError = errors.titulo?.message
  const textoError = errors.texto?.message

  return (
    <Modal
      title={isEditing ? 'Editar nota' : 'Nueva nota'}
      description="Observaciones internas de confección del pedido."
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </button>

          <button
            type="submit"
            form="nota-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving
              ? 'Guardando…'
              : isEditing
                ? 'Guardar cambios'
                : 'Guardar nota'}
          </button>
        </>
      }
    >
      <form
        id="nota-form"
        className="form"
        onSubmit={handleSubmit(submitForm)}
        noValidate
      >
        <div className="field">
          <div className="pedido-nota-form__label-row">
            <label className="field__label" htmlFor={tituloId}>
              Título <span className="field__required">*</span>
            </label>

            <span className="pedido-nota-form__contador" aria-hidden="true">
              {tituloValue.length}/{NOTA_TITULO_MAX_LENGTH}
            </span>
          </div>

          <input
            id={tituloId}
            className="input"
            type="text"
            maxLength={NOTA_TITULO_MAX_LENGTH}
            autoComplete="off"
            placeholder="Ej.: Bordado en delantal"
            disabled={isSaving}
            aria-required="true"
            aria-invalid={tituloError ? true : undefined}
            aria-describedby={tituloError ? `${tituloId}-error` : tituloAyudaId}
            data-autofocus
            {...register('titulo')}
          />

          {tituloError ? (
            <p className="field__error" id={`${tituloId}-error`}>
              {tituloError}
            </p>
          ) : (
            <p className="field__hint" id={tituloAyudaId}>
              Máximo {NOTA_TITULO_MAX_LENGTH} caracteres.
            </p>
          )}
        </div>

        <div className="field">
          <div className="pedido-nota-form__label-row">
            <label className="field__label" htmlFor={textoId}>
              Contenido <span className="field__required">*</span>
            </label>

            <span className="pedido-nota-form__contador" aria-hidden="true">
              {textoValue.length}/{NOTA_TEXTO_MAX_LENGTH}
            </span>
          </div>

          <textarea
            id={textoId}
            className="input pedido-detalle__textarea pedido-nota-form__textarea"
            rows={7}
            maxLength={NOTA_TEXTO_MAX_LENGTH}
            placeholder="Ej.: entregar antes del acto cívico; bordado en delantal…"
            disabled={isSaving}
            aria-required="true"
            aria-invalid={textoError ? true : undefined}
            aria-describedby={textoError ? `${textoId}-error` : textoAyudaId}
            {...register('texto')}
          />

          {textoError ? (
            <p className="field__error" id={`${textoId}-error`}>
              {textoError}
            </p>
          ) : (
            <p className="field__hint" id={textoAyudaId}>
              Máximo 1.000 caracteres. Se conservan los saltos de línea.
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}
