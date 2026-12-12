// Pruebas de integración LOCALES de la Edge Function admin-users.
// Requiere el stack local y las variables del entorno local:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
// Uso (PowerShell):
//   npx supabase status -o env | ForEach-Object { if ($_ -match '^(SUPABASE_URL|ANON_KEY|SERVICE_ROLE_KEY)=') { ... } }
// No imprime tokens ni contraseñas. Se niega a ejecutarse contra un host remoto.

const URL_BASE = process.env.SUPABASE_URL ?? ''
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

let parsedUrl
try {
  parsedUrl = new URL(URL_BASE)
} catch {
  console.error('SUPABASE_URL no es válida.')
  process.exit(2)
}

const localHosts = new Set(['127.0.0.1', 'localhost', '::1'])
if (!localHosts.has(parsedUrl.hostname) || parsedUrl.port !== '54321') {
  console.error('Negado: SUPABASE_URL debe apuntar al stack local (127.0.0.1:54321).')
  process.exit(2)
}

if (!ANON_KEY || !SERVICE_KEY) {
  console.error('Faltan SUPABASE_ANON_KEY o SUPABASE_SERVICE_ROLE_KEY del entorno local.')
  process.exit(2)
}

const ADMIN_PASSWORD =
  process.env.PRISMAR_LOCAL_ADMIN_PASSWORD ?? `Rbac-${crypto.randomUUID()}!`
const NEW_PASSWORD = `Rbac-${crypto.randomUUID()}!`
const MANAGER_PASSWORD = `Rbac-${crypto.randomUUID()}!`
const USER_PASSWORD = `Rbac-${crypto.randomUUID()}!`
const TEMP_PASSWORD = `Rbac-${crypto.randomUUID()}!`

const ADMIN_EMAIL = 'rbac-local-admin@prismar.test'
const MANAGER_EMAIL = 'rbac-local-manager@prismar.test'
const USER_EMAIL = 'rbac-local-user@prismar.test'
const TEMP_EMAIL = 'rbac-local-temp@prismar.test'
const TEMP_UPDATED_EMAIL = 'rbac-local-temp-updated@prismar.test'
const TEMP_ADMIN_EMAIL = 'rbac-local-temp-admin@prismar.test'
const TEMP_PROFILE_EMAIL = 'rbac-local-temp-profile@prismar.test'

const results = []
const authUserIds = []

function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  [${detail}]`}`)
}

function errorDetail(response) {
  const code = response?.json?.error?.code ?? response?.json?.code ?? ''
  return `HTTP ${response?.status ?? '?'}${code ? ` ${code}` : ''}`
}

async function request(path, { method = 'GET', service = false, token, body, headers = {} } = {}) {
  const requestHeaders = {
    'Content-Type': 'application/json',
    apikey: service ? SERVICE_KEY : ANON_KEY,
    ...headers,
  }

  if (service) requestHeaders.Authorization = `Bearer ${SERVICE_KEY}`
  else if (token) requestHeaders.Authorization = `Bearer ${token}`

  const response = await fetch(`${URL_BASE}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const text = await response.text()
  let json = null

  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  return { status: response.status, json, text }
}

async function callAdminUsers(token, body) {
  return request('/functions/v1/admin-users', { method: 'POST', token, body })
}

async function signIn(email, password) {
  return request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  })
}

async function ensureAuthUser(email, password, track = true) {
  const created = await request('/auth/v1/admin/users', {
    method: 'POST',
    service: true,
    body: { email, password, email_confirm: true },
  })

  if (created.status === 200 || created.status === 201) {
    const id = created.json?.id ?? created.json?.user?.id
    if (!id) throw new Error(`Respuesta inesperada al crear ${email}`)
    if (track) authUserIds.push(id)
    return id
  }

  if (created.status === 422 && /already|exists|registered/i.test(created.text)) {
    const list = await request('/auth/v1/admin/users?page=1&per_page=1000', { service: true })
    const users = list.json?.users ?? []
    const found = users.find((user) => user.email?.toLowerCase() === email.toLowerCase())

    if (!found) throw new Error(`No se pudo localizar la cuenta existente ${email}`)

    const updated = await request(`/auth/v1/admin/users/${found.id}`, {
      method: 'PUT',
      service: true,
      body: { password, email_confirm: true },
    })

    if (![200, 201].includes(updated.status)) {
      throw new Error(`No se pudo actualizar la cuenta ${email}: ${updated.status}`)
    }

    if (track) authUserIds.push(found.id)
    return found.id
  }

  throw new Error(`No se pudo crear ${email}: ${created.status}`)
}

async function upsertProfile({ id, role, nombre, apellido, email }) {
  const response = await request('/rest/v1/users?on_conflict=id', {
    method: 'POST',
    service: true,
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: { id, role, nombre, apellido, email },
  })

  if (![200, 201].includes(response.status)) {
    throw new Error(`No se pudo crear el perfil ${email}: ${response.status}`)
  }

  return response
}

async function profileExists(id) {
  const response = await request(`/rest/v1/users?select=id&id=eq.${encodeURIComponent(id)}`, {
    service: true,
  })

  return Array.isArray(response.json) && response.json.length > 0
}

async function deleteProfile(id) {
  return request(`/rest/v1/users?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    service: true,
    headers: { Prefer: 'return=minimal' },
  })
}

async function deleteAuthUser(id) {
  return request(`/auth/v1/admin/users/${id}`, { method: 'DELETE', service: true })
}

async function cleanup() {
  for (const id of authUserIds.reverse()) {
    await deleteAuthUser(id).catch(() => undefined)
  }
}

async function main() {
  const adminId = await ensureAuthUser(ADMIN_EMAIL, ADMIN_PASSWORD, false)
  await upsertProfile({
    id: adminId,
    role: 'admin',
    nombre: 'Admin',
    apellido: 'Local',
    email: ADMIN_EMAIL,
  })

  const managerId = await ensureAuthUser(MANAGER_EMAIL, MANAGER_PASSWORD)
  await upsertProfile({
    id: managerId,
    role: 'manager',
    nombre: 'Manager',
    apellido: 'Local',
    email: MANAGER_EMAIL,
  })

  const userId = await ensureAuthUser(USER_EMAIL, USER_PASSWORD)
  await upsertProfile({
    id: userId,
    role: 'user',
    nombre: 'Usuario',
    apellido: 'Local',
    email: USER_EMAIL,
  })

  const adminLogin = await signIn(ADMIN_EMAIL, ADMIN_PASSWORD)
  const managerLogin = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD)
  const userLogin = await signIn(USER_EMAIL, USER_PASSWORD)

  const adminToken = adminLogin.json?.access_token
  const managerToken = managerLogin.json?.access_token
  const userToken = userLogin.json?.access_token

  check('Login local del Admin', Boolean(adminToken), errorDetail(adminLogin))
  check('Login local del Manager', Boolean(managerToken), errorDetail(managerLogin))
  check('Login local del User', Boolean(userToken), errorDetail(userLogin))

  if (!adminToken || !managerToken || !userToken) {
    throw new Error('No se pudieron obtener los tokens locales necesarios.')
  }

  const noAuth = await request('/functions/v1/admin-users', {
    method: 'POST',
    body: { action: 'list' },
  })
  check(
    'Solicitud sin Authorization rechazada por el relay (401)',
    noAuth.status === 401,
    errorDetail(noAuth),
  )

  const managerList = await callAdminUsers(managerToken, { action: 'list' })
  check('Manager no puede listar usuarios (403)', managerList.status === 403, errorDetail(managerList))

  const userList = await callAdminUsers(userToken, { action: 'list' })
  check('User no puede listar usuarios (403)', userList.status === 403, errorDetail(userList))

  const managerCreate = await callAdminUsers(managerToken, {
    action: 'create',
    nombre: 'No',
    apellido: 'Permitido',
    email: 'rbac-local-forbidden@prismar.test',
    password: TEMP_PASSWORD,
    role: 'user',
  })
  check('Manager no puede crear usuarios (403)', managerCreate.status === 403, errorDetail(managerCreate))

  const userDelete = await callAdminUsers(userToken, {
    action: 'delete',
    id: crypto.randomUUID(),
  })
  check('User no puede eliminar usuarios (403)', userDelete.status === 403, errorDetail(userDelete))

  const adminList = await callAdminUsers(adminToken, { action: 'list' })
  const adminEmails = (adminList.json?.users ?? []).map((user) => user.email)
  check('Admin puede listar usuarios (200)', adminList.status === 200, errorDetail(adminList))
  check(
    'El listado incluye Admin, Manager y User locales',
    adminEmails.includes(ADMIN_EMAIL) &&
      adminEmails.includes(MANAGER_EMAIL) &&
      adminEmails.includes(USER_EMAIL),
    `HTTP ${adminList.status}`,
  )

  const tempCreate = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Temporal',
    apellido: 'Usuario',
    email: TEMP_EMAIL,
    password: TEMP_PASSWORD,
    role: 'user',
  })
  const tempId = tempCreate.json?.user?.id
  const tempCreateText = JSON.stringify(tempCreate.json ?? {})
  check('Admin puede crear un usuario (201)', tempCreate.status === 201 && Boolean(tempId), errorDetail(tempCreate))
  check(
    'La creación no expone la contraseña',
    !tempCreateText.includes(TEMP_PASSWORD) && !('password' in (tempCreate.json?.user ?? {})),
  )

  if (!tempId) throw new Error('La creación de prueba no devolvió el UUID del usuario.')

  const duplicate = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Duplicado',
    apellido: 'Correo',
    email: MANAGER_EMAIL,
    password: TEMP_PASSWORD,
    role: 'user',
  })
  check(
    'No se puede duplicar un correo (409 email_taken)',
    duplicate.status === 409 && duplicate.json?.error?.code === 'email_taken',
    errorDetail(duplicate),
  )

  const invalidRole = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Rol',
    apellido: 'Invalido',
    email: 'rbac-local-invalid-role@prismar.test',
    password: TEMP_PASSWORD,
    role: 'owner',
  })
  check('No se admite un rol desconocido (400)', invalidRole.status === 400, errorDetail(invalidRole))

  const extraField = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Extra',
    apellido: 'Campo',
    email: 'rbac-local-extra@prismar.test',
    password: TEMP_PASSWORD,
    role: 'user',
    unexpected: true,
  })
  check('Se rechazan campos no permitidos (400)', extraField.status === 400, errorDetail(extraField))

  const invalidAction = await callAdminUsers(adminToken, { action: 'drop' })
  check('Se rechaza una acción no permitida (400)', invalidAction.status === 400, errorDetail(invalidAction))

  const tempUpdate = await callAdminUsers(adminToken, {
    action: 'update',
    id: tempId,
    nombre: 'Temporal',
    apellido: 'Actualizado',
    email: TEMP_UPDATED_EMAIL,
    role: 'manager',
    password: NEW_PASSWORD,
  })
  const tempUpdateText = JSON.stringify(tempUpdate.json ?? {})
  check(
    'Admin puede editar datos, correo, rol y contraseña (200)',
    tempUpdate.status === 200 &&
      tempUpdate.json?.user?.email === TEMP_UPDATED_EMAIL &&
      tempUpdate.json?.user?.role === 'manager',
    errorDetail(tempUpdate),
  )
  check('La edición no expone la contraseña', !tempUpdateText.includes(NEW_PASSWORD))

  const oldPasswordLogin = await signIn(TEMP_EMAIL, TEMP_PASSWORD)
  check(
    'La contraseña anterior deja de funcionar',
    oldPasswordLogin.status >= 400 && !oldPasswordLogin.json?.access_token,
    errorDetail(oldPasswordLogin),
  )

  const newCredentialLogin = await signIn(TEMP_UPDATED_EMAIL, NEW_PASSWORD)
  const tempUserToken = newCredentialLogin.json?.access_token
  check('El correo y la contraseña nuevos permiten iniciar sesión', Boolean(tempUserToken), errorDetail(newCredentialLogin))

  const nameOnlyUpdate = await callAdminUsers(adminToken, {
    action: 'update',
    id: tempId,
    nombre: 'Temporal',
    apellido: 'Sin Cambiar Clave',
  })
  check('Editar sin contraseña conserva la actual (200)', nameOnlyUpdate.status === 200, errorDetail(nameOnlyUpdate))

  const preservedLogin = await signIn(TEMP_UPDATED_EMAIL, NEW_PASSWORD)
  check('La contraseña se conserva cuando el campo va vacío', Boolean(preservedLogin.json?.access_token), errorDetail(preservedLogin))

  const tempAdminCreate = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Temporal',
    apellido: 'Admin',
    email: TEMP_ADMIN_EMAIL,
    password: TEMP_PASSWORD,
    role: 'admin',
  })
  const tempAdminId = tempAdminCreate.json?.user?.id
  check('Admin puede crear otro Admin (201)', tempAdminCreate.status === 201 && Boolean(tempAdminId), errorDetail(tempAdminCreate))

  if (!tempAdminId) throw new Error('La creación del Admin temporal no devolvió UUID.')

  const tempAdminLogin = await signIn(TEMP_ADMIN_EMAIL, TEMP_PASSWORD)
  const tempAdminToken = tempAdminLogin.json?.access_token
  check('El Admin temporal puede iniciar sesión', Boolean(tempAdminToken), errorDetail(tempAdminLogin))

  if (!tempAdminToken) throw new Error('No se obtuvo token del Admin temporal.')

  const tempAdminList = await callAdminUsers(tempAdminToken, { action: 'list' })
  check('El Admin temporal puede listar usuarios', tempAdminList.status === 200, errorDetail(tempAdminList))

  const demoteTempAdmin = await callAdminUsers(adminToken, {
    action: 'update',
    id: tempAdminId,
    role: 'user',
  })
  check('Admin puede degradar a otro Admin (200)', demoteTempAdmin.status === 200, errorDetail(demoteTempAdmin))

  const listAfterDemotion = await callAdminUsers(tempAdminToken, { action: 'list' })
  check(
    'Un JWT vigente pierde permisos al cambiar el rol (403)',
    listAfterDemotion.status === 403,
    errorDetail(listAfterDemotion),
  )

  const deleteTempAdmin = await callAdminUsers(adminToken, { action: 'delete', id: tempAdminId })
  check('Admin puede eliminar a otro Admin (200)', deleteTempAdmin.status === 200, errorDetail(deleteTempAdmin))
  check('El perfil del Admin eliminado ya no existe', !(await profileExists(tempAdminId)))

  const listAfterDeletion = await callAdminUsers(tempAdminToken, { action: 'list' })
  check(
    'Un JWT vigente cuya cuenta Auth fue eliminada queda sin autorización (401/403)',
    [401, 403].includes(listAfterDeletion.status),
    errorDetail(listAfterDeletion),
  )

  const profileUserCreate = await callAdminUsers(adminToken, {
    action: 'create',
    nombre: 'Temporal',
    apellido: 'Sin Perfil',
    email: TEMP_PROFILE_EMAIL,
    password: TEMP_PASSWORD,
    role: 'user',
  })
  const profileUserId = profileUserCreate.json?.user?.id
  check('Se crea el usuario para probar la eliminación de perfil', profileUserCreate.status === 201 && Boolean(profileUserId), errorDetail(profileUserCreate))

  if (!profileUserId) throw new Error('No se pudo crear el usuario para la prueba de perfil.')

  authUserIds.push(profileUserId)

  const profileLogin = await signIn(TEMP_PROFILE_EMAIL, TEMP_PASSWORD)
  const profileToken = profileLogin.json?.access_token
  check('El usuario de prueba de perfil puede iniciar sesión', Boolean(profileToken), errorDetail(profileLogin))

  if (!profileToken) throw new Error('No se obtuvo token para la prueba de perfil.')

  const removeProfile = await deleteProfile(profileUserId)
  check('Se elimina únicamente el perfil, no la cuenta Auth', [200, 204].includes(removeProfile.status), errorDetail(removeProfile))
  check('El perfil eliminado ya no existe en public.users', !(await profileExists(profileUserId)))

  const listWithoutProfile = await callAdminUsers(profileToken, { action: 'list' })
  check(
    'Un JWT válido sin perfil en public.users queda sin autorización (403)',
    listWithoutProfile.status === 403,
    errorDetail(listWithoutProfile),
  )

  const selfDelete = await callAdminUsers(adminToken, { action: 'delete', id: adminId })
  check(
    'El Admin no puede eliminar su propia cuenta',
    selfDelete.status === 403 && selfDelete.json?.error?.code === 'self_delete',
    errorDetail(selfDelete),
  )

  const selfDemotion = await callAdminUsers(adminToken, {
    action: 'update',
    id: adminId,
    role: 'user',
  })
  check(
    'El Admin no puede cambiar su propio rol',
    selfDemotion.status === 403 && selfDemotion.json?.error?.code === 'self_role_change',
    errorDetail(selfDemotion),
  )

  const deleteTempUser = await callAdminUsers(adminToken, { action: 'delete', id: tempId })
  check('Admin puede eliminar un usuario temporal (200)', deleteTempUser.status === 200, errorDetail(deleteTempUser))
  check('El perfil del usuario eliminado ya no existe', !(await profileExists(tempId)))

  if (tempUserToken) {
    const listAfterUserDeletion = await callAdminUsers(tempUserToken, { action: 'list' })
    check(
      'La sesión del usuario eliminado queda sin autorización (401/403)',
      [401, 403].includes(listAfterUserDeletion.status),
      errorDetail(listAfterUserDeletion),
    )
  }

  const finalList = await callAdminUsers(adminToken, { action: 'list' })
  const finalEmails = (finalList.json?.users ?? []).map((user) => user.email)
  check(
    'Los usuarios temporales desaparecen del listado',
    !finalEmails.includes(TEMP_UPDATED_EMAIL) && !finalEmails.includes(TEMP_ADMIN_EMAIL),
  )

  const failed = results.filter((result) => !result.ok).length
  console.log(`\nResultado: ${results.length - failed} PASS, ${failed} FAIL (${results.length} comprobaciones)`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((error) => {
    console.error(`ERROR: ${error.message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    await cleanup()
    console.log('Limpieza: cuentas temporales eliminadas. El Admin local se conserva.')
  })
