import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FocusEvent } from 'react'
import { useFieldArray, useForm, useWatch, type FieldError } from 'react-hook-form'
import { ChevronDown, CreditCard, X } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import { createZodResolver } from '../../lib/zod-resolver'
import { useAuth } from '../auth/auth-context'
import { useCuentasBancariasQuery } from '../cuentas-bancarias/use-cuentas-bancarias'
import { ProductoSelectModal } from '../productos/ProductoSelectModal'
import { PagoDeleteModal, type PagoEliminar } from './PagoDeleteModal'
import { PagoFormModal } from './PagoFormModal'
import { PagosPanel, type PagoPanelItem } from './PagosPanel'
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
  aplicarFormatoTelefono,
  formatNumeroPedido,
  formatPhoneForDisplay,
  getSantiagoToday,
  normalizeNombreCliente,
  toE164,
} from './pedido-utils'
import type { PedidoDetalle, PedidoInput, PedidoItem, PedidoPago } from './pedidos-api'
import { usePagosPedidoQuery, usePedidoDetalleQuery } from './use-pedidos'
import { usePedidoCatalogo } from './use-pedido-catalogo'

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
  const pagosQuery = usePagosPedidoQuery(session?.user.id, pedidoId)

  if (pedidoId && (detalleQuery.isPending || pagosQuery.isPending)) {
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

  if (pedidoId && (detalleQuery.isError || pagosQuery.isError)) {
    const error = detalleQuery.error ?? pagosQuery.error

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
          <span>{mensaje(error, 'No se pudo cargar el pedido.')}</span>

          <button
            type="button"
            className="btn btn--sm btn--secondary"
            onClick={() => {
              if (detalleQuery.isError) void detalleQuery.refetch()
              if (pagosQuery.isError) void pagosQuery.refetch()
            }}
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
      pagosExistentes={pagosQuery.data ?? []}
      isSaving={isSaving}
      onClose={onClose}
      onSave={onSave}
    />
  )
}

type PedidoFormContentProps = {
  detalle: PedidoDetalle | null
  pagosExistentes: PedidoPago[]
  isSaving: boolean
  onClose: () => void
  onSave: (input: PedidoInput) => void
}

function PedidoFormContent({
  detalle,
  pagosExistentes,
  isSaving,
  onClose,
  onSave,
}: PedidoFormContentProps) {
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
  const cuentasBancariasQuery = useCuentasBancariasQuery(userId)

  const readOnly = detalle?.entregado === true

  // Pagos en el estado del formulario principal. Los cambios solo se
  // persisten al pulsar «Guardar pedido».
  type PagoLocal = {
    key: string
    id?: string
    cuentaBancariaId: string
    monto: number
    fechaPago: string
  }

  const [pagos, setPagos] = useState<PagoLocal[]>(() =>
    pagosExistentes.map((pago) => ({
      key: pago.id,
      id: pago.id,
      cuentaBancariaId: pago.cuentaBancariaId,
      monto: pago.monto,
      fechaPago: pago.fechaPago,
    })),
  )
  const [pagosEliminarIds, setPagosEliminarIds] = useState<string[]>([])
  const [pagosOpen, setPagosOpen] = useState(false)
  const [pagoFormTarget, setPagoFormTarget] = useState<{ key: string | null } | null>(null)
  const [pagoDeleteTarget, setPagoDeleteTarget] = useState<PagoLocal | null>(null)
  const [pagosError, setPagosError] = useState<string | null>(null)
  const pagosButtonRef = useRef<HTMLButtonElement>(null)

  // Al cerrar un modal secundario de pagos, devuelve el foco al botón Pagos.
  const pagoModalAbierto = pagoFormTarget !== null || pagoDeleteTarget !== null
  const previoPagoModalAbierto = useRef(false)

  useEffect(() => {
    if (previoPagoModalAbierto.current && !pagoModalAbierto) {
      pagosButtonRef.current?.focus()
    }

    previoPagoModalAbierto.current = pagoModalAbierto
  }, [pagoModalAbierto])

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
  const empresaSeleccionada = empresas.find((empresa) => empresa.id === empresaId) ?? null

  const cuentasBancarias = useMemo(
    () => cuentasBancariasQuery.data ?? [],
    [cuentasBancariasQuery.data],
  )
  const cuentaNombrePorId = useMemo(
    () => new Map(cuentasBancarias.map((cuenta) => [cuenta.id, cuenta.nombre])),
    [cuentasBancarias],
  )

  const totalAbonado = pagos.reduce((acumulado, pago) => acumulado + pago.monto, 0)
  const totalPendiente = Math.max(0, total - totalAbonado)
  const pagosExcedenTotal = pagos.length > 0 && totalAbonado > total
  const pagosPanelItems: PagoPanelItem[] = pagos.map((pago) => ({
    key: pago.key,
    id: pago.id,
    cuentaNombre: cuentaNombrePorId.get(pago.cuentaBancariaId) ?? 'CUENTA NO DISPONIBLE',
    monto: pago.monto,
    fechaPago: pago.fechaPago,
  }))
  const pagoEditando = pagoFormTarget?.key
    ? pagos.find((pago) => pago.key === pagoFormTarget.key) ?? null
    : null
  const montoMaxPago = pagoEditando
    ? Math.max(0, total - totalAbonado + pagoEditando.monto)
    : Math.max(0, total - totalAbonado)
  const pagoDeleteVisible: PagoEliminar | null = pagoDeleteTarget
    ? {
        id: pagoDeleteTarget.id,
        cuentaNombre: cuentaNombrePorId.get(pagoDeleteTarget.cuentaBancariaId) ?? 'CUENTA NO DISPONIBLE',
        monto: pagoDeleteTarget.monto,
      }
    : null

  const itemsError = (errors.items as FieldError | undefined)?.message
  const invalidItemIndexes = itemsError ? findItemErrorIndexes(itemsValues) : new Set<number>()

  const catalogLoading = catalogoLoading || cuentasBancariasQuery.isPending

  const catalogError =
    catalogoError ??
    (cuentasBancariasQuery.isError
      ? mensaje(cuentasBancariasQuery.error, 'No se pudieron cargar las cuentas bancarias.')
      : null)

  const retryCatalogs = () => {
    retryCatalogo()
    void cuentasBancariasQuery.refetch()
  }

  const handleFormClose = () => {
    if (selector || pagosOpen || pagoFormTarget || pagoDeleteTarget) return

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
    setValue('telefonoCliente', aplicarFormatoTelefono(event.target), { shouldDirty: true })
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

  const handlePagoSave = (values: {
    cuentaBancariaId: string
    monto: number
    fechaPago: string
  }) => {
    if (readOnly) return

    if (pagoFormTarget?.key) {
      setPagos((actuales) =>
        actuales.map((pago) =>
          pago.key === pagoFormTarget.key
            ? {
                ...pago,
                cuentaBancariaId: values.cuentaBancariaId,
                monto: values.monto,
                fechaPago: values.fechaPago,
              }
            : pago,
        ),
      )
    } else {
      setPagos((actuales) => [
        ...actuales,
        {
          key: `nuevo-${crypto.randomUUID()}`,
          cuentaBancariaId: values.cuentaBancariaId,
          monto: values.monto,
          fechaPago: values.fechaPago,
        },
      ])
    }

    setPagosError(null)
    setPagoFormTarget(null)
  }

  const handlePagoDeleteConfirm = () => {
    if (!pagoDeleteTarget) return

    if (pagoDeleteTarget.id) {
      const pagoId = pagoDeleteTarget.id
      setPagosEliminarIds((actuales) =>
        actuales.includes(pagoId) ? actuales : [...actuales, pagoId],
      )
    }

    setPagos((actuales) => actuales.filter((pago) => pago.key !== pagoDeleteTarget.key))
    setPagosError(null)
    setPagoDeleteTarget(null)
  }

  const submitForm = (values: PedidoFormValues) => {
    const telefono = toE164(values.telefonoCliente)

    if (!telefono) return

    const totalPedido = toPrecioTotal(values.items)
    const abonado = pagos.reduce((acumulado, pago) => acumulado + pago.monto, 0)

    if (abonado > totalPedido) {
      setPagosError(
        'El nuevo total del pedido es inferior al total abonado. Ajusta los pagos antes de guardar.',
      )
      return
    }

    setPagosError(null)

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
      pagos: pagos.map((pago) => ({
        id: pago.id,
        cuentaBancariaId: pago.cuentaBancariaId,
        monto: pago.monto,
        fechaPago: pago.fechaPago,
      })),
      pagosEliminarIds,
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
                ref={pagosButtonRef}
                type="button"
                className="btn btn--secondary pedido-pagos-trigger"
                onClick={() => setPagosOpen((abierto) => !abierto)}
                disabled={isSaving}
                aria-haspopup="dialog"
                aria-expanded={pagosOpen}
              >
                <CreditCard size={15} strokeWidth={1.75} aria-hidden="true" />
                Pagos
                {pagos.length > 0 && <span className="btn__count">{pagos.length}</span>}
              </button>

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

            <div className="pedido-resumen__totales">
              <p className="pedido-total">
                <span className="pedido-total__label">Total del pedido</span>
                <strong className="pedido-total__value">{formatCLP(total)}</strong>
              </p>

              {pagos.length > 0 && (
                <div className="pedido-pagos-resumen" aria-live="polite">
                  <p className="pedido-pagos-resumen__row">
                    <span className="pedido-pagos-resumen__label">Total abonado</span>
                    <span className="pedido-pagos-resumen__value">{formatCLP(totalAbonado)}</span>
                  </p>

                  <p className="pedido-pagos-resumen__row pedido-pagos-resumen__row--pendiente">
                    <span className="pedido-pagos-resumen__label">
                      Total pendiente del pedido
                    </span>
                    <strong className="pedido-pagos-resumen__value">
                      {formatCLP(totalPendiente)}
                    </strong>
                  </p>
                </div>
              )}

              {(pagosExcedenTotal || pagosError) && (
                <p className="field__error pedido-pagos-error" role="alert">
                  {pagosExcedenTotal
                    ? 'El total abonado supera el total del pedido. Ajusta los pagos o los productos antes de guardar.'
                    : pagosError}
                </p>
              )}
            </div>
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
          items={catalogo}
          isLoading={catalogLoading}
          errorMessage={catalogError}
          onRetry={retryCatalogs}
          onSelect={handleAgregarProducto}
          onClose={() => setSelector(null)}
        />
      )}

      {pagosOpen && !readOnly && (
        <PagosPanel
          anchorRef={pagosButtonRef}
          pagos={pagosPanelItems}
          puedeAgregar={totalPendiente > 0}
          onEdit={(key) => {
            setPagosOpen(false)
            setPagoFormTarget({ key })
          }}
          onDelete={(key) => {
            const pago = pagos.find((item) => item.key === key)

            if (!pago) return

            setPagosOpen(false)
            setPagoDeleteTarget(pago)
          }}
          onAdd={() => {
            setPagosOpen(false)
            setPagoFormTarget({ key: null })
          }}
          onClose={() => setPagosOpen(false)}
        />
      )}

      {pagoFormTarget && (
        <PagoFormModal
          pago={pagoEditando}
          cuentas={cuentasBancarias}
          montoMax={montoMaxPago}
          onClose={() => setPagoFormTarget(null)}
          onSave={handlePagoSave}
        />
      )}

      {pagoDeleteVisible && (
        <PagoDeleteModal
          pago={pagoDeleteVisible}
          onClose={() => setPagoDeleteTarget(null)}
          onConfirm={handlePagoDeleteConfirm}
        />
      )}
    </>
  )
}



