import { type ChangeEvent, type FocusEvent } from 'react'
import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import { tallaSchema, type TallaFormValues } from './talla-schema'
import type { Talla } from './tallas-api'

type TallaFormModalProps = {
  /** `null` crea una talla nueva; un registro abre el modo edición. */
  talla: Talla | null
  isSaving: boolean
  onClose: () => void
  onSave: (nombre: string) => void
}

export function TallaFormModal({ talla, isSaving, onClose, onSave }: TallaFormModalProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<TallaFormValues>({
    resolver: createZodResolver(tallaSchema),
    defaultValues: { nombre: talla?.nombre ?? '' },
  })

  const nombreError = errors.nombre?.message

  // El estado y el valor visible se normalizan mientras se escribe; no se
  // depende de `text-transform` para enviar el dato correcto.
  const handleNombreChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const normalizedValue = input.value.toUpperCase()

    if (input.value !== normalizedValue) {
      const caretPosition = input.selectionStart ?? normalizedValue.length
      input.value = normalizedValue
      input.setSelectionRange(caretPosition, caretPosition)
    }

    setValue('nombre', normalizedValue, { shouldDirty: true })
  }

  const handleNombreBlur = (event: FocusEvent<HTMLInputElement>) => {
    const input = event.target
    const trimmedValue = input.value.trim()

    if (input.value !== trimmedValue) {
      input.value = trimmedValue
      setValue('nombre', trimmedValue, { shouldDirty: true })
    }
  }

  return (
    <Modal
      title={talla ? 'Editar talla' : 'Nueva talla'}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>

          <button
            type="submit"
            form="talla-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="talla-form"
        className="form"
        onSubmit={handleSubmit((values) => onSave(values.nombre))}
        noValidate
      >
        <div className="field">
          <label className="field__label" htmlFor="talla-nombre">
            Nombre de la talla <span className="field__required">*</span>
          </label>

          <input
            id="talla-nombre"
            className="input"
            type="text"
            data-autofocus
            placeholder="Ej: S, M, L, XL"
            autoComplete="off"
            aria-required="true"
            aria-invalid={nombreError ? true : undefined}
            aria-describedby={nombreError ? 'talla-nombre-error' : undefined}
            disabled={isSaving}
            {...register('nombre', {
              onChange: handleNombreChange,
              onBlur: handleNombreBlur,
            })}
          />

          {nombreError && (
            <p className="field__error" id="talla-nombre-error">
              {nombreError}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}
