import { useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import type { CuentaBancaria } from '../cuentas-bancarias/cuentas-bancarias-api'
import { getSantiagoToday } from '../pedidos/pedido-utils'
import {
  GASTO_MOTIVO_MAX,
  gastoFormSchema,
  type GastoFormValues,
  type GastoInput,
} from './gasto-schema'
import type { GastoMesDashboard } from './gastos-api'

type GastoFormModalProps = {
  /** `null` registra un gasto nuevo; un gasto abre la edición. */
  gasto: GastoMesDashboard | null
  cuentas: CuentaBancaria[]
  cuentasError?: boolean
  /** Deshabilita el formulario y bloquea el cierre mientras se guarda. */
  isBusy?: boolean
  onClose: () => void
  onSave: (input: GastoInput) => void
}

export function GastoFormModal({
  gasto,
  cuentas,
  cuentasError = false,
  isBusy = false,
  onClose,
  onSave,
}: GastoFormModalProps) {
  const isEditing = gasto !== null

  // Cuentas activas en el orden persistido. Si el gasto editado usa una cuenta
  // que hoy está inactiva, se conserva como opción seleccionada.
  const opciones = useMemo(
    () =>
      cuentas.filter(
        (cuenta) => cuenta.activo || (gasto !== null && cuenta.id === gasto.cuentaBancariaId),
      ),
    [cuentas, gasto],
  )

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<GastoFormValues>({
    resolver: createZodResolver(gastoFormSchema),
    defaultValues: {
      cuentaBancariaId: gasto?.cuentaBancariaId ?? '',
      monto: gasto ? String(gasto.monto) : '',
      fechaCargo: gasto?.fechaCargo ?? getSantiagoToday(),
      motivo: gasto?.motivo ?? '',
    },
  })

  const submitForm = (values: GastoFormValues) => {
    if (isBusy) return

    onSave({
      cuentaBancariaId: values.cuentaBancariaId === '' ? null : values.cuentaBancariaId,
      monto: Number(values.monto),
      fechaCargo: values.fechaCargo,
      motivo: values.motivo.trim(),
    })
  }

  const cuentaError = errors.cuentaBancariaId?.message
  const cuentaMensaje =
    cuentaError ??
    (cuentasError
      ? 'No se pudieron cargar las cuentas. Puedes guardar el gasto sin cuenta asignada.'
      : null)
  const montoError = errors.monto?.message
  const fechaError = errors.fechaCargo?.message
  const motivoError = errors.motivo?.message

  return (
    <Modal
      title={gasto ? 'Editar gasto' : 'Nuevo gasto'}
      isBusy={isBusy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isBusy}
          >
            Cancelar
          </button>

          <button type="submit" form="gasto-form" className="btn btn--primary" disabled={isBusy}>
            {isBusy ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Agregar gasto'}
          </button>
        </>
      }
    >
      <form id="gasto-form" className="form" onSubmit={handleSubmit(submitForm)} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="gasto-cuenta">
            Cuenta bancaria (opcional)
          </label>

          <select
            id="gasto-cuenta"
            className="select"
            data-autofocus
            disabled={isBusy}
            aria-invalid={cuentaError ? true : undefined}
            aria-describedby={cuentaMensaje ? 'gasto-cuenta-error' : undefined}
            {...register('cuentaBancariaId')}
          >
            <option value="">Sin cuenta asignada</option>
            {opciones.map((cuenta) => (
              <option key={cuenta.id} value={cuenta.id}>
                {cuenta.activo ? cuenta.nombre : `${cuenta.nombre} (inactiva)`}
              </option>
            ))}
          </select>

          {cuentaMensaje && (
            <p className="field__error" id="gasto-cuenta-error">
              {cuentaMensaje}
            </p>
          )}
        </div>

        <div className="form__grid">
          <div className="field">
            <label className="field__label" htmlFor="gasto-monto">
              Monto del cargo (CLP) <span className="field__required">*</span>
            </label>

            <input
              id="gasto-monto"
              className="input"
              type="text"
              inputMode="numeric"
              placeholder="Ej: 20000"
              disabled={isBusy}
              autoComplete="off"
              aria-required="true"
              aria-invalid={montoError ? true : undefined}
              aria-describedby={montoError ? 'gasto-monto-error' : undefined}
              {...register('monto', {
                onChange: (event) => {
                  const input = event.target as HTMLInputElement
                  const digits = input.value.replace(/\D+/g, '')

                  if (input.value !== digits) {
                    const caret = Math.min(input.selectionStart ?? digits.length, digits.length)
                    input.value = digits
                    input.setSelectionRange(caret, caret)
                  }

                  setValue('monto', digits, { shouldDirty: true })
                },
                setValueAs: (value: string) => value.replace(/\D+/g, ''),
              })}
            />

            {montoError && (
              <p className="field__error" id="gasto-monto-error">
                {montoError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="gasto-fecha">
              Fecha del cargo <span className="field__required">*</span>
            </label>

            <input
              id="gasto-fecha"
              className="input"
              type="date"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={fechaError ? true : undefined}
              aria-describedby={fechaError ? 'gasto-fecha-error' : undefined}
              {...register('fechaCargo')}
            />

            {fechaError && (
              <p className="field__error" id="gasto-fecha-error">
                {fechaError}
              </p>
            )}
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="gasto-motivo">
            Motivo <span className="field__required">*</span>
          </label>

          <input
            id="gasto-motivo"
            className="input"
            type="text"
            placeholder="Ej: Insumos, arriendo, transporte"
            maxLength={GASTO_MOTIVO_MAX}
            disabled={isBusy}
            autoComplete="off"
            aria-required="true"
            aria-invalid={motivoError ? true : undefined}
            aria-describedby={motivoError ? 'gasto-motivo-error' : undefined}
            {...register('motivo')}
          />

          {motivoError && (
            <p className="field__error" id="gasto-motivo-error">
              {motivoError}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}

