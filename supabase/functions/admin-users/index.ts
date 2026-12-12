// PRISMAR SUITE · Edge Function admin-users
// -----------------------------------------------------------------------------
// Única vía de administración de cuentas desde la aplicación.
//
// Requiere JWT válido y rol `admin` en public.users. La clave secreta del
// servidor (SUPABASE_SECRET_KEYS o SUPABASE_SERVICE_ROLE_KEY) solo existe en
// este entorno; nunca se expone en variables VITE_*, en el navegador ni en el
// repositorio.
//
// Acciones: list | create | update | delete.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

import { AdminUsersError, corsHeaders, errorResponse, jsonResponse } from './http.ts'
import { createUser, deleteUser, listUsers, updateUser } from './operations.ts'

/** Lee una variable de entorno y descarta los valores vacíos. */
function readEnv(name: string): string | undefined {
  const value = Deno.env.get(name)?.trim()

  return value ? value : undefined
}

/**
 * Extrae la clave `default` de un secret JSON de Supabase
 * (`SUPABASE_PUBLISHABLE_KEYS`/`SUPABASE_SECRET_KEYS`). Un valor que no sea JSON
 * o que no tenga `default` se ignora para usar la alternativa legacy.
 */
function readDefaultKey(name: string): string | undefined {
  const rawValue = readEnv(name)

  if (!rawValue) return undefined

  try {
    const parsed: unknown = JSON.parse(rawValue)

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const defaultValue = (parsed as Record<string, unknown>).default

      if (typeof defaultValue === 'string' && defaultValue.trim()) {
        return defaultValue.trim()
      }
    }
  } catch {
    // El valor no se registra: solo se ignora y se prueba la alternativa legacy.
  }

  return undefined
}

const SUPABASE_URL = readEnv('SUPABASE_URL')

/** Clave publicable: valida el JWT del solicitante. */
const PUBLISHABLE_KEY =
  readDefaultKey('SUPABASE_PUBLISHABLE_KEYS') ??
  readEnv('SUPABASE_ANON_KEY') ??
  readEnv('SUPABASE_PUBLISHABLE_KEY')

/**
 * Clave secreta: solo en servidor, para leer el rol del solicitante y ejecutar
 * las operaciones administrativas. Nunca se resuelve desde una clave pública.
 */
const SECRET_KEY =
  readDefaultKey('SUPABASE_SECRET_KEYS') ?? readEnv('SUPABASE_SERVICE_ROLE_KEY')

/** Las claves nuevas de Supabase (`sb_secret_...`) no son JWT; las legacy sí. */
function isJwtKey(key: string): boolean {
  return key.startsWith('eyJ') && key.split('.').length === 3
}

/**
 * Cliente administrativo con la clave secreta del servidor.
 *
 * Supabase-JS envía la clave del cliente también como `Authorization: Bearer`
 * cuando no hay sesión. Una clave nueva no es un JWT: si llega en ese header,
 * PostgREST no autentica al llamante y ejecuta la consulta con el rol anónimo,
 * que no tiene privilegios sobre public.users (error 42501). Por eso la clave
 * secreta viaja solo en `apikey` cuando no es un JWT.
 */
function createAdminClient(baseUrl: string, secretKey: string): SupabaseClient {
  const secretBearer = `Bearer ${secretKey}`
  const omitSecretBearer = !isJwtKey(secretKey)

  return createClient(baseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        if (!omitSecretBearer) return fetch(input, init)

        const headers = new Headers(init?.headers)

        if (headers.get('Authorization') === secretBearer) {
          headers.delete('Authorization')
        }

        return fetch(input, { ...init, headers })
      },
    },
  })
}

const ALLOWED_ACTIONS = new Set(['list', 'create', 'update', 'delete'])

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return errorResponse(
      new AdminUsersError(405, 'method_not_allowed', 'Método no permitido.'),
    )
  }

  try {
    if (!SUPABASE_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
      // Solo el estado de cada variable: nunca sus valores.
      console.error(
        'admin-users: configuración del servidor incompleta',
        `url=${SUPABASE_URL ? 'ok' : 'missing'}`,
        `publishable=${PUBLISHABLE_KEY ? 'ok' : 'missing'}`,
        `secret=${SECRET_KEY ? 'ok' : 'missing'}`,
      )

      throw new AdminUsersError(
        500,
        'misconfigured',
        'La función administrativa no está configurada correctamente.',
      )
    }

    if (SECRET_KEY === PUBLISHABLE_KEY) {
      // Nunca se registran valores: solo la coincidencia, que indica un error de
      // configuración (la clave administrativa no puede ser la pública).
      console.error('admin-users: la clave secreta coincide con la publicable')

      throw new AdminUsersError(
        500,
        'misconfigured',
        'La función administrativa no está configurada correctamente.',
      )
    }

    const authorization = request.headers.get('Authorization') ?? ''
    const accessToken = authorization.replace(/^Bearer\s+/i, '').trim()

    if (!/^Bearer\s+/i.test(authorization) || !accessToken) {
      throw new AdminUsersError(401, 'unauthenticated', 'Debes iniciar sesión.')
    }

    // Cliente con la identidad del solicitante: solo valida el JWT.
    const callerClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const {
      data: { user },
      error: userError,
    } = await callerClient.auth.getUser(accessToken)

    if (userError || !user) {
      throw new AdminUsersError(401, 'unauthenticated', 'Debes iniciar sesión.')
    }

    // El rol se lee de public.users (fuente de verdad), nunca de user_metadata.
    // Se consulta con el cliente privilegiado porque el UUID ya fue validado por
    // auth.getUser(): así la autorización no depende de RLS y un desajuste de
    // políticas en el proyecto remoto no convierte a un Admin válido en un 403.
    // El filtro es exclusivamente el UUID del JWT; nada del frontend interviene.
    const adminClient = createAdminClient(SUPABASE_URL, SECRET_KEY)

    const { data: callerProfile, error: profileError } = await adminClient
      .from('users')
      .select('id, role')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) {
      // Solo el código de PostgreSQL y el tipo de clave: nunca valores ni datos.
      console.error(
        'admin-users: no se pudo leer el perfil del solicitante',
        profileError.code ?? 'unknown',
        `secretKey=${isJwtKey(SECRET_KEY) ? 'legacy' : 'new'}`,
      )

      throw new AdminUsersError(
        403,
        'profile_unavailable',
        'No se pudo verificar tu perfil de usuario.',
      )
    }

    if (!callerProfile) {
      console.error('admin-users: el solicitante no tiene perfil en public.users')

      throw new AdminUsersError(
        403,
        'profile_missing',
        'Tu cuenta no tiene un perfil de usuario asignado.',
      )
    }

    if (callerProfile.role !== 'admin') {
      console.error(
        'admin-users: el solicitante no es administrador',
        `role=${callerProfile.role}`,
      )

      throw new AdminUsersError(
        403,
        'forbidden',
        'No tienes permisos para administrar usuarios.',
      )
    }

    let body: unknown

    try {
      body = await request.json()
    } catch {
      throw new AdminUsersError(400, 'invalid_body', 'La solicitud no es válida.')
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AdminUsersError(400, 'invalid_body', 'La solicitud no es válida.')
    }

    const { action, ...payload } = body as Record<string, unknown>

    if (typeof action !== 'string' || !ALLOWED_ACTIONS.has(action)) {
      throw new AdminUsersError(
        400,
        'invalid_action',
        'La operación solicitada no es válida.',
      )
    }

    switch (action) {
      case 'list':
        return jsonResponse(await listUsers(adminClient, payload))

      case 'create':
        return jsonResponse(await createUser(adminClient, payload), 201)

      case 'update':
        return jsonResponse(await updateUser(adminClient, user.id, payload))

      case 'delete':
        return jsonResponse(await deleteUser(adminClient, user.id, payload))

      default:
        throw new AdminUsersError(
          400,
          'invalid_action',
          'La operación solicitada no es válida.',
        )
    }
  } catch (error) {
    return errorResponse(error)
  }
})
