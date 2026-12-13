import type { FieldArrayWithId, UseFormRegister } from 'react-hook-form'
import { Plus, X } from 'lucide-react'

import { formatCLP } from '../../lib/currency'
import type { PedidoFormValues } from './pedido-schema'

type PedidoItemsEditorProps = {
  register: UseFormRegister<PedidoFormValues>
  fields: FieldArrayWithId<PedidoFormValues, 'items', 'id'>[]
  invalidIndexes: Set<number>
  errorMessage?: string
  disabled: boolean
  onAdd: () => void
  onRemove: (index: number) => void
}

/**
 * Editor de líneas del pedido. Las líneas existentes conservan sus textos
 * históricos; solo se pueden editar medidas, precio y estado completo. Las
 * nuevas muestran la información del catálogo seleccionada al agregarlas.
 */
export function PedidoItemsEditor({
  register,
  fields,
  invalidIndexes,
  errorMessage,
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
                    disabled={disabled || fields.length === 1}
                    aria-label={`Quitar ${field.nombre || 'el producto'} del pedido`}
                    title={
                      fields.length === 1
                        ? 'El pedido debe conservar al menos un producto'
                        : 'Quitar producto'
                    }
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

                  <label className="pedido-item__check">
                    <input type="checkbox" disabled={disabled} {...register(`items.${index}.completo`)} />
                    <span>Prenda completa</span>
                  </label>
                </div>

                {medidas.length > 0 && (
                  <div className="pedido-item__medidas">
                    <span className="pedido-item__label">Medidas personalizadas</span>

                    <div className="pedido-medidas">
                      {medidas.map((medida, medidaIndex) => (
                        <label className="pedido-medida" key={`${field.id}-${medida.nombre}`}>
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
