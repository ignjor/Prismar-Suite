import type { FieldArrayWithId, UseFormRegister } from 'react-hook-form'
import { Plus, X } from 'lucide-react'

import { formatCLP } from '../../lib/currency'
import type { CotizacionFormValues, CotizacionItemFormValue } from './cotizacion-schema'
import { toSubtotalLinea } from './pedido-schema'

type PedidoCotizacionItemsProps = {
  register: UseFormRegister<CotizacionFormValues>
  fields: FieldArrayWithId<CotizacionFormValues, 'items', 'id'>[]
  /** Valores actuales de las líneas para calcular el subtotal en vivo. */
  items: CotizacionItemFormValue[]
  invalidIndexes: Set<number>
  errorMessage?: string
  hasRepeatedProducts: boolean
  onAdd: () => void
  onRemove: (index: number) => void
}

/**
 * Editor de líneas de la cotización. Reutiliza las clases del editor de
 * pedidos (producto, precio, cantidad y quitar) y añade el subtotal de cada
 * línea; no incluye medidas personalizadas ni estado de entrega.
 */
export function PedidoCotizacionItems({
  register,
  fields,
  items,
  invalidIndexes,
  errorMessage,
  hasRepeatedProducts,
  onAdd,
  onRemove,
}: PedidoCotizacionItemsProps) {
  return (
    <section className="pedido-items" aria-labelledby="cotizacion-items-title">
      <div className="pedido-items__head">
        <div>
          <h3 className="field__label" id="cotizacion-items-title">
            Productos de la cotización
          </h3>
          <p className="field__hint">
            Elige productos activos del catálogo con su talla y ajusta el precio unitario y la
            cantidad de cada línea.
          </p>
        </div>

        <button type="button" className="btn btn--secondary btn--sm" onClick={onAdd}>
          <Plus size={14} strokeWidth={2} aria-hidden="true" />
          Agregar producto
        </button>
      </div>

      {hasRepeatedProducts && (
        <p className="pedido-items__aviso" role="status">
          Este producto ya está agregado a esta cotización. Si no es intencional, elimina una de
          las líneas.
        </p>
      )}

      {fields.length === 0 ? (
        <p className="pedido-items__empty">
          Agrega al menos un producto para enviar la cotización.
        </p>
      ) : (
        <div className="pedido-items__list">
          {fields.map((field, index) => {
            const hasError = invalidIndexes.has(index)
            const lineId = `cotizacion-item-${field.id}`
            const actual = items[index]
            const subtotal = toSubtotalLinea(actual?.precio ?? '', actual?.cantidad ?? '')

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
                    aria-label={`Quitar ${field.nombre || 'el producto'} de la cotización`}
                    title="Quitar producto"
                  >
                    <X size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </header>

                <div className="pedido-item__fields">
                  <label className="pedido-item__field">
                    <span className="pedido-item__label">Precio unitario</span>

                    <input
                      className="input"
                      type="text"
                      inputMode="numeric"
                      placeholder="Ej: 10000"
                      aria-label={`Precio unitario de ${field.nombre || 'la línea'}`}
                      aria-invalid={hasError ? true : undefined}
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
                      {...register(`items.${index}.cantidad`)}
                    />
                  </label>
                </div>

                <p className="pedido-item__subtotal">
                  <span className="pedido-item__label">Subtotal</span>
                  <span className="pedido-item__subtotal-value">{formatCLP(subtotal)}</span>
                </p>
              </article>
            )
          })}
        </div>
      )}

      {errorMessage && <p className="field__error">{errorMessage}</p>}
    </section>
  )
}
