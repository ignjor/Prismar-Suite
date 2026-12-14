import { useState } from 'react'
import type { FieldArrayWithId, UseFormRegister } from 'react-hook-form'
import { ChevronDown, Plus, X } from 'lucide-react'

import { formatCLP } from '../../lib/currency'
import type { MedidaFormValue, PedidoFormValues } from './pedido-schema'

type PedidoItemsEditorProps = {
  register: UseFormRegister<PedidoFormValues>
  fields: FieldArrayWithId<PedidoFormValues, 'items', 'id'>[]
  invalidIndexes: Set<number>
  errorMessage?: string
  hasRepeatedProducts: boolean
  disabled: boolean
  onAdd: () => void
  onRemove: (index: number) => void
}

type PedidoItemMedidasProps = {
  panelId: string
  medidas: MedidaFormValue[]
  index: number
  register: UseFormRegister<PedidoFormValues>
  disabled: boolean
}

/**
 * Sección plegable de medidas por línea. Empieza contraída y conserva los
 * valores ingresados porque los inputs permanecen montados aunque esté cerrada.
 * El encabezado es un botón real con `type="button"` para no enviar el formulario.
 */
function PedidoItemMedidas({
  panelId,
  medidas,
  index,
  register,
  disabled,
}: PedidoItemMedidasProps) {
  const [abierta, setAbierta] = useState(false)

  return (
    <div className="pedido-item__medidas">
      <button
        type="button"
        className="pedido-item__medidas-toggle"
        aria-expanded={abierta}
        aria-controls={panelId}
        onClick={() => setAbierta((actual) => !actual)}
      >
        <ChevronDown
          size={13}
          strokeWidth={2}
          className={
            abierta
              ? 'pedido-item__medidas-chevron is-open'
              : 'pedido-item__medidas-chevron'
          }
          aria-hidden="true"
        />

        <span className="pedido-item__label">Medidas personalizadas</span>
      </button>

      <div className="pedido-medidas" id={panelId} hidden={!abierta}>
        {medidas.map((medida, medidaIndex) => (
          <label className="pedido-medida" key={`${panelId}-${medida.nombre}`}>
            <span className="pedido-medida__name">{medida.nombre}</span>

            <input
              className="input"
              type="text"
              maxLength={60}
              placeholder="Ej: 40CM"
              aria-label={`Valor de ${medida.nombre}`}
              disabled={disabled}
              {...register(`items.${index}.medidas.${medidaIndex}.valor`)}
            />
          </label>
        ))}
      </div>
    </div>
  )
}

/**
 * Editor de líneas del pedido. Las líneas existentes conservan sus textos
 * históricos; solo se pueden editar medidas, precio y cantidad. Las nuevas
 * muestran la información del catálogo seleccionada al agregarlas.
 */
export function PedidoItemsEditor({
  register,
  fields,
  invalidIndexes,
  errorMessage,
  hasRepeatedProducts,
  disabled,
  onAdd,
  onRemove,
}: PedidoItemsEditorProps) {
  return (
    <section className="pedido-items" aria-labelledby="pedido-items-title">
      <div className="pedido-items__head">
        <div>
          <h3 className="field__label" id="pedido-items-title">
            Productos del pedido
          </h3>
          <p className="field__hint">
            Elige productos activos del catálogo. Cada línea conserva una copia del nombre,
            empresa y talla aunque el producto cambie después.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={onAdd}
          disabled={disabled}
        >
          <Plus size={14} strokeWidth={2} aria-hidden="true" />
          Agregar producto
        </button>
      </div>

      {hasRepeatedProducts && (
        <p className="pedido-items__aviso" role="status">
          Este producto ya está agregado a este pedido. Si no es intencional, elimina una de
          las líneas.
        </p>
      )}

      {fields.length === 0 ? (
        <p className="pedido-items__empty">
          Agrega al menos un producto para guardar el pedido.
        </p>
      ) : (
        <div className="pedido-items__list">
          {fields.map((field, index) => {
            const medidas = field.medidas ?? []
            const hasError = invalidIndexes.has(index)
            const lineId = `pedido-item-${field.id}`

            return (
              <article
                className={hasError ? 'pedido-item has-error' : 'pedido-item'}
                key={field.id}
                aria-labelledby={lineId}
              >
                <header className="pedido-item__head">
                  <div className="pedido-item__identity">
                    <h4 className="pedido-item__name" id={lineId}>
                      {field.nombre || 'Producto sin nombre'}
                    </h4>

                    <p className="pedido-item__meta">
                      {[field.empresa, field.tipoPrenda, `Talla ${field.talla}`]
                        .filter(Boolean)
                        .join(' · ') || 'Sin empresa ni tipo de prenda'}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm pedido-item__remove"
                    onClick={() => onRemove(index)}
                    disabled={disabled}
                    aria-label={`Quitar ${field.nombre || 'el producto'} del pedido`}
                    title="Quitar producto"
                  >
                    <X size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </header>

                <div className="pedido-item__fields">
                  <label className="pedido-item__field">
                    <span className="pedido-item__label">Precio de la línea</span>

                    <input
                      className="input"
                      type="text"
                      inputMode="numeric"
                      placeholder="Ej: 10000"
                      aria-label={`Precio de ${field.nombre || 'la línea'}`}
                      aria-invalid={hasError ? true : undefined}
                      disabled={disabled}
                      {...register(`items.${index}.precio`, {
                        onChange: (event) => {
                          const input = event.target as HTMLInputElement
                          const digits = input.value.replace(/\D+/g, '')

                          if (input.value === digits) return

                          const caret = Math.min(
                            input.selectionStart ?? digits.length,
                            digits.length,
                          )
                          input.value = digits
                          input.setSelectionRange(caret, caret)
                        },
                        setValueAs: (value: string) => value.replace(/\D+/g, ''),
                      })}
                    />

                    <span className="pedido-item__hint">
                      Original: {formatCLP(field.precio ? Number(field.precio) : 0)}
                    </span>
                  </label>

                  <label className="pedido-item__field">
                    <span className="pedido-item__label">Cantidad</span>

                    <input
                      className="input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      placeholder="1"
                      aria-label={`Cantidad de ${field.nombre || 'la línea'}`}
                      aria-invalid={hasError ? true : undefined}
                      disabled={disabled}
                      {...register(`items.${index}.cantidad`)}
                    />
                  </label>
                </div>

                {medidas.length > 0 && (
                  <PedidoItemMedidas
                    panelId={`pedido-medidas-${field.id}`}
                    medidas={medidas}
                    index={index}
                    register={register}
                    disabled={disabled}
                  />
                )}

                {medidas.length === 0 && (
                  <p className="pedido-item__sin-medidas">Sin medidas para este tipo de prenda.</p>
                )}
              </article>
            )
          })}
        </div>
      )}

      {errorMessage && <p className="field__error">{errorMessage}</p>}
    </section>
  )
}
