// PRISMAR SUITE · Edge Function admin-users
// -----------------------------------------------------------------------------
// Única vía de administración de cuentas desde la aplicación.
//
// Requiere JWT válido y rol `admin` en public.users. La clave privilegiada
// (SUPABASE_SERVICE_ROLE_KEY) solo existe en este entorno servidor; nunca se
// expone en variables VITE_*, en el navegador ni en el repositorio.
//
// Acciones: list | create | update | delete.

import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

import { AdminUsersError, corsHeaders, errorResponse, jsonResponse } from './http.ts'
import { createUser, deleteUser, listUsers, updateUser } from './operations.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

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
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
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

    // Cliente con la identidad del solicitante: valida el JWT y respeta RLS.
    const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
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
    const { data: callerProfile, error: profileError } = await callerClient
      .from('users')
      .select('id, role')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) {
      throw new AdminUsersError(
        403,
        'profile_unavailable',
        'No se pudo verificar tu perfil de usuario.',
      )
    }

    if (!callerProfile || callerProfile.role !== 'admin') {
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

    // El cliente privilegiado solo se usa después de autorizar al solicitante y
    // únicamente para las operaciones administrativas indispensables.
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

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
