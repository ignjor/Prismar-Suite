import { type ChangeEvent, type FocusEvent } from 'react'
import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { createZodResolver } from '../../lib/zod-resolver'
import {
  CUENTA_BANCARIA_CORREO_MAX_LENGTH,
  CUENTA_BANCARIA_NOMBRE_MAX_LENGTH,
  CUENTA_BANCARIA_NUMERO_MAX_LENGTH,
  CUENTA_BANCARIA_RUT_MAX_LENGTH,
  CUENTA_BANCARIA_TITULAR_MAX_LENGTH,
  cuentaBancariaSchema,
  type CuentaBancariaFormValues,
} from './cuenta-bancaria-schema'
import type { CuentaBancaria, CuentaBancariaInput } from './cuentas-bancarias-api'
import {
  BANCOS_CHILE,
  TIPOS_CUENTA,
  isBancoChile,
  isTipoCuenta,
  type BancoChile,
  type TipoCuenta,
} from './cuentas-bancarias-options'

type CuentaBancariaFormModalProps = {
  /** `null` crea una cuenta; un registro abre el modo edición. */
  cuenta: CuentaBancaria | null
  isSaving: boolean
  onClose: () => void
  onSave: (input: CuentaBancariaInput) => void
}

export function CuentaBancariaFormModal({
  cuenta,
  isSaving,
  onClose,
  onSave,
}: CuentaBancariaFormModalProps) {
  const isEditing = cuenta !== null
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CuentaBancariaFormValues>({
    resolver: createZodResolver(cuentaBancariaSchema),
    defaultValues: {
      nombre: cuenta?.nombre ?? '',
      banco: cuenta?.banco ?? '',
      tipoCuenta: cuenta?.tipoCuenta ?? '',
      numeroCuenta: cuenta?.numeroCuenta ?? '',
      rutTitular: cuenta?.rutTitular ?? '',
      nombreTitular: cuenta?.nombreTitular ?? '',
      correo: cuenta?.correo ?? '',
      activo: cuenta?.activo ?? true,
    },
  })

  // Igual que Tallas/Empresas: el nombre se normaliza a MAYÚSCULAS mientras se
  // escribe y también en Zod y PostgreSQL.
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

  const submitForm = (values: CuentaBancariaFormValues) => {
    if (!isBancoChile(values.banco) || !isTipoCuenta(values.tipoCuenta)) return

    onSave({
      nombre: values.nombre,
      banco: values.banco as BancoChile,
      tipoCuenta: values.tipoCuenta as TipoCuenta,
      numeroCuenta: values.numeroCuenta,
      rutTitular: values.rutTitular,
      nombreTitular: values.nombreTitular,
      correo: values.correo,
      // Una cuenta nueva siempre comienza activa; el campo solo se edita al editar.
      activo: cuenta ? values.activo : true,
    })
  }

  const nombreError = errors.nombre?.message
  const bancoError = errors.banco?.message
  const tipoCuentaError = errors.tipoCuenta?.message
  const numeroCuentaError = errors.numeroCuenta?.message
  const rutTitularError = errors.rutTitular?.message
  const nombreTitularError = errors.nombreTitular?.message
  const correoError = errors.correo?.message

  return (
    <Modal
      title={cuenta ? 'Editar cuenta bancaria' : 'Nueva cuenta bancaria'}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>

          <button
            type="submit"
            form="cuenta-bancaria-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="cuenta-bancaria-form"
        className="form"
        onSubmit={handleSubmit(submitForm)}
        noValidate
      >
        <div className="form__grid">
          <div className="field form__col-2">
            <label className="field__label" htmlFor="cuenta-nombre">
              Nombre <span className="field__required">*</span>
            </label>

            <input
              id="cuenta-nombre"
              className="input"
              type="text"
              data-autofocus
              placeholder="Ej: CUENTA CORRIENTE EMPRESA"
              autoComplete="off"
              maxLength={CUENTA_BANCARIA_NOMBRE_MAX_LENGTH}
              aria-required="true"
              aria-invalid={nombreError ? true : undefined}
              aria-describedby={nombreError ? 'cuenta-nombre-error' : undefined}
              disabled={isSaving}
              {...register('nombre', {
                onChange: handleNombreChange,
                onBlur: handleNombreBlur,
              })}
            />

            {nombreError && (
              <p className="field__error" id="cuenta-nombre-error">
                {nombreError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cuenta-banco">
              Banco <span className="field__required">*</span>
            </label>

            <select
              id="cuenta-banco"
              className="select"
              aria-required="true"
              aria-invalid={bancoError ? true : undefined}
              aria-describedby={bancoError ? 'cuenta-banco-error' : undefined}
              disabled={isSaving}
              {...register('banco')}
            >
              <option value="">Selecciona un banco</option>
              {BANCOS_CHILE.map((banco) => (
                <option key={banco} value={banco}>
                  {banco}
                </option>
              ))}
            </select>

            {bancoError && (
              <p className="field__error" id="cuenta-banco-error">
                {bancoError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cuenta-tipo">
              Tipo de cuenta <span className="field__required">*</span>
            </label>

            <select
              id="cuenta-tipo"
              className="select"
              aria-required="true"
              aria-invalid={tipoCuentaError ? true : undefined}
              aria-describedby={tipoCuentaError ? 'cuenta-tipo-error' : undefined}
              disabled={isSaving}
              {...register('tipoCuenta')}
            >
              <option value="">Selecciona un tipo de cuenta</option>
              {TIPOS_CUENTA.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>

            {tipoCuentaError && (
              <p className="field__error" id="cuenta-tipo-error">
                {tipoCuentaError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cuenta-numero">
              Número de cuenta <span className="field__required">*</span>
            </label>

            <input
              id="cuenta-numero"
              className="input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={CUENTA_BANCARIA_NUMERO_MAX_LENGTH}
              aria-required="true"
              aria-invalid={numeroCuentaError ? true : undefined}
              aria-describedby={numeroCuentaError ? 'cuenta-numero-error' : undefined}
              disabled={isSaving}
              {...register('numeroCuenta')}
            />

            {numeroCuentaError && (
              <p className="field__error" id="cuenta-numero-error">
                {numeroCuentaError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cuenta-rut">
              RUT del titular <span className="field__required">*</span>
            </label>

            <input
              id="cuenta-rut"
              className="input"
              type="text"
              autoComplete="off"
              placeholder="Ej: 12.345.678-9"
              maxLength={CUENTA_BANCARIA_RUT_MAX_LENGTH}
              aria-required="true"
              aria-invalid={rutTitularError ? true : undefined}
              aria-describedby={rutTitularError ? 'cuenta-rut-error' : undefined}
              disabled={isSaving}
              {...register('rutTitular')}
            />

            {rutTitularError && (
              <p className="field__error" id="cuenta-rut-error">
                {rutTitularError}
              </p>
            )}
          </div>

          <div className="field form__col-2">
            <label className="field__label" htmlFor="cuenta-titular">
              Nombre del titular <span className="field__required">*</span>
            </label>

            <input
              id="cuenta-titular"
              className="input"
              type="text"
              autoComplete="off"
              maxLength={CUENTA_BANCARIA_TITULAR_MAX_LENGTH}
              aria-required="true"
              aria-invalid={nombreTitularError ? true : undefined}
              aria-describedby={nombreTitularError ? 'cuenta-titular-error' : undefined}
              disabled={isSaving}
              {...register('nombreTitular')}
            />

            {nombreTitularError && (
              <p className="field__error" id="cuenta-titular-error">
                {nombreTitularError}
              </p>
            )}
          </div>

          <div className="field form__col-2">
            <label className="field__label" htmlFor="cuenta-correo">
              Correo (opcional)
            </label>

            <input
              id="cuenta-correo"
              className="input"
              type="email"
              autoComplete="off"
              maxLength={CUENTA_BANCARIA_CORREO_MAX_LENGTH}
              aria-invalid={correoError ? true : undefined}
              aria-describedby={correoError ? 'cuenta-correo-error' : undefined}
              disabled={isSaving}
              {...register('correo')}
            />

            {correoError && (
              <p className="field__error" id="cuenta-correo-error">
                {correoError}
              </p>
            )}
          </div>
        </div>

        <div className="field">
          <label className="cuenta-activa">
            <input type="checkbox" disabled={isSaving || !isEditing} {...register('activo')} />
            <span>Cuenta activa</span>
          </label>

          <p className="field__hint">
            {isEditing
              ? 'Una cuenta inactiva no puede seleccionarse para pagos nuevos, pero conserva su historial.'
              : 'Las cuentas nuevas siempre comienzan activas.'}
          </p>
        </div>
      </form>
    </Modal>
  )
}
