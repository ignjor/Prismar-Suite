// Pruebas de integración LOCALES de RLS y normalización de Tallas/Empresas.
// Requiere el stack local y las variables:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//
// Solo acepta 127.0.0.1:54321, localhost o ::1. No imprime tokens ni contraseñas.
// Crea cuentas temporales de Manager/User y conserva el Admin local.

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

const ADMIN_EMAIL = 'rbac-local-admin@prismar.test'
const ADMIN_PASSWORD =
  process.env.PRISMAR_LOCAL_ADMIN_PASSWORD ?? `Rbac-${crypto.randomUUID()}!`
const MANAGER_PASSWORD = `Rbac-${crypto.randomUUID()}!`
const USER_PASSWORD = `Rbac-${crypto.randomUUID()}!`

const SUFFIX = crypto.randomUUID().slice(0, 8).toLowerCase()
const MANAGER_EMAIL = `catalog-manager-${SUFFIX}@prismar.test`
const USER_EMAIL = `catalog-user-${SUFFIX}@prismar.test`
const TALLA_NAME = `rls-${SUFFIX}`
const EMPRESA_NAME = `empresa rls ${SUFFIX}`
const TALLA_UPPER = TALLA_NAME.toUpperCase()
const EMPRESA_UPPER = EMPRESA_NAME.toUpperCase()

// Datos del límite de medidas por tipo de prenda.
const TIPO_PRENDA_NAME = `tipo medidas ${SUFFIX}`
const MEDIDAS_DIEZ = Array.from({ length: 10 }, (_, index) => `medida ${index + 1}`)
const MEDIDAS_ONCE = [...MEDIDAS_DIEZ, 'medida 11']
const MEDIDAS_NUEVE = MEDIDAS_DIEZ.slice(0, 9)

const results = []
const authUserIds = []
const createdTallas = []
const createdEmpresas = []
const createdTipos = []
let adminToken = null

function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  [${detail}]`}`)
}

function errorDetail(response) {
  const code = response?.json?.code ?? response?.json?.error?.code ?? ''
  return `HTTP ${response?.status ?? '?'}${code ? ` ${code}` : ''}`
}

async function request(
  path,
  { method = 'GET', service = false, token, body, headers = {}, prefer } = {},
) {
  const requestHeaders = {
    'Content-Type': 'application/json',
    apikey: service ? SERVICE_KEY : ANON_KEY,
    ...headers,
  }

  if (service) requestHeaders.Authorization = `Bearer ${SERVICE_KEY}`
  else if (token) requestHeaders.Authorization = `Bearer ${token}`
  if (prefer) requestHeaders.Prefer = prefer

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
}

async function deleteAuthUser(id) {
  return request(`/auth/v1/admin/users/${id}`, { method: 'DELETE', service: true })
}

async function deleteCatalogRow(table, id) {
  if (!adminToken) return

  await request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  }).catch(() => undefined)
}

async function cleanup() {
  for (const id of createdTallas.reverse()) await deleteCatalogRow('tallas', id)
  for (const id of createdEmpresas.reverse()) await deleteCatalogRow('empresas', id)
  for (const id of createdTipos.reverse()) await deleteCatalogRow('tipo_prenda', id)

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
    apellido: 'Catalogo',
    email: ADMIN_EMAIL,
  })

  const managerId = await ensureAuthUser(MANAGER_EMAIL, MANAGER_PASSWORD)
  await upsertProfile({
    id: managerId,
    role: 'manager',
    nombre: 'Manager',
    apellido: 'Catalogo',
    email: MANAGER_EMAIL,
  })

  const userId = await ensureAuthUser(USER_EMAIL, USER_PASSWORD)
  await upsertProfile({
    id: userId,
    role: 'user',
    nombre: 'Usuario',
    apellido: 'Catalogo',
    email: USER_EMAIL,
  })

  const adminLogin = await signIn(ADMIN_EMAIL, ADMIN_PASSWORD)
  const managerLogin = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD)
  const userLogin = await signIn(USER_EMAIL, USER_PASSWORD)

  adminToken = adminLogin.json?.access_token
  const managerToken = managerLogin.json?.access_token
  const userToken = userLogin.json?.access_token

  check('Login local del Admin', Boolean(adminToken), errorDetail(adminLogin))
  check('Login local del Manager', Boolean(managerToken), errorDetail(managerLogin))
  check('Login local del User', Boolean(userToken), errorDetail(userLogin))

  if (!adminToken || !managerToken || !userToken) {
    throw new Error('No se pudieron obtener los tokens locales necesarios.')
  }

  // Admin: Tallas ------------------------------------------------------------

  const createTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: TALLA_NAME },
  })
  const tallaRow = Array.isArray(createTalla.json) ? createTalla.json[0] : null
  if (tallaRow?.id) createdTallas.push(tallaRow.id)
  if (!tallaRow?.id) throw new Error('La creación de la talla no devolvió id.')

  check(
    'Admin crea una talla en minúsculas y se guarda en UPPERCASE',
    createTalla.status === 201 && tallaRow.nombre === TALLA_UPPER,
    errorDetail(createTalla),
  )

  const duplicateTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: TALLA_UPPER },
  })
  check(
    'PostgreSQL rechaza una talla duplicada (23505)',
    duplicateTalla.status === 409 && duplicateTalla.json?.code === '23505',
    errorDetail(duplicateTalla),
  )

  const spacedTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: ` ${TALLA_NAME} ` },
  })
  check(
    'PostgreSQL rechaza una talla duplicada con espacios (23505)',
    spacedTalla.status === 409 && spacedTalla.json?.code === '23505',
    errorDetail(spacedTalla),
  )

  const emptyTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: '   ' },
  })
  check(
    'PostgreSQL rechaza una talla vacía o solo con espacios (23514)',
    [400, 422].includes(emptyTalla.status) && emptyTalla.json?.code === '23514',
    errorDetail(emptyTalla),
  )

  const updateTalla = await request(`/rest/v1/tallas?id=eq.${tallaRow.id}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: ` ${TALLA_NAME}-edit ` },
  })
  const updatedTalla = Array.isArray(updateTalla.json) ? updateTalla.json[0] : null
  check(
    'Admin edita una talla en minúsculas y se guarda en UPPERCASE',
    updateTalla.status === 200 && updatedTalla?.nombre === `${TALLA_UPPER}-EDIT`,
    errorDetail(updateTalla),
  )

  // Admin: Empresas ----------------------------------------------------------

  const createEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: EMPRESA_NAME },
  })
  const empresaRow = Array.isArray(createEmpresa.json) ? createEmpresa.json[0] : null
  if (empresaRow?.id) createdEmpresas.push(empresaRow.id)
  if (!empresaRow?.id) throw new Error('La creación de la empresa no devolvió id.')

  check(
    'Admin crea una empresa en minúsculas y se guarda en UPPERCASE',
    createEmpresa.status === 201 && empresaRow.nombre === EMPRESA_UPPER,
    errorDetail(createEmpresa),
  )

  const duplicateEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: EMPRESA_UPPER },
  })
  check(
    'PostgreSQL rechaza una empresa duplicada (23505)',
    duplicateEmpresa.status === 409 && duplicateEmpresa.json?.code === '23505',
    errorDetail(duplicateEmpresa),
  )

  const spacedEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: ` ${EMPRESA_NAME} ` },
  })
  check(
    'PostgreSQL rechaza una empresa duplicada con espacios (23505)',
    spacedEmpresa.status === 409 && spacedEmpresa.json?.code === '23505',
    errorDetail(spacedEmpresa),
  )

  const emptyEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: adminToken,
    body: { nombre: '   ' },
  })
  check(
    'PostgreSQL rechaza una empresa vacía o solo con espacios (23514)',
    [400, 422].includes(emptyEmpresa.status) && emptyEmpresa.json?.code === '23514',
    errorDetail(emptyEmpresa),
  )

  const updateEmpresa = await request(`/rest/v1/empresas?id=eq.${empresaRow.id}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: ` ${EMPRESA_NAME}-edit ` },
  })
  const updatedEmpresa = Array.isArray(updateEmpresa.json) ? updateEmpresa.json[0] : null
  check(
    'Admin edita una empresa en minúsculas y se guarda en UPPERCASE',
    updateEmpresa.status === 200 && updatedEmpresa?.nombre === `${EMPRESA_UPPER}-EDIT`,
    errorDetail(updateEmpresa),
  )

  // Admin: límite de medidas por tipo de prenda ------------------------------

  const tipoDiez = await request('/rest/v1/tipo_prenda', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: TIPO_PRENDA_NAME, medidas: MEDIDAS_DIEZ },
  })
  const tipoRow = Array.isArray(tipoDiez.json) ? tipoDiez.json[0] : null
  if (tipoRow?.id) createdTipos.push(tipoRow.id)

  check(
    'Admin crea un tipo de prenda con 10 medidas',
    tipoDiez.status === 201 && Array.isArray(tipoRow?.medidas) && tipoRow.medidas.length === 10,
    errorDetail(tipoDiez),
  )

  const tipoOnce = await request('/rest/v1/tipo_prenda', {
    method: 'POST',
    token: adminToken,
    body: { nombre: `tipo once ${SUFFIX}`, medidas: MEDIDAS_ONCE },
  })
  check(
    'PostgreSQL rechaza 11 medidas al crear (23514)',
    [400, 422].includes(tipoOnce.status) && tipoOnce.json?.code === '23514',
    errorDetail(tipoOnce),
  )

  const tipoUpdateOnce = await request(`/rest/v1/tipo_prenda?id=eq.${tipoRow?.id}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { medidas: MEDIDAS_ONCE },
  })
  check(
    'PostgreSQL rechaza ampliar un tipo de prenda a 11 medidas (23514)',
    [400, 422].includes(tipoUpdateOnce.status) && tipoUpdateOnce.json?.code === '23514',
    errorDetail(tipoUpdateOnce),
  )

  const tipoTrasIntento = await request(
    `/rest/v1/tipo_prenda?id=eq.${tipoRow?.id}&select=medidas`,
    { token: adminToken },
  )
  check(
    'El tipo de prenda conserva sus 10 medidas tras el intento',
    tipoTrasIntento.status === 200 &&
      Array.isArray(tipoTrasIntento.json?.[0]?.medidas) &&
      tipoTrasIntento.json[0].medidas.length === 10,
    errorDetail(tipoTrasIntento),
  )

  const tipoNueve = await request(`/rest/v1/tipo_prenda?id=eq.${tipoRow?.id}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { medidas: MEDIDAS_NUEVE },
  })
  check(
    'Admin puede reducir el tipo de prenda a 9 medidas',
    tipoNueve.status === 200 &&
      Array.isArray(tipoNueve.json?.[0]?.medidas) &&
      tipoNueve.json[0].medidas.length === 9,
    errorDetail(tipoNueve),
  )

  // Manager: CRUD ------------------------------------------------------------

  const managerTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: managerToken,
    prefer: 'return=representation',
    body: { nombre: `manager-${SUFFIX}` },
  })
  const managerTallaRow = Array.isArray(managerTalla.json) ? managerTalla.json[0] : null
  if (managerTallaRow?.id) createdTallas.push(managerTallaRow.id)
  check(
    'Manager crea tallas y se guardan en UPPERCASE',
    managerTalla.status === 201 &&
      managerTallaRow?.nombre === `MANAGER-${SUFFIX.toUpperCase()}`,
    errorDetail(managerTalla),
  )

  const managerTallaUpdate = await request(
    `/rest/v1/tallas?id=eq.${managerTallaRow?.id}`,
    {
      method: 'PATCH',
      token: managerToken,
      prefer: 'return=representation',
      body: { nombre: ` manager-${SUFFIX}-2 ` },
    },
  )
  const managerTallaUpdated = Array.isArray(managerTallaUpdate.json)
    ? managerTallaUpdate.json[0]
    : null
  check(
    'Manager edita tallas y se guardan en UPPERCASE',
    managerTallaUpdate.status === 200 &&
      managerTallaUpdated?.nombre === `MANAGER-${SUFFIX.toUpperCase()}-2`,
    errorDetail(managerTallaUpdate),
  )

  const managerTallaDelete = await request(
    `/rest/v1/tallas?id=eq.${managerTallaRow?.id}`,
    { method: 'DELETE', token: managerToken, prefer: 'return=minimal' },
  )
  check(
    'Manager elimina tallas',
    [200, 204].includes(managerTallaDelete.status),
    errorDetail(managerTallaDelete),
  )

  const managerEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: managerToken,
    prefer: 'return=representation',
    body: { nombre: `manager empresa ${SUFFIX}` },
  })
  const managerEmpresaRow = Array.isArray(managerEmpresa.json) ? managerEmpresa.json[0] : null
  if (managerEmpresaRow?.id) createdEmpresas.push(managerEmpresaRow.id)
  check(
    'Manager crea empresas y se guardan en UPPERCASE',
    managerEmpresa.status === 201 &&
      managerEmpresaRow?.nombre === `MANAGER EMPRESA ${SUFFIX.toUpperCase()}`,
    errorDetail(managerEmpresa),
  )

  const managerEmpresaUpdate = await request(
    `/rest/v1/empresas?id=eq.${managerEmpresaRow?.id}`,
    {
      method: 'PATCH',
      token: managerToken,
      prefer: 'return=representation',
      body: { nombre: ` manager empresa ${SUFFIX}-2 ` },
    },
  )
  const managerEmpresaUpdated = Array.isArray(managerEmpresaUpdate.json)
    ? managerEmpresaUpdate.json[0]
    : null
  check(
    'Manager edita empresas y se guardan en UPPERCASE',
    managerEmpresaUpdate.status === 200 &&
      managerEmpresaUpdated?.nombre === `MANAGER EMPRESA ${SUFFIX.toUpperCase()}-2`,
    errorDetail(managerEmpresaUpdate),
  )

  const managerEmpresaDelete = await request(
    `/rest/v1/empresas?id=eq.${managerEmpresaRow?.id}`,
    { method: 'DELETE', token: managerToken, prefer: 'return=minimal' },
  )
  check(
    'Manager elimina empresas',
    [200, 204].includes(managerEmpresaDelete.status),
    errorDetail(managerEmpresaDelete),
  )

  // User: lectura y denegación de escrituras --------------------------------

  const userTallas = await request('/rest/v1/tallas?select=id,nombre', {
    token: userToken,
  })
  check(
    'User puede leer tallas',
    userTallas.status === 200 && Array.isArray(userTallas.json),
    errorDetail(userTallas),
  )

  const userEmpresas = await request('/rest/v1/empresas?select=id,nombre', {
    token: userToken,
  })
  check(
    'User puede leer empresas',
    userEmpresas.status === 200 && Array.isArray(userEmpresas.json),
    errorDetail(userEmpresas),
  )

  const orderedTallas = await request(
    '/rest/v1/tallas?select=id,nombre,order&order=order.asc',
    { token: userToken },
  )
  check(
    'La consulta REST de tallas ordena por "order"',
    orderedTallas.status === 200 &&
      Array.isArray(orderedTallas.json) &&
      orderedTallas.json.every(
        (row, index) =>
          index === 0 || orderedTallas.json[index - 1].order <= row.order,
      ),
    errorDetail(orderedTallas),
  )

  const orderedEmpresas = await request(
    '/rest/v1/empresas?select=id,nombre,order&order=order.asc',
    { token: userToken },
  )
  check(
    'La consulta REST de empresas ordena por "order"',
    orderedEmpresas.status === 200 &&
      Array.isArray(orderedEmpresas.json) &&
      orderedEmpresas.json.every(
        (row, index) =>
          index === 0 || orderedEmpresas.json[index - 1].order <= row.order,
      ),
    errorDetail(orderedEmpresas),
  )

  const adminReorderTalla = await request('/rest/v1/rpc/reorder_talla', {
    method: 'POST',
    token: adminToken,
    body: { p_talla_id: tallaRow.id, p_action: 'up' },
  })
  check(
    'Admin puede ejecutar reorder_talla por REST',
    [200, 204].includes(adminReorderTalla.status),
    errorDetail(adminReorderTalla),
  )

  const managerReorderEmpresa = await request('/rest/v1/rpc/reorder_empresa', {
    method: 'POST',
    token: managerToken,
    body: { p_empresa_id: empresaRow.id, p_action: 'up' },
  })
  check(
    'Manager puede ejecutar reorder_empresa por REST',
    [200, 204].includes(managerReorderEmpresa.status),
    errorDetail(managerReorderEmpresa),
  )

  const userReorderTalla = await request('/rest/v1/rpc/reorder_talla', {
    method: 'POST',
    token: userToken,
    body: { p_talla_id: tallaRow.id, p_action: 'up' },
  })
  check(
    'User no puede ejecutar reorder_talla por REST',
    [401, 403].includes(userReorderTalla.status) &&
      /42501|permission denied/i.test(userReorderTalla.text),
    errorDetail(userReorderTalla),
  )

  const anonReorderTalla = await request('/rest/v1/rpc/reorder_talla', {
    method: 'POST',
    body: { p_talla_id: tallaRow.id, p_action: 'up' },
  })
  check(
    'anon no puede ejecutar reorder_talla por REST',
    [401, 403].includes(anonReorderTalla.status) &&
      /42501|permission denied/i.test(anonReorderTalla.text),
    errorDetail(anonReorderTalla),
  )

  const userInsertTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    token: userToken,
    body: { nombre: `user-${SUFFIX}` },
  })
  check(
    'User no puede insertar tallas (42501)',
    [401, 403].includes(userInsertTalla.status) &&
      /42501|permission denied/i.test(userInsertTalla.text),
    errorDetail(userInsertTalla),
  )

  const userInsertEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    token: userToken,
    body: { nombre: `user empresa ${SUFFIX}` },
  })
  check(
    'User no puede insertar empresas (42501)',
    [401, 403].includes(userInsertEmpresa.status) &&
      /42501|permission denied/i.test(userInsertEmpresa.text),
    errorDetail(userInsertEmpresa),
  )

  const userUpdateTalla = await request(`/rest/v1/tallas?id=eq.${tallaRow.id}`, {
    method: 'PATCH',
    token: userToken,
    prefer: 'return=representation',
    body: { nombre: 'HACKED' },
  })
  check(
    'User no puede actualizar tallas (0 filas)',
    [200, 204].includes(userUpdateTalla.status) &&
      (userUpdateTalla.status === 204 ||
        (Array.isArray(userUpdateTalla.json) && userUpdateTalla.json.length === 0)),
    errorDetail(userUpdateTalla),
  )

  const userDeleteEmpresa = await request(`/rest/v1/empresas?id=eq.${empresaRow.id}`, {
    method: 'DELETE',
    token: userToken,
    prefer: 'return=representation',
  })
  check(
    'User no puede eliminar empresas (0 filas)',
    [200, 204].includes(userDeleteEmpresa.status) &&
      (userDeleteEmpresa.status === 204 ||
        (Array.isArray(userDeleteEmpresa.json) && userDeleteEmpresa.json.length === 0)),
    errorDetail(userDeleteEmpresa),
  )

  const tallaAfterUser = await request(
    `/rest/v1/tallas?id=eq.${tallaRow.id}&select=nombre`,
    { token: adminToken },
  )
  check(
    'La talla permanece intacta tras el intento de User',
    tallaAfterUser.status === 200 &&
      tallaAfterUser.json?.[0]?.nombre === `${TALLA_UPPER}-EDIT`,
    errorDetail(tallaAfterUser),
  )

  const empresaAfterUser = await request(
    `/rest/v1/empresas?id=eq.${empresaRow.id}&select=nombre`,
    { token: adminToken },
  )
  check(
    'La empresa permanece intacta tras el intento de User',
    empresaAfterUser.status === 200 &&
      empresaAfterUser.json?.[0]?.nombre === `${EMPRESA_UPPER}-EDIT`,
    errorDetail(empresaAfterUser),
  )

  // Anónimo -----------------------------------------------------------------

  const anonTallas = await request('/rest/v1/tallas?select=id,nombre')
  check(
    'anon no puede leer tallas (42501)',
    [401, 403].includes(anonTallas.status) &&
      /42501|permission denied/i.test(anonTallas.text),
    errorDetail(anonTallas),
  )

  const anonEmpresas = await request('/rest/v1/empresas?select=id,nombre')
  check(
    'anon no puede leer empresas (42501)',
    [401, 403].includes(anonEmpresas.status) &&
      /42501|permission denied/i.test(anonEmpresas.text),
    errorDetail(anonEmpresas),
  )

  const anonInsertTalla = await request('/rest/v1/tallas', {
    method: 'POST',
    body: { nombre: `anon-${SUFFIX}` },
  })
  check(
    'anon no puede insertar tallas (42501)',
    [401, 403].includes(anonInsertTalla.status) &&
      /42501|permission denied/i.test(anonInsertTalla.text),
    errorDetail(anonInsertTalla),
  )

  const anonInsertEmpresa = await request('/rest/v1/empresas', {
    method: 'POST',
    body: { nombre: `anon empresa ${SUFFIX}` },
  })
  check(
    'anon no puede insertar empresas (42501)',
    [401, 403].includes(anonInsertEmpresa.status) &&
      /42501|permission denied/i.test(anonInsertEmpresa.text),
    errorDetail(anonInsertEmpresa),
  )
}

main()
  .catch((error) => {
    console.error('Error:', error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
  .finally(async () => {
    await cleanup()

    const failures = results.filter((result) => !result.ok)
    console.log(
      `\nResultado: ${results.length - failures.length} PASS, ${failures.length} FAIL (${results.length} comprobaciones)`,
    )
    console.log('Limpieza: cuentas temporales eliminadas. El Admin local se conserva.')

    if (failures.length > 0) process.exitCode = 1
  })



