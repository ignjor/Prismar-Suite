// Respuestas HTTP y errores controlados de la Edge Function admin-users.

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** Error con estado y mensaje seguros para el cliente. Nunca contiene detalles internos. */
export class AdminUsersError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'AdminUsersError'
    this.status = status
    this.code = code
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AdminUsersError) {
    return jsonResponse({ error: { code: error.code, message: error.message } }, error.status)
  }

  // No se registran mensajes ni datos del usuario: podrían contener correos,
  // detalles de PostgreSQL o información de cuentas.
  console.error(
    'admin-users: error no controlado',
    error instanceof Error ? error.name : typeof error,
  )

  return jsonResponse(
    {
      error: {
        code: 'unexpected_error',
        message: 'No se pudo completar la operación. Inténtalo nuevamente.',
      },
    },
    500,
  )
}

/** Traduce errores de Supabase Auth a mensajes controlados en español. */
export function mapAuthError(error: {
  code?: string
  status?: number
} | null): AdminUsersError {
  const code = error?.code ?? ''

  if (code === 'email_exists' || code === 'user_already_exists') {
    return new AdminUsersError(
      409,
      'email_taken',
      'Ya existe una cuenta con ese correo electrónico.',
    )
  }

  if (code === 'user_not_found') {
    return new AdminUsersError(404, 'user_not_found', 'El usuario ya no existe.')
  }

  if (code === 'weak_password') {
    return new AdminUsersError(
      422,
      'weak_password',
      'La contraseña no cumple los requisitos mínimos de seguridad.',
    )
  }

  if (error?.status === 400 || error?.status === 422) {
    return new AdminUsersError(
      422,
      'invalid_auth_data',
      'Los datos de la cuenta no son válidos.',
    )
  }

  return new AdminUsersError(
    500,
    'auth_error',
    'No se pudo completar la operación en Supabase Auth.',
  )
}
