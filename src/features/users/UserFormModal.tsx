import { useForm } from 'react-hook-form'

import { Modal } from '../../components/Modal'
import { PasswordInput } from '../../components/PasswordInput'
import { createZodResolver } from '../../lib/zod-resolver'
import { APP_ROLES, ROLE_LABELS } from '../auth/roles'
import type { AdminUser } from './users-api'
import {
  USER_EMAIL_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
  USER_PASSWORD_MAX_LENGTH,
  createUserSchema,
  editUserSchema,
  type UserFormValues,
} from './users-schema'

type UserFormModalProps = {
  /** `null` crea un usuario; un registro abre el modo edición. */
  user: AdminUser | null
  isCurrentUser: boolean
  isSaving: boolean
  onClose: () => void
  onSave: (values: UserFormValues) => void
}

export function UserFormModal({
  user,
  isCurrentUser,
  isSaving,
  onClose,
  onSave,
}: UserFormModalProps) {
  const isEditing = user !== null

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UserFormValues>({
    resolver: isEditing ? createZodResolver(editUserSchema) : createZodResolver(createUserSchema),
    defaultValues: {
      nombre: user?.nombre ?? '',
      apellido: user?.apellido ?? '',
      email: user?.email ?? '',
      password: '',
      role: user?.role ?? 'user',
    },
  })

  const nombreError = errors.nombre?.message
  const apellidoError = errors.apellido?.message
  const emailError = errors.email?.message
  const passwordError = errors.password?.message

  return (
    <Modal
      title={isEditing ? 'Editar usuario' : 'Nuevo usuario'}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>

          <button
            type="submit"
            form="user-form"
            className="btn btn--primary"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Crear usuario'}
          </button>
        </>
      }
    >
      <form
        id="user-form"
        className="form"
        onSubmit={handleSubmit((values) =>
          onSave({
            ...values,
            // El rol propio no se edita: se conserva el actual.
            role: isCurrentUser && user ? user.role : values.role,
          }),
        )}
        noValidate
      >
        <div className="form__grid">
          <div className="field">
            <label className="field__label" htmlFor="user-nombre">
              Nombre <span className="field__required">*</span>
            </label>

            <input
              id="user-nombre"
              className="input"
              type="text"
              data-autofocus
              autoComplete="given-name"
              maxLength={USER_NAME_MAX_LENGTH}
              aria-required="true"
              aria-invalid={nombreError ? true : undefined}
              aria-describedby={nombreError ? 'user-nombre-error' : undefined}
              disabled={isSaving}
              {...register('nombre')}
            />

            {nombreError && (
              <p className="field__error" id="user-nombre-error">
                {nombreError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="user-apellido">
              Apellido <span className="field__required">*</span>
            </label>

            <input
              id="user-apellido"
              className="input"
              type="text"
              autoComplete="family-name"
              maxLength={USER_NAME_MAX_LENGTH}
              aria-required="true"
              aria-invalid={apellidoError ? true : undefined}
              aria-describedby={apellidoError ? 'user-apellido-error' : undefined}
              disabled={isSaving}
              {...register('apellido')}
            />

            {apellidoError && (
              <p className="field__error" id="user-apellido-error">
                {apellidoError}
              </p>
            )}
          </div>

          <div className="field form__col-2">
            <label className="field__label" htmlFor="user-email">
              Correo electrónico <span className="field__required">*</span>
            </label>

            <input
              id="user-email"
              className="input"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={USER_EMAIL_MAX_LENGTH}
              aria-required="true"
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'user-email-error' : undefined}
              disabled={isSaving}
              {...register('email')}
            />

            {emailError && (
              <p className="field__error" id="user-email-error">
                {emailError}
              </p>
            )}
          </div>

          <div className="field form__col-2">
            <label className="field__label" htmlFor="user-password">
              {isEditing ? 'Nueva contraseña' : 'Contraseña inicial'}{' '}
              {!isEditing && <span className="field__required">*</span>}
            </label>

            <PasswordInput
              id="user-password"
              className="input"
              autoComplete="new-password"
              maxLength={USER_PASSWORD_MAX_LENGTH}
              aria-required={!isEditing}
              aria-invalid={passwordError ? true : undefined}
              aria-describedby={
                passwordError ? 'user-password-error' : isEditing ? 'user-password-hint' : undefined
              }
              disabled={isSaving}
              {...register('password')}
            />

            {passwordError && (
              <p className="field__error" id="user-password-error">
                {passwordError}
              </p>
            )}

            {isEditing && !passwordError && (
              <p className="field__hint" id="user-password-hint">
                Déjalo vacío para conservar la contraseña actual.
              </p>
            )}
          </div>

          <div className="field form__col-2">
            {isCurrentUser && user ? (
              <>
                <p className="field__label">Rol</p>
                <div className="input-static">{ROLE_LABELS[user.role]}</div>
                <p className="field__hint">No puedes cambiar tu propio rol.</p>
              </>
            ) : (
              <>
                <label className="field__label" htmlFor="user-role">
                  Rol <span className="field__required">*</span>
                </label>

                <select
                  id="user-role"
                  className="select"
                  aria-required="true"
                  disabled={isSaving}
                  {...register('role')}
                >
                  {APP_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
      </form>
    </Modal>
  )
}
