import { type ChangeEvent, type FocusEvent } from 'react'
import { useFieldArray, useForm, useWatch, type FieldError } from 'react-hook-form'
import { Plus, X } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import {
  MEDIDA_NOMBRE_MAX_LENGTH,
  TIPO_PRENDA_MEDIDAS_MAX,
  TIPO_PRENDA_NOMBRE_MAX_LENGTH,
  findMedidaErrorIndexes,
  tipoPrendaSchema,
  type TipoPrendaFormValues,
} from './tipo-prenda-schema'
import type { TipoPrenda, TipoPrendaInput } from './tipos-prenda-api'

type TipoPrendaFormModalProps = {
  /** `null` crea un tipo de prenda; un registro abre el modo edición. */
  tipoPrenda: TipoPrenda | null
  isSaving: boolean
  onClose: () => void
  onSave: (input: TipoPrendaInput) => void
}

export function TipoPrendaFormModal({
  tipoPrenda,
  isSaving,
  onClose,
  onSave,
}: TipoPrendaFormModalProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<TipoPrendaFormValues>({
    resolver: createZodResolver(tipoPrendaSchema),
    defaultValues: {
      nombre: tipoPrenda?.nombre ?? '',
      medidas: (tipoPrenda?.medidas ?? []).map((medida) => ({ nombre: medida })),
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'medidas',
  })

  const medidasValues = useWatch({ control, name: 'medidas' }) ?? []
  const nombreError = errors.nombre?.message
  const medidasError = (errors.medidas as FieldError | undefined)?.message

  // El límite se comunica en la interfaz; nunca se recorta el array: si se
  // alcanza el máximo solo se impide agregar una medida más.
  const alcanzoMaximoMedidas = fields.length >= TIPO_PRENDA_MEDIDAS_MAX
  const medidasHint = alcanzoMaximoMedidas
    ? `Alcanzaste el máximo de ${TIPO_PRENDA_MEDIDAS_MAX} medidas. Quita una para agregar otra.`
    : `Define los nombres de las medidas personalizadas que se pedirán al registrar un pedido. Máximo ${TIPO_PRENDA_MEDIDAS_MAX} medidas.`

  // Solo se resaltan las filas cuando la validación falla: vacías o repetidas.
  const invalidMedidaIndexes = medidasError
    ? findMedidaErrorIndexes(medidasValues.map((medida) => medida?.nombre ?? ''))
    : new Set<number>()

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

  // Cada medida se normaliza en el propio campo (`setValueAs`) y en el valor
  // visible. Nunca se reemplaza el array completo: eso regeneraría los
  // identificadores de `useFieldArray` y remontaría la fila en cada pulsación.
  const handleMedidaChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const normalizedValue = input.value.toUpperCase()

    if (input.value === normalizedValue) return

    const caretPosition = input.selectionStart ?? normalizedValue.length
    input.value = normalizedValue
    input.setSelectionRange(caretPosition, caretPosition)
  }

  const handleMedidaBlur = (index: number, event: FocusEvent<HTMLInputElement>) => {
    const input = event.target
    const trimmedValue = input.value.trim()

    if (input.value !== trimmedValue) {
      input.value = trimmedValue
      setValue(`medidas.${index}.nombre`, trimmedValue, { shouldDirty: true })
    }
  }

  return (
    <Modal
      title={tipoPrenda ? 'Editar tipo de prenda' : 'Nuevo tipo de prenda'}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>

          <button
            type="submit"
            form="tipo-prenda-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="tipo-prenda-form"
        className="form"
        onSubmit={handleSubmit((values) =>
          onSave({
            nombre: values.nombre,
            medidas: values.medidas.map((medida) => medida.nombre),
          }),
        )}
        noValidate
      >
        <div className="field">
          <label className="field__label" htmlFor="tipo-prenda-nombre">
            Nombre del tipo de prenda <span className="field__required">*</span>
          </label>

          <input
            id="tipo-prenda-nombre"
            className="input"
            type="text"
            data-autofocus
            placeholder="Ej: FALDA"
            autoComplete="off"
            maxLength={TIPO_PRENDA_NOMBRE_MAX_LENGTH}
            aria-required="true"
            aria-invalid={nombreError ? true : undefined}
            aria-describedby={nombreError ? 'tipo-prenda-nombre-error' : undefined}
            disabled={isSaving}
            {...register('nombre', {
              onChange: handleNombreChange,
              onBlur: handleNombreBlur,
            })}
          />

          {nombreError && (
            <p className="field__error" id="tipo-prenda-nombre-error">
              {nombreError}
            </p>
          )}
        </div>

        <section className="medidas-section" aria-labelledby="tipo-prenda-medidas-title">
          <div className="medidas-section__head">
            <h3 className="field__label" id="tipo-prenda-medidas-title">
              Medidas Asignadas
            </h3>
            <p className="field__hint" aria-live="polite">
              {medidasHint}
            </p>
          </div>

          {fields.length > 0 ? (
            <div className="medidas-list">
              {fields.map((field, index) => {
                const hasError = invalidMedidaIndexes.has(index)

                return (
                  <div className="medida-row" key={field.id}>
                    <input
                      id={`tipo-prenda-medida-${index}`}
                      className="input"
                      type="text"
                      autoComplete="off"
                      placeholder="Ej: LARGO"
                      maxLength={MEDIDA_NOMBRE_MAX_LENGTH}
                      aria-label={`Medida ${index + 1}`}
                      aria-invalid={hasError ? true : undefined}
                      aria-describedby={medidasError ? 'tipo-prenda-medidas-error' : undefined}
                      disabled={isSaving}
                      {...register(`medidas.${index}.nombre`, {
                        // Normaliza el estado del formulario en el propio campo.
                        setValueAs: (value: string) => value.toUpperCase(),
                        onChange: handleMedidaChange,
                        onBlur: (event) => handleMedidaBlur(index, event),
                      })}
                    />

                    <button
                      type="button"
                      className="btn btn--ghost btn--icon btn--sm medida-row__remove"
                      onClick={() => remove(index)}
                      disabled={isSaving}
                      aria-label={`Eliminar la medida ${index + 1}`}
                      title="Eliminar medida"
                    >
                      <X size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="medidas-empty">
              Este tipo de prenda no tiene medidas configuradas. Puedes guardar así o agregar una.
            </p>
          )}

          {medidasError && (
            <p className="field__error" id="tipo-prenda-medidas-error">
              {medidasError}
            </p>
          )}

          <div className="medidas-section__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                if (alcanzoMaximoMedidas) return

                append({ nombre: '' })
              }}
              disabled={isSaving || alcanzoMaximoMedidas}
              title={
                alcanzoMaximoMedidas
                  ? `Máximo ${TIPO_PRENDA_MEDIDAS_MAX} medidas por tipo de prenda`
                  : undefined
              }
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              Agregar medida
            </button>

            <span className="medidas-section__count" aria-hidden="true">
              {fields.length}/{TIPO_PRENDA_MEDIDAS_MAX}
            </span>
          </div>
        </section>
      </form>
    </Modal>
  )
}
