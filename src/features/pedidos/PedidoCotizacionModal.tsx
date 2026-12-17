import { useMemo, useState, type ChangeEvent } from 'react'
import { useFieldArray, useForm, useWatch, type FieldError } from 'react-hook-form'
import { ChevronDown, X } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import { createZodResolver } from '../../lib/zod-resolver'
import { useAuth } from '../auth/auth-context'
import { ProductoSelectModal } from '../productos/ProductoSelectModal'
import { cotizacionSchema, type CotizacionFormValues } from './cotizacion-schema'
import { buildCotizacionMensaje } from './cotizacion-utils'
import { buildWhatsAppUrl } from './pedido-detalle-utils'
import { PedidoCotizacionItems } from './PedidoCotizacionItems'
import { PedidoProductoSelectModal, type VarianteSeleccionable } from './PedidoProductoSelectModal'
import { findItemErrorIndexes, toCantidad, toPrecio, toPrecioTotal } from './pedido-schema'
import { aplicarFormatoTelefono, toE164 } from './pedido-utils'
import { usePedidoCatalogo } from './use-pedido-catalogo'

type PedidoCotizacionModalProps = {
  onClose: () => void
}

type SelectorAbierto = 'empresa' | 'producto' | null

/**
 * Abre el enlace de WhatsApp en una pestaña nueva sin sacar la aplicación de
 * Prismar Suite. El mensaje viaja codificado en el parámetro `text`.
 */
function abrirWhatsApp(url: string) {
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.target = '_blank'
  enlace.rel = 'noopener noreferrer'
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
}

/**
 * Cotización independiente que se comparte por WhatsApp. Reutiliza el catálogo,
 * el selector de productos y los estilos del alta de pedidos; no guarda datos
 * ni crea pedidos.
 */
export function PedidoCotizacionModal({ onClose }: PedidoCotizacionModalProps) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [selector, setSelector] = useState<SelectorAbierto>(null)

  const {
    catalogo,
    empresas,
    isLoading: catalogoLoading,
    errorMessage: catalogoError,
    empresasPending,
    empresasErrorMessage,
    retry: retryCatalogo,
    retryEmpresas,
  } = usePedidoCatalogo(userId)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CotizacionFormValues>({
    resolver: createZodResolver(cotizacionSchema),
    defaultValues: {
      telefono: '',
      empresaId: '',
      items: [],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  const empresaId = useWatch({ control, name: 'empresaId' })
  const watchedItems = useWatch({ control, name: 'items' })
  const itemsValues = watchedItems ?? []
  const total = toPrecioTotal(itemsValues)
  const empresaSeleccionada = empresas.find((empresa) => empresa.id === empresaId) ?? null

  const hayProductosRepetidos = useMemo(() => {
    const vistos = new Set<string>()

    for (const item of watchedItems ?? []) {
      if (!item.productoId) continue
      if (vistos.has(item.productoId)) return true

      vistos.add(item.productoId)
    }

    return false
  }, [watchedItems])

  const itemsError = (errors.items as FieldError | undefined)?.message
  const invalidItemIndexes = itemsError ? findItemErrorIndexes(itemsValues) : new Set<number>()

  const handleFormClose = () => {
    if (selector) return

    onClose()
  }

  const handleTelefonoChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValue('telefono', aplicarFormatoTelefono(event.target), { shouldDirty: true })
  }

  const handleAgregarProducto = (item: VarianteSeleccionable) => {
    append(
      {
        productoId: item.productoId,
        varianteId: item.varianteId,
        nombre: item.nombre,
        tipoPrenda: item.tipoPrenda ?? '',
        empresa: item.empresa ?? '',
        talla: item.talla,
        precio: String(item.precio),
        cantidad: '1',
      },
      { shouldFocus: false },
    )
    setSelector(null)
  }

  const enviarCotizacion = (values: CotizacionFormValues) => {
    const telefono = toE164(values.telefono)

    if (!telefono) return

    const mensaje = buildCotizacionMensaje({
      empresa: empresaSeleccionada?.nombre ?? null,
      items: values.items.map((item) => ({
        nombre: item.nombre,
        talla: item.talla,
        precio: toPrecio(item.precio),
        cantidad: toCantidad(item.cantidad),
      })),
    })
    const url = buildWhatsAppUrl(telefono, mensaje)

    if (!url) return

    abrirWhatsApp(url)
  }

  const telefonoError = errors.telefono?.message

  return (
    <>
      <Modal
        title="Enviar cotización"
        size="wide"
        onClose={handleFormClose}
        initialFocus="dialog"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cancelar
            </button>

            <button type="submit" form="cotizacion-form" className="btn btn--primary">
              Enviar
            </button>
          </>
        }
      >
        <form
          id="cotizacion-form"
          className="form"
          onSubmit={handleSubmit(enviarCotizacion)}
          noValidate
        >
          <div className="form__grid">
            <div className="field">
              <label className="field__label" htmlFor="cotizacion-telefono">
                Teléfono <span className="field__required">*</span>
              </label>

              <input
                id="cotizacion-telefono"
                className="input"
                type="tel"
                inputMode="tel"
                placeholder="+56 9 1234 5678"
                autoComplete="off"
                aria-required="true"
                aria-invalid={telefonoError ? true : undefined}
                aria-describedby={
                  telefonoError ? 'cotizacion-telefono-error' : 'cotizacion-telefono-hint'
                }
                {...register('telefono', { onChange: handleTelefonoChange })}
              />

              {telefonoError ? (
                <p className="field__error" id="cotizacion-telefono-error">
                  {telefonoError}
                </p>
              ) : (
                <p className="field__hint" id="cotizacion-telefono-hint">
                  WhatsApp se abrirá en este número. Chile por defecto; también admite números
                  internacionales con +.
                </p>
              )}
            </div>

            <div className="field">
              <span className="field__label" id="cotizacion-empresa-label">
                Empresa o colegio (opcional)
              </span>

              <div className="selector-field">
                <button
                  type="button"
                  className="selector-field__trigger"
                  aria-labelledby="cotizacion-empresa-label"
                  aria-haspopup="dialog"
                  onClick={() => setSelector('empresa')}
                >
                  <span
                    className={
                      empresaSeleccionada ? 'selector-field__value' : 'selector-field__placeholder'
                    }
                  >
                    {empresaSeleccionada?.nombre ?? 'Sin empresa asignada'}
                  </span>
                  <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>

                {empresaSeleccionada && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    onClick={() => setValue('empresaId', '', { shouldDirty: true })}
                    aria-label="Quitar empresa"
                    title="Quitar empresa"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {catalogoError && (
            <div className="banner banner--error" role="alert">
              <span>{catalogoError}</span>

              <button type="button" className="btn btn--sm btn--secondary" onClick={retryCatalogo}>
                Reintentar
              </button>
            </div>
          )}

          <PedidoCotizacionItems
            register={register}
            fields={fields}
            items={itemsValues}
            invalidIndexes={invalidItemIndexes}
            errorMessage={itemsError}
            hasRepeatedProducts={hayProductosRepetidos}
            onAdd={() => setSelector('producto')}
            onRemove={remove}
          />

          <div className="pedido-resumen">
            <p className="field__hint pedido-cotizacion__nota">
              Al enviar se abre WhatsApp con el mensaje listo para compartir. La cotización no
              crea pedidos ni registra pagos.
            </p>

            <p className="pedido-total">
              <span className="pedido-total__label">Total de la cotización</span>
              <strong className="pedido-total__value">{formatCLP(total)}</strong>
            </p>
          </div>
        </form>
      </Modal>

      {selector === 'empresa' && (
        <ProductoSelectModal
          title="Seleccionar empresa o colegio"
          searchAriaLabel="Buscar empresa o colegio por nombre"
          searchPlaceholder="Buscar empresa o colegio"
          emptyMessage="Todavía no hay empresas en el catálogo."
          clearLabel="Quitar empresa"
          items={empresas.map((empresa) => ({
            id: empresa.id,
            nombre: empresa.nombre,
          }))}
          selectedId={empresaId || null}
          isLoading={empresasPending}
          errorMessage={empresasErrorMessage}
          onRetry={retryEmpresas}
          onSelect={(id) => {
            setValue('empresaId', id ?? '', { shouldDirty: true })
            setSelector(null)
          }}
          onClose={() => setSelector(null)}
        />
      )}

      {selector === 'producto' && (
        <PedidoProductoSelectModal
          title="Agregar producto a la cotización"
          emptyMessage="No hay productos activos con tallas. Crea un producto y sus variantes antes de cotizar."
          items={catalogo}
          isLoading={catalogoLoading}
          errorMessage={catalogoError}
          onRetry={retryCatalogo}
          onSelect={handleAgregarProducto}
          onClose={() => setSelector(null)}
        />
      )}
    </>
  )
}

