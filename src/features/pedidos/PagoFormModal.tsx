import { useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { formatCLP } from '../../lib/currency'
import { createZodResolver } from '../../lib/zod-resolver'
import type { CuentaBancaria } from '../cuentas-bancarias/cuentas-bancarias-api'
import { pagoFormSchema, type PagoFormValues } from './pago-schema'
import { getSantiagoToday } from './pedido-utils'

type PagoEditando = {
  key: string
  cuentaBancariaId: string
  monto: number
  fechaPago: string
}

type PagoFormModalProps = {
  /** `null` crea un pago nuevo; un registro abre la edición. */
  pago: PagoEditando | null
  cuentas: CuentaBancaria[]
  /** Monto máximo permitido según el saldo pendiente. */
  montoMax: number
  /** Deshabilita el formulario y bloquea el cierre mientras se guarda. */
  isBusy?: boolean
  onClose: () => void
  onSave: (values: { cuentaBancariaId: string; monto: number; fechaPago: string }) => void
}

export function PagoFormModal({
  pago,
  cuentas,
  montoMax,
  isBusy = false,
  onClose,
  onSave,
}: PagoFormModalProps) {
  const isEditing = pago !== null

  // Cuentas activas en el orden persistido. Si el pago editado usa una cuenta
  // que hoy está inactiva, se conserva como opción seleccionada.
  const opciones = useMemo(
    () =>
      cuentas.filter(
        (cuenta) => cuenta.activo || (pago !== null && cuenta.id === pago.cuentaBancariaId),
      ),
    [cuentas, pago],
  )

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<PagoFormValues>({
    resolver: createZodResolver(pagoFormSchema),
    defaultValues: {
      cuentaBancariaId: pago?.cuentaBancariaId ?? '',
      monto: pago ? String(pago.monto) : '',
      fechaPago: pago?.fechaPago ?? getSantiagoToday(),
    },
  })

  const submitForm = (values: PagoFormValues) => {
    if (isBusy) return

    const monto = Number(values.monto.trim())

    if (monto > montoMax) {
      setError('monto', {
        type: 'custom',
        message: `El monto no puede superar el saldo disponible (${formatCLP(montoMax)}).`,
      })
      return
    }

    onSave({
      cuentaBancariaId: values.cuentaBancariaId,
      monto,
      fechaPago: values.fechaPago,
    })
  }

  const cuentaError = errors.cuentaBancariaId?.message
  const montoError = errors.monto?.message
  const fechaError = errors.fechaPago?.message

  return (
    <Modal
      title={pago ? 'Editar pago' : 'Nuevo pago'}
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

          <button type="submit" form="pago-form" className="btn btn--primary" disabled={isBusy}>
            {isBusy ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Agregar pago'}
          </button>
        </>
      }
    >
      <form id="pago-form" className="form" onSubmit={handleSubmit(submitForm)} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="pago-cuenta">
            Cuenta bancaria <span className="field__required">*</span>
          </label>

          <select
            id="pago-cuenta"
            className="select"
            data-autofocus
            disabled={isBusy}
            aria-required="true"
            aria-invalid={cuentaError ? true : undefined}
            aria-describedby={cuentaError ? 'pago-cuenta-error' : undefined}
            {...register('cuentaBancariaId')}
          >
            <option value="">Selecciona una cuenta bancaria</option>
            {opciones.map((cuenta) => (
              <option key={cuenta.id} value={cuenta.id}>
                {cuenta.activo ? cuenta.nombre : `${cuenta.nombre} (inactiva)`}
              </option>
            ))}
          </select>

          {cuentaError && (
            <p className="field__error" id="pago-cuenta-error">
              {cuentaError}
            </p>
          )}
        </div>

        <div className="form__grid">
          <div className="field">
            <label className="field__label" htmlFor="pago-monto">
              Monto del pago <span className="field__required">*</span>
            </label>

            <input
              id="pago-monto"
              className="input"
              type="text"
              inputMode="numeric"
              placeholder="Ej: 20000"
              disabled={isBusy}
              autoComplete="off"
              aria-required="true"
              aria-invalid={montoError ? true : undefined}
              aria-describedby={montoError ? 'pago-monto-error' : 'pago-monto-hint'}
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

            {montoError ? (
              <p className="field__error" id="pago-monto-error">
                {montoError}
              </p>
            ) : (
              <p className="field__hint" id="pago-monto-hint">
                Saldo disponible: {formatCLP(montoMax)}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="pago-fecha">
              Fecha del pago <span className="field__required">*</span>
            </label>

            <input
              id="pago-fecha"
              className="input"
              type="date"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={fechaError ? true : undefined}
              aria-describedby={fechaError ? 'pago-fecha-error' : undefined}
              {...register('fechaPago')}
            />

            {fechaError && (
              <p className="field__error" id="pago-fecha-error">
                {fechaError}
              </p>
            )}
          </div>
        </div>
      </form>
    </Modal>
  )
}
