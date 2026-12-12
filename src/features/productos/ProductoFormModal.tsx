import { useMemo, useState, type ChangeEvent, type FocusEvent } from 'react'
import { useFieldArray, useForm, useWatch, type FieldError } from 'react-hook-form'
import { ChevronDown, Lock, Plus, X } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import type { Empresa } from '../empresas/empresas-api'
import type { Talla } from '../tallas/tallas-api'
import type { TipoPrenda } from '../tipos-prenda/tipos-prenda-api'
import { ProductoSelectModal } from './ProductoSelectModal'
import { TallasSelectModal } from './TallasSelectModal'
import type { Producto, ProductoInput, ProductoVariante } from './productos-api'
import {
  PRODUCTO_NOMBRE_MAX_LENGTH,
  findVarianteErrorIndexes,
  productoSchema,
  toPrecio,
  toStock,
  type ProductoFormValues,
  type ProductoVarianteFormValue,
} from './productos-schema'

type ProductoFormModalProps = {
  /** `null` crea un producto; un registro abre el modo edición. */
  producto: Producto | null
  /** Variantes actuales del producto (vacío al crear). */
  variantes: ProductoVariante[]
  tiposPrenda: TipoPrenda[]
  empresas: Empresa[]
  tallas: Talla[]
  isLoadingCatalogs: boolean
  catalogError: string | null
  onRetryCatalogs: () => void
  /** Solo Admin puede quitar variantes ya guardadas. */
  canDeleteVariantes: boolean
  isSaving: boolean
  onClose: () => void
  onSave: (input: ProductoInput) => void
}

type SelectorAbierto = 'tipo' | 'empresa' | 'tallas' | null

const MAX_SAFE_ORDER = Number.MAX_SAFE_INTEGER

export function ProductoFormModal({
  producto,
  variantes,
  tiposPrenda,
  empresas,
  tallas,
  isLoadingCatalogs,
  catalogError,
  onRetryCatalogs,
  canDeleteVariantes,
  isSaving,
  onClose,
  onSave,
}: ProductoFormModalProps) {
  const [selector, setSelector] = useState<SelectorAbierto>(null)

  const tallaPorId = useMemo(() => new Map(tallas.map((talla) => [talla.id, talla])), [tallas])

  const initialVariantes = useMemo<ProductoVarianteFormValue[]>(
    () =>
      [...variantes]
        .sort(
          (a, b) =>
            (tallaPorId.get(a.tallaId)?.order ?? MAX_SAFE_ORDER) -
            (tallaPorId.get(b.tallaId)?.order ?? MAX_SAFE_ORDER),
        )
        .map((variante) => ({
          varianteId: variante.id,
          tallaId: variante.tallaId,
          precio: String(variante.precio),
          stock: variante.stock === null ? '' : String(variante.stock),
        })),
    [variantes, tallaPorId],
  )

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ProductoFormValues>({
    resolver: createZodResolver(productoSchema),
    defaultValues: {
      nombre: producto?.nombre ?? '',
      tipoPrendaId: producto?.tipoPrendaId ?? '',
      empresaId: producto?.empresaId ?? '',
      variantes: initialVariantes,
    },
  })

  const { fields, replace, remove } = useFieldArray({ control, name: 'variantes' })

  const tipoPrendaId = useWatch({ control, name: 'tipoPrendaId' })
  const empresaId = useWatch({ control, name: 'empresaId' })
  const watchedVariantes = useWatch({ control, name: 'variantes' })
  const variantesValues = watchedVariantes ?? []

  const nombreError = errors.nombre?.message
  const variantesError = (errors.variantes as FieldError | undefined)?.message
  const invalidVarianteIndexes = variantesError
    ? findVarianteErrorIndexes(variantesValues)
    : new Set<number>()

  const tipoSeleccionado = tiposPrenda.find((tipo) => tipo.id === tipoPrendaId) ?? null
  const empresaSeleccionada = empresas.find((empresa) => empresa.id === empresaId) ?? null

  const tallasOcupadas = useMemo(
    () => new Set((watchedVariantes ?? []).map((variante) => variante.tallaId).filter(Boolean)),
    [watchedVariantes],
  )

  // El Modal comparte el listener de Escape: si hay un selector abierto, el
  // formulario no debe cerrarse junto con él.
  const handleFormClose = () => {
    if (selector) return

    onClose()
  }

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

  // Precio y stock solo admiten dígitos; el valor visible se limpia en el propio
  // campo para no perder el foco ni el estado del formulario.
  const handleDigitsChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const digits = input.value.replace(/\D+/g, '')

    if (input.value === digits) return

    const caretPosition = Math.min(input.selectionStart ?? digits.length, digits.length)
    input.value = digits
    input.setSelectionRange(caretPosition, caretPosition)
  }

  const handleConfirmarTallas = (tallaIds: string[]) => {
    const actuales = variantesValues.map((variante) => ({ ...variante }))
    const nuevas = tallaIds
      .filter((tallaId) => !actuales.some((variante) => variante.tallaId === tallaId))
      .map((tallaId) => ({ tallaId, precio: '', stock: '' }))

    replace(
      [...actuales, ...nuevas].sort(
        (a, b) =>
          (tallaPorId.get(a.tallaId)?.order ?? MAX_SAFE_ORDER) -
          (tallaPorId.get(b.tallaId)?.order ?? MAX_SAFE_ORDER),
      ),
    )
    setSelector(null)
  }

  const submitForm = (values: ProductoFormValues) => {
    onSave({
      nombre: values.nombre,
      tipoPrendaId: values.tipoPrendaId || null,
      empresaId: values.empresaId || null,
      variantes: values.variantes.map((variante) => ({
        id: variante.varianteId || undefined,
        tallaId: variante.tallaId,
        precio: toPrecio(variante.precio),
        stock: toStock(variante.stock),
      })),
    })
  }

  return (
    <>
      <Modal
        title={producto ? 'Editar producto' : 'Nuevo producto'}
        size="wide"
        isBusy={isSaving}
        onClose={handleFormClose}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
              Cancelar
            </button>

            <button
              type="submit"
              form="producto-form"
              className="btn btn--primary"
              disabled={isSaving}
            >
              {isSaving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      >
        <form id="producto-form" className="form" onSubmit={handleSubmit(submitForm)} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="producto-nombre">
              Nombre del producto <span className="field__required">*</span>
            </label>

            <input
              id="producto-nombre"
              className="input"
              type="text"
              data-autofocus
              placeholder="Ej: FALDA MEZCLILLA"
              autoComplete="off"
              maxLength={PRODUCTO_NOMBRE_MAX_LENGTH}
              aria-required="true"
              aria-invalid={nombreError ? true : undefined}
              aria-describedby={nombreError ? 'producto-nombre-error' : undefined}
              disabled={isSaving}
              {...register('nombre', {
                onChange: handleNombreChange,
                onBlur: handleNombreBlur,
              })}
            />

            {nombreError && (
              <p className="field__error" id="producto-nombre-error">
                {nombreError}
              </p>
            )}
          </div>

          <div className="form__grid">
            <div className="field">
              <span className="field__label" id="producto-tipo-label">
                Tipo de prenda
              </span>

              <div className="selector-field">
                <button
                  type="button"
                  className="selector-field__trigger"
                  aria-labelledby="producto-tipo-label"
                  aria-haspopup="dialog"
                  onClick={() => setSelector('tipo')}
                  disabled={isSaving}
                >
                  <span
                    className={
                      tipoSeleccionado ? 'selector-field__value' : 'selector-field__placeholder'
                    }
                  >
                    {tipoSeleccionado?.nombre ?? 'Sin tipo de prenda'}
                  </span>
                  <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>

                {tipoSeleccionado && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    onClick={() => setValue('tipoPrendaId', '', { shouldDirty: true })}
                    disabled={isSaving}
                    aria-label="Quitar tipo de prenda"
                    title="Quitar tipo de prenda"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>

              {tipoSeleccionado && tipoSeleccionado.medidas.length > 0 && (
                <p className="field__hint">{tipoSeleccionado.medidas.join(' · ')}</p>
              )}
            </div>

            <div className="field">
              <span className="field__label" id="producto-empresa-label">
                Empresa o colegio
              </span>

              <div className="selector-field">
                <button
                  type="button"
                  className="selector-field__trigger"
                  aria-labelledby="producto-empresa-label"
                  aria-haspopup="dialog"
                  onClick={() => setSelector('empresa')}
                  disabled={isSaving}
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

          <section className="variantes-section" aria-labelledby="producto-variantes-title">
            <div className="variantes-section__head">
              <div>
                <h3 className="field__label" id="producto-variantes-title">
                  Tallas, precios y stock
                </h3>
                <p className="field__hint">
                  Cada talla lleva su propio precio. El stock es opcional: si lo dejas vacío se
                  mostrará como «Sin stock ingresado».
                </p>
              </div>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelector('tallas')}
                disabled={isSaving}
              >
                <Plus size={14} strokeWidth={2} aria-hidden="true" />
                Agregar tallas
              </button>
            </div>

            {fields.length === 0 ? (
              <p className="variantes-empty">
                Agrega al menos una talla con su precio para guardar el producto.
              </p>
            ) : (
              <div className="variantes-table">
                <div className="variantes-table__head" aria-hidden="true">
                  <span>Talla</span>
                  <span>Precio (CLP)</span>
                  <span>Stock</span>
                  <span />
                </div>

                {fields.map((field, index) => {
                  const talla = tallaPorId.get(field.tallaId)
                  const tallaNombre = talla?.nombre ?? 'Talla no disponible'
                  const puedeQuitar = !field.varianteId || canDeleteVariantes
                  const hasError = invalidVarianteIndexes.has(index)

                  return (
                    <div
                      className={hasError ? 'variante-row has-error' : 'variante-row'}
                      key={field.id}
                    >
                      <span className="variante-row__talla">{tallaNombre}</span>

                      <label className="variante-field variante-field--precio">
                        <span className="variante-field__label">Precio (CLP)</span>

                        <input
                          className="input"
                          type="text"
                          inputMode="numeric"
                          placeholder="Ej: 10000"
                          aria-label={`Precio de la talla ${tallaNombre}`}
                          aria-invalid={hasError ? true : undefined}
                          disabled={isSaving}
                          {...register(`variantes.${index}.precio`, {
                            onChange: handleDigitsChange,
                            setValueAs: (value: string) => value.replace(/\D+/g, ''),
                          })}
                        />
                      </label>

                      <label className="variante-field variante-field--stock">
                        <span className="variante-field__label">Stock (opcional)</span>

                        <input
                          className="input"
                          type="text"
                          inputMode="numeric"
                          placeholder="Opcional"
                          aria-label={`Stock de la talla ${tallaNombre}`}
                          aria-invalid={hasError ? true : undefined}
                          disabled={isSaving}
                          {...register(`variantes.${index}.stock`, {
                            onChange: handleDigitsChange,
                            setValueAs: (value: string) => value.replace(/\D+/g, ''),
                          })}
                        />
                      </label>

                      {puedeQuitar ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon btn--sm variante-row__remove"
                          onClick={() => remove(index)}
                          disabled={isSaving}
                          aria-label={`Quitar la talla ${tallaNombre}`}
                          title="Quitar talla"
                        >
                          <X size={15} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      ) : (
                        <span
                          className="variante-row__locked"
                          title="Solo un administrador puede quitar una talla existente"
                        >
                          <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span className="visually-hidden">
                            Solo un administrador puede quitar la talla {tallaNombre}
                          </span>
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {variantesError && (
              <p className="field__error" id="producto-variantes-error">
                {variantesError}
              </p>
            )}
          </section>
        </form>
      </Modal>

      {selector === 'tipo' && (
        <ProductoSelectModal
          title="Seleccionar tipo de prenda"
          searchAriaLabel="Buscar tipo de prenda por nombre"
          searchPlaceholder="Buscar tipo de prenda"
          emptyMessage="Todavía no hay tipos de prenda en el catálogo."
          clearLabel="Quitar tipo de prenda"
          items={tiposPrenda.map((tipo) => ({
            id: tipo.id,
            nombre: tipo.nombre,
            detalle: tipo.medidas.length > 0 ? tipo.medidas.join(' · ') : undefined,
          }))}
          selectedId={tipoPrendaId || null}
          isLoading={isLoadingCatalogs}
          errorMessage={catalogError}
          onRetry={onRetryCatalogs}
          onSelect={(id) => {
            setValue('tipoPrendaId', id ?? '', { shouldDirty: true })
            setSelector(null)
          }}
          onClose={() => setSelector(null)}
        />
      )}

      {selector === 'empresa' && (
        <ProductoSelectModal
          title="Seleccionar empresa o colegio"
          searchAriaLabel="Buscar empresa por nombre"
          searchPlaceholder="Buscar empresa"
          emptyMessage="Todavía no hay empresas en el catálogo."
          clearLabel="Quitar empresa"
          items={empresas.map((empresa) => ({ id: empresa.id, nombre: empresa.nombre }))}
          selectedId={empresaId || null}
          isLoading={isLoadingCatalogs}
          errorMessage={catalogError}
          onRetry={onRetryCatalogs}
          onSelect={(id) => {
            setValue('empresaId', id ?? '', { shouldDirty: true })
            setSelector(null)
          }}
          onClose={() => setSelector(null)}
        />
      )}

      {selector === 'tallas' && (
        <TallasSelectModal
          tallas={tallas}
          ocupadas={tallasOcupadas}
          isLoading={isLoadingCatalogs}
          errorMessage={catalogError}
          onRetry={onRetryCatalogs}
          onConfirm={handleConfirmarTallas}
          onClose={() => setSelector(null)}
        />
      )}
    </>
  )
}
