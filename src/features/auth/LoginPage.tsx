import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { PasswordInput } from '../../components/PasswordInput'
import { DressIcon } from '../../components/DressIcon'
import { SiteFooter } from '../../components/SiteFooter'
import { createZodResolver } from '../../lib/zod-resolver'
import { useAuth } from './auth-context'

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico.')
    .email('Ingresa un correo electrónico válido.'),
  password: z.string().min(1, 'Ingresa tu contraseña.'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const { signIn } = useAuth()
  const [authError, setAuthError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: createZodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setAuthError(null)

    const { error } = await signIn(values.email, values.password)

    if (error) {
      setAuthError(error)
    }
  })

  const emailError = errors.email?.message
  const passwordError = errors.password?.message

  return (
    <div className="login login--with-footer">
      <main className="login__content">
        <section className="login__card">
          <DressIcon size={40} strokeWidth={1.2} className="login__brand-icon" />
          <p className="login__brand">Prismar Suite </p>
          <p className="field__label">de Prismar Confecciones</p>

          <h1 className="login__title">Iniciar sesión</h1>

          <form className="login__form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="login-email">
                Correo electrónico
              </label>

              <input
                id="login-email"
                className="input"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? 'login-email-error' : undefined}
                disabled={isSubmitting}
                {...register('email')}
              />

              {emailError && (
                <p className="field__error" id="login-email-error">
                  {emailError}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="login-password">
                Contraseña
              </label>

              <PasswordInput
                id="login-password"
                className="input"
                autoComplete="current-password"
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? 'login-password-error' : undefined}
                disabled={isSubmitting}
                {...register('password')}
              />

              {passwordError && (
                <p className="field__error" id="login-password-error">
                  {passwordError}
                </p>
              )}
            </div>

            {authError && (
              <p className="login__error" role="alert">
                {authError}
              </p>
            )}

            <button className="btn btn--primary login__submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Iniciando sesión…' : 'Iniciar sesión'}
            </button>
          </form>
        </section>
      </main>

      <SiteFooter className="login__footer" />
    </div>
  )
}
