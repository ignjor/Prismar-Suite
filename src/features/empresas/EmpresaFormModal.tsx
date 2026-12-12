import { type ChangeEvent, type FocusEvent } from 'react'
import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import {
  EMPRESA_NOMBRE_MAX_LENGTH,
  empresaSchema,
  type EmpresaFormValues,
} from './empresa-schema'
import type { Empresa } from './empresas-api'

type EmpresaFormModalProps = {
  /** `null` crea una empresa; un registro abre el modo edición. */
  empresa: Empresa | null
  isSaving: boolean
  onClose: () => void
  onSave: (nombre: string) => void
}

export function EmpresaFormModal({
  empresa,
  isSaving,
  onClose,
  onSave,
}: EmpresaFormModalProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<EmpresaFormValues>({
    resolver: createZodResolver(empresaSchema),
    defaultValues: { nombre: empresa?.nombre ?? '' },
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
      title={empresa ? 'Editar empresa' : 'Nueva empresa'}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>

          <button
            type="submit"
            form="empresa-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="empresa-form"
        className="form"
        onSubmit={handleSubmit((values) => onSave(values.nombre))}
        noValidate
      >
        <div className="field">
          <label className="field__label" htmlFor="empresa-nombre">
            Nombre <span className="field__required">*</span>
          </label>

          <input
            id="empresa-nombre"
            className="input"
            type="text"
            data-autofocus
            placeholder="Ej: PRISMAR, Colegio San José"
            autoComplete="organization"
            maxLength={EMPRESA_NOMBRE_MAX_LENGTH}
            aria-required="true"
            aria-invalid={nombreError ? true : undefined}
            aria-describedby={nombreError ? 'empresa-nombre-error' : undefined}
            disabled={isSaving}
            {...register('nombre', {
              onChange: handleNombreChange,
              onBlur: handleNombreBlur,
            })}
          />

          {nombreError && (
            <p className="field__error" id="empresa-nombre-error">
              {nombreError}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}
