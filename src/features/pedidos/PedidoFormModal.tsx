import { useMemo, useState, type ChangeEvent, type FocusEvent } from 'react'
import { useFieldArray, useForm, useWatch, type FieldError } from 'react-hook-form'
import { ChevronDown, X } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import { createZodResolver } from '../../lib/zod-resolver'
import { useAuth } from '../auth/auth-context'
import { useEmpresasQuery } from '../empresas/use-empresas'
import { useProductosQuery } from '../productos/use-productos'
import type { ProductoVariante } from '../productos/productos-api'
import { ProductoSelectModal } from '../productos/ProductoSelectModal'
import { useTallasQuery } from '../tallas/use-tallas'
import { useTiposPrendaQuery } from '../tipos-prenda/use-tipos-prenda'
import { PedidoItemsEditor } from './PedidoItemsEditor'
import { PedidoProductoSelectModal, type VarianteSeleccionable } from './PedidoProductoSelectModal'
import {
  PEDIDO_NOMBRE_CLIENTE_MAX_LENGTH,
  findItemErrorIndexes,
  pedidoSchema,
  toCantidad,
  toMedidasRecord,
  toPrecio,
  toPrecioTotal,
  type PedidoFormValues,
} from './pedido-schema'
import {
  formatNumeroPedido,
  formatPhoneForDisplay,
  formatPhoneInput,
  getSantiagoToday,
  normalizeNombreCliente,
  toE164,
} from './pedido-utils'
import type { PedidoDetalle, PedidoInput, PedidoItem } from './pedidos-api'
import { usePedidoDetalleQuery } from './use-pedidos'

type PedidoFormModalProps = {
  /** `null` crea un pedido; un id abre el modo edición. */
  pedidoId: string | null
  isSaving: boolean
  onClose: () => void
  onSave: (input: PedidoInput) => void
}

type SelectorAbierto = 'empresa' | 'producto' | null

function mensaje(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function toFormItem(item: PedidoItem): PedidoFormValues['items'][number] {
  return {
    itemId: item.id,
    productoId: '',
    varianteId: '',
    nombre: item.nombre,
    tipoPrenda: item.tipoPrenda ?? '',
    empresa: item.empresa ?? '',
    talla: item.talla,
    precio: String(item.precio),
    cantidad: String(item.cantidad),
    completo: item.completo,
    medidas: Object.entries(item.medidas).map(([nombre, valor]) => ({ nombre, valor })),
  }
}

/**
 * Carga el detalle cuando se edita y monta el formulario con sus valores una vez
 * disponible. El número de pedido nunca forma parte del formulario.
 */
export function PedidoFormModal({ pedidoId, isSaving, onClose, onSave }: PedidoFormModalProps) {
  const { session } = useAuth()
  const detalleQuery = usePedidoDetalleQuery(session?.user.id, pedidoId)

  if (pedidoId && detalleQuery.isPending) {
    return (
      <Modal
        title="Editar pedido"
        isBusy={isSaving}
        onClose={onClose}
        footer={
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancelar
          </button>
        }
      >
        <div className="pedido-form-skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Cargando pedido…</span>
          <span className="skeleton pedido-form-skeleton__row" />
          <span className="skeleton pedido-form-skeleton__row" />
          <span className="skeleton pedido-form-skeleton__block" />
        </div>
      </Modal>
    )
  }

  if (pedidoId && detalleQuery.isError) {
    return (
      <Modal
        title="Editar pedido"
        isBusy={isSaving}
        onClose={onClose}
        footer={
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cerrar
          </button>
        }
      >
        <div className="banner banner--error" role="alert">
          <span>{mensaje(detalleQuery.error, 'No se pudo cargar el pedido.')}</span>

          <button
            type="button"
            className="btn btn--sm btn--secondary"
            onClick={() => void detalleQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <PedidoFormContent
      key={pedidoId ?? 'nuevo-pedido'}
      detalle={detalleQuery.data ?? null}
      isSaving={isSaving}
      onClose={onClose}
      onSave={onSave}
    />
  )
}

type PedidoFormContentProps = {
  detalle: PedidoDetalle | null
  isSaving: boolean
  onClose: () => void
  onSave: (input: PedidoInput) => void
}

function PedidoFormContent({ detalle, isSaving, onClose, onSave }: PedidoFormContentProps) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [selector, setSelector] = useState<SelectorAbierto>(null)

  const productosQuery = useProductosQuery(userId)
  const tallasQuery = useTallasQuery(userId)
  const tiposPrendaQuery = useTiposPrendaQuery(userId)
  const empresasQuery = useEmpresasQuery(userId)

  const readOnly = detalle?.entregado === true

  const defaultValues = useMemo<PedidoFormValues>(
    () => ({
      nombreCliente: detalle ? normalizeNombreCliente(detalle.nombreCliente) : '',
      telefonoCliente: detalle ? formatPhoneForDisplay(detalle.telefonoCliente) : '',
      fechaEntrega: detalle?.fechaEntrega ?? getSantiagoToday(),
      empresaId: detalle?.empresaId ?? '',
      entregado: detalle?.entregado ?? false,
      items: (detalle?.items ?? []).map(toFormItem),
    }),
    [detalle],
  )

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<PedidoFormValues>({
    resolver: createZodResolver(pedidoSchema),
    defaultValues,
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  const empresaId = useWatch({ control, name: 'empresaId' })
  const entregado = useWatch({ control, name: 'entregado' })
  const watchedItems = useWatch({ control, name: 'items' })
  const itemsValues = watchedItems ?? []
  const total = toPrecioTotal(itemsValues)
  const hayProductosRepetidos = useMemo(() => {
    const vistos = new Set<string>()

    for (const item of watchedItems ?? []) {
      if (!item.productoId) continue
      if (vistos.has(item.productoId)) return true

      vistos.add(item.productoId)
    }

    return false
  }, [watchedItems])
  const empresaSeleccionada =
    (empresasQuery.data ?? []).find((empresa) => empresa.id === empresaId) ?? null

  const itemsError = (errors.items as FieldError | undefined)?.message
  const invalidItemIndexes = itemsError ? findItemErrorIndexes(itemsValues) : new Set<number>()

  const tallaPorId = useMemo(
    () => new Map((tallasQuery.data ?? []).map((talla) => [talla.id, talla])),
    [tallasQuery.data],
  )
  const tipoPorId = useMemo(
    () => new Map((tiposPrendaQuery.data ?? []).map((tipo) => [tipo.id, tipo])),
    [tiposPrendaQuery.data],
  )
  const empresaPorId = useMemo(
    () => new Map((empresasQuery.data ?? []).map((empresa) => [empresa.id, empresa])),
    [empresasQuery.data],
  )

  const variantesPorProducto = useMemo(() => {
    const mapa = new Map<string, ProductoVariante[]>()

    for (const variante of productosQuery.data?.variantes ?? []) {
      const actuales = mapa.get(variante.productoId)

      if (actuales) actuales.push(variante)
      else mapa.set(variante.productoId, [variante])
    }

    return mapa
  }, [productosQuery.data])

  // Mismo criterio que /productos: grupos según el orden del catálogo de Empresas
  // (ya ordenado por "order") y, dentro de cada empresa, la posición del listado
  // de productos (updated_at DESC, created_at DESC, id DESC). Sin empresa al final.
  const ordenProducto = useMemo(() => {
    const posicionEmpresa = new Map<string, number>(
      (empresasQuery.data ?? []).map((empresa, index) => [empresa.id, index]),
    )
    const posiciones = new Map<string, { empresa: number; producto: number }>()

    for (const [index, producto] of (productosQuery.data?.productos ?? []).entries()) {
      const posicion = producto.empresaId
        ? posicionEmpresa.get(producto.empresaId)
        : undefined

      posiciones.set(producto.id, {
        empresa: posicion ?? Number.MAX_SAFE_INTEGER,
        producto: index,
      })
    }

    return posiciones
  }, [empresasQuery.data, productosQuery.data])

  const catalogo = useMemo<VarianteSeleccionable[]>(() => {
    const items: VarianteSeleccionable[] = []
    const ordenTalla = (nombre: string) =>
      tallasQuery.data?.find((talla) => talla.nombre === nombre)?.order ?? Number.MAX_SAFE_INTEGER

    for (const producto of productosQuery.data?.productos ?? []) {
      if (!producto.activo) continue

      const tipo = producto.tipoPrendaId ? tipoPorId.get(producto.tipoPrendaId) ?? null : null
      const empresa = producto.empresaId ? empresaPorId.get(producto.empresaId) ?? null : null

      for (const variante of variantesPorProducto.get(producto.id) ?? []) {
        const talla = tallaPorId.get(variante.tallaId)

        if (!talla) continue

        items.push({
          productoId: producto.id,
          varianteId: variante.id,
          nombre: producto.nombre,
          tipoPrenda: tipo?.nombre ?? null,
          empresa: empresa?.nombre ?? null,
          talla: talla.nombre,
          precio: variante.precio,
          medidasTemplate: tipo?.medidas ?? [],
        })
      }
    }

    return items.sort((a, b) => {
      const ordenA = ordenProducto.get(a.productoId)
      const ordenB = ordenProducto.get(b.productoId)
      const empresaA = ordenA?.empresa ?? Number.MAX_SAFE_INTEGER
      const empresaB = ordenB?.empresa ?? Number.MAX_SAFE_INTEGER

      return (
        empresaA - empresaB ||
        (ordenA?.producto ?? Number.MAX_SAFE_INTEGER) -
          (ordenB?.producto ?? Number.MAX_SAFE_INTEGER) ||
        ordenTalla(a.talla) - ordenTalla(b.talla) ||
        a.talla.localeCompare(b.talla, 'es')
      )
    })
  }, [
    productosQuery.data,
    variantesPorProducto,
    tipoPorId,
    empresaPorId,
    tallaPorId,
    tallasQuery.data,
    ordenProducto,
  ])

  const catalogLoading =
    productosQuery.isPending ||
    tallasQuery.isPending ||
    tiposPrendaQuery.isPending ||
    empresasQuery.isPending

  const catalogError = empresasQuery.isError
    ? mensaje(empresasQuery.error, 'No se pudieron cargar las empresas.')
    : productosQuery.isError
      ? mensaje(productosQuery.error, 'No se pudieron cargar los productos.')
      : tallasQuery.isError
        ? mensaje(tallasQuery.error, 'No se pudieron cargar las tallas.')
        : tiposPrendaQuery.isError
          ? mensaje(tiposPrendaQuery.error, 'No se pudieron cargar los tipos de prenda.')
          : null

  const retryCatalogs = () => {
    void empresasQuery.refetch()
    void productosQuery.refetch()
    void tallasQuery.refetch()
    void tiposPrendaQuery.refetch()
  }

  const handleFormClose = () => {
    if (selector) return

    onClose()
  }

  const handleNombreChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const antes = input.value
    const mayusculas = antes.toUpperCase()

    if (antes !== mayusculas) {
      const caret = input.selectionStart ?? mayusculas.length
      const delta = mayusculas.length - antes.length
      input.value = mayusculas
      const posicion = Math.min(Math.max(caret + delta, 0), mayusculas.length)
      input.setSelectionRange(posicion, posicion)
    }

    setValue('nombreCliente', mayusculas, { shouldDirty: true })
  }

  const handleNombreBlur = (event: FocusEvent<HTMLInputElement>) => {
    const input = event.target
    const normalizado = normalizeNombreCliente(input.value)

    if (input.value !== normalizado) {
      input.value = normalizado
      setValue('nombreCliente', normalizado, { shouldDirty: true })
    }
  }

  const handleTelefonoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const antes = input.value
    const formato = formatPhoneInput(antes)

    if (antes !== formato) {
      const caret = input.selectionStart ?? antes.length
      const delta = formato.length - antes.length
      input.value = formato
      const posicion = Math.min(Math.max(caret + delta, 0), formato.length)
      input.setSelectionRange(posicion, posicion)
    }

    setValue('telefonoCliente', formato, { shouldDirty: true })
  }

  const handleAgregarProducto = (item: VarianteSeleccionable) => {
    if (readOnly) return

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
        completo: false,
        medidas: item.medidasTemplate.map((nombre) => ({ nombre, valor: '' })),
      },
      { shouldFocus: false },
    )
    setSelector(null)
  }

  const submitForm = (values: PedidoFormValues) => {
    const telefono = toE164(values.telefonoCliente)

    if (!telefono) return

    onSave({
      nombreCliente: normalizeNombreCliente(values.nombreCliente),
      telefonoCliente: telefono,
      fechaEntrega: values.fechaEntrega,
      empresaId: values.empresaId || null,
      entregado: values.entregado,
      items: values.items.map((item) => ({
        id: item.itemId,
        productoId: item.productoId || undefined,
        varianteId: item.varianteId || undefined,
        medidas: toMedidasRecord(item.medidas),
        precio: toPrecio(item.precio),
        cantidad: toCantidad(item.cantidad),
        completo: values.entregado ? true : item.completo,
      })),
    })
  }

  const nombreError = errors.nombreCliente?.message
  const telefonoError = errors.telefonoCliente?.message
  const fechaError = errors.fechaEntrega?.message
  const entregadoError = errors.entregado?.message

  return (
    <>
      <Modal
        title={
          detalle
            ? `Editar ${formatNumeroPedido(detalle.numeroPedido)}`
            : 'Nuevo pedido'
        }
        size="wide"
        isBusy={isSaving}
        onClose={handleFormClose}
        initialFocus="dialog"
        footer={
          readOnly ? (
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cerrar
            </button>
          ) : (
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
                form="pedido-form"
                className="btn btn--primary"
                disabled={isSaving}
              >
                {isSaving ? 'Guardando…' : 'Guardar pedido'}
              </button>
            </>
          )
        }
      >
        <form id="pedido-form" className="form" onSubmit={handleSubmit(submitForm)} noValidate>
          {readOnly && (
            <div className="banner banner--warning" role="note">
              <span>
                Este pedido ya fue entregado. No puede editarse ni reabrirse; solo puede
                desactivarse o reactivarse desde el listado.
              </span>
            </div>
          )}

          <div className="form__grid">
            <div className="field">
              <label className="field__label" htmlFor="pedido-cliente">
                Nombre del cliente <span className="field__required">*</span>
              </label>

              <input
                id="pedido-cliente"
                className="input"
                type="text"
                placeholder="Ej: CAMILA ROJAS"
                autoComplete="off"
                maxLength={PEDIDO_NOMBRE_CLIENTE_MAX_LENGTH}
                aria-required="true"
                aria-invalid={nombreError ? true : undefined}
                aria-describedby={nombreError ? 'pedido-cliente-error' : undefined}
                disabled={isSaving || readOnly}
                {...register('nombreCliente', {
                  onChange: handleNombreChange,
                  onBlur: handleNombreBlur,
                })}
              />

              {nombreError && (
                <p className="field__error" id="pedido-cliente-error">
                  {nombreError}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="pedido-telefono">
                Teléfono <span className="field__required">*</span>
              </label>

              <input
                id="pedido-telefono"
                className="input"
                type="tel"
                inputMode="tel"
                placeholder="+56 9 1234 5678"
                autoComplete="off"
                aria-required="true"
                aria-invalid={telefonoError ? true : undefined}
                aria-describedby={telefonoError ? 'pedido-telefono-error' : 'pedido-telefono-hint'}
                disabled={isSaving || readOnly}
                {...register('telefonoCliente', { onChange: handleTelefonoChange })}
              />

              {telefonoError ? (
                <p className="field__error" id="pedido-telefono-error">
                  {telefonoError}
                </p>
              ) : (
                <p className="field__hint" id="pedido-telefono-hint">
                  Chile por defecto; también admite números internacionales con +.
                </p>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="pedido-fecha">
                Fecha de entrega <span className="field__required">*</span>
              </label>

              <input
                id="pedido-fecha"
                className="input"
                type="date"
                aria-required="true"
                aria-invalid={fechaError ? true : undefined}
                aria-describedby={fechaError ? 'pedido-fecha-error' : undefined}
                disabled={isSaving || readOnly}
                {...register('fechaEntrega')}
              />

              {fechaError && (
                <p className="field__error" id="pedido-fecha-error">
                  {fechaError}
                </p>
              )}
            </div>

            <div className="field">
              <span className="field__label" id="pedido-empresa-label">
                Empresa o colegio (opcional)
              </span>

              <div className="selector-field">
                <button
                  type="button"
                  className="selector-field__trigger"
                  aria-labelledby="pedido-empresa-label"
                  aria-haspopup="dialog"
                  onClick={() => setSelector('empresa')}
                  disabled={isSaving || readOnly}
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

                {empresaSeleccionada && !readOnly && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    onClick={() => setValue('empresaId', '', { shouldDirty: true })}
                    disabled={isSaving}
                    aria-label="Quitar empresa"
                    title="Quitar empresa"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {catalogError && (
            <div className="banner banner--error" role="alert">
              <span>{catalogError}</span>

              <button type="button" className="btn btn--sm btn--secondary" onClick={retryCatalogs}>
                Reintentar
              </button>
            </div>
          )}

          <PedidoItemsEditor
            register={register}
            fields={fields}
            invalidIndexes={invalidItemIndexes}
            errorMessage={itemsError}
            hasRepeatedProducts={hayProductosRepetidos}
            disabled={isSaving || readOnly}
            onAdd={() => setSelector('producto')}
            onRemove={remove}
          />

          <div className="pedido-resumen">
            <div className="pedido-entregado">
              <label className="pedido-entregado__control">
                <input
                  type="checkbox"
                  disabled={isSaving || readOnly}
                  aria-describedby={entregado ? 'pedido-entregado-hint' : undefined}
                  {...register('entregado')}
                />
                <span>Pedido entregado</span>
              </label>

              {entregado && !readOnly && (
                <p className="field__hint" id="pedido-entregado-hint">
                  Al guardar, todos los productos del pedido quedarán completos.
                </p>
              )}

              {entregadoError && <p className="field__error">{entregadoError}</p>}
            </div>

            <p className="pedido-total">
              <span className="pedido-total__label">Total del pedido</span>
              <strong className="pedido-total__value">{formatCLP(total)}</strong>
            </p>
          </div>
        </form>
      </Modal>

      {selector === 'empresa' && (
        <ProductoSelectModal
          title="Seleccionar empresa del pedido"
          searchAriaLabel="Buscar empresa por nombre"
          searchPlaceholder="Buscar empresa"
          emptyMessage="Todavía no hay empresas en el catálogo."
          clearLabel="Quitar empresa"
          items={(empresasQuery.data ?? []).map((empresa) => ({
            id: empresa.id,
            nombre: empresa.nombre,
          }))}
          selectedId={empresaId || null}
          isLoading={empresasQuery.isPending}
          errorMessage={
            empresasQuery.isError
              ? mensaje(empresasQuery.error, 'No se pudieron cargar las empresas.')
              : null
          }
          onRetry={() => void empresasQuery.refetch()}
          onSelect={(id) => {
            setValue('empresaId', id ?? '', { shouldDirty: true })
            setSelector(null)
          }}
          onClose={() => setSelector(null)}
        />
      )}

      {selector === 'producto' && (
        <PedidoProductoSelectModal
          items={catalogo}
          isLoading={catalogLoading}
          errorMessage={catalogError}
          onRetry={retryCatalogs}
          onSelect={handleAgregarProducto}
          onClose={() => setSelector(null)}
        />
      )}
    </>
  )
}



