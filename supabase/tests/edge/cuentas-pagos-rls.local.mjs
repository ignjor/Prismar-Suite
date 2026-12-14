// Pruebas de integración LOCALES de Cuentas Bancarias y Pagos de Pedidos
// (RLS por rol, normalización, orden, protecciones de EFECTIVO, reglas
// financieras, eliminación física de pagos y transacciones conjuntas con Pedidos).
// Requiere: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
// Solo acepta 127.0.0.1:54321, localhost o ::1. No imprime tokens ni contraseñas.
// Los pedidos y cuentas con pagos persistidos no pueden eliminarse por diseño
// (FK ON DELETE RESTRICT); el resto de datos temporales se elimina al final.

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
const MANAGER_PASSWORD = `Pag-${crypto.randomUUID()}!`
const USER_PASSWORD = `Pag-${crypto.randomUUID()}!`

const SUFFIX = crypto.randomUUID().slice(0, 8).toLowerCase()
const MANAGER_EMAIL = `pagos-manager-${SUFFIX}@prismar.test`
const USER_EMAIL = `pagos-user-${SUFFIX}@prismar.test`
const TALLA_NAME = `talla-pagos-${SUFFIX}`
const TIPO_NAME = `tipo-pagos-${SUFFIX}`
const PRODUCTO_NAME = `falda-pagos-${SUFFIX}`
const CUENTA_A = `cuenta rut pagos ${SUFFIX}`
const CUENTA_B = `cuenta corriente pagos ${SUFFIX}`
const CUENTA_TEMPORAL = `cuenta temporal ${SUFFIX}`
const TELEFONO = '+56912345678'

const results = []
const authUserIds = []
const createdPedidos = []
const createdProductos = []
const createdTallas = []
const createdTipos = []
const createdCuentas = []
let adminToken = null

function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  [${detail}]`}`)
}

function errorDetail(response) {
  const code = response?.json?.code ?? response?.json?.error?.code ?? ''
  return `HTTP ${response?.status ?? '?'}${code ? ` ${code}` : ''}`
}

function isConflict(response, code) {
  return response.status === 409 && response.json?.code === code
}

function isRejected(response, code) {
  return (
    [400, 401, 403, 409, 422].includes(response.status) &&
    (response.json?.code === code || response.json?.error?.code === code)
  )
}

function santiagoToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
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

async function rpc(name, body, token) {
  return request(`/rest/v1/rpc/${name}`, { method: 'POST', token, body })
}

async function deleteRow(table, id, token = adminToken) {
  return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    prefer: 'return=minimal',
  })
}

async function cleanup() {
  // Los pedidos con pagos y las cuentas referenciadas no pueden eliminarse por
  // diseño (ON DELETE RESTRICT); se intenta el resto de la limpieza.
  for (const id of createdPedidos.reverse()) {
    await rpc('delete_pedido', { p_pedido_id: id }, adminToken).catch(() => undefined)
  }

  for (const id of createdCuentas.reverse()) {
    await deleteRow('cuentas_bancarias', id).catch(() => undefined)
  }

  for (const id of createdProductos.reverse()) await deleteRow('productos', id)
  for (const id of createdTallas.reverse()) await deleteRow('tallas', id)
  for (const id of createdTipos.reverse()) await deleteRow('tipo_prenda', id)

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
    apellido: 'Pagos',
    email: ADMIN_EMAIL,
  })

  const managerId = await ensureAuthUser(MANAGER_EMAIL, MANAGER_PASSWORD)
  await upsertProfile({
    id: managerId,
    role: 'manager',
    nombre: 'Manager',
    apellido: 'Pagos',
    email: MANAGER_EMAIL,
  })

  const userId = await ensureAuthUser(USER_EMAIL, USER_PASSWORD)
  await upsertProfile({
    id: userId,
    role: 'user',
    nombre: 'Usuario',
    apellido: 'Pagos',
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

  // Catálogo mínimo para pedidos ----------------------------------------------

  const tallaCreated = await request('/rest/v1/tallas', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: TALLA_NAME },
  })
  const tallaRow = Array.isArray(tallaCreated.json) ? tallaCreated.json[0] : null
  if (!tallaRow?.id) throw new Error('No se pudo crear la talla de prueba.')
  createdTallas.push(tallaRow.id)

  const tipoCreated = await request('/rest/v1/tipo_prenda', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: TIPO_NAME, medidas: [] },
  })
  const tipoRow = Array.isArray(tipoCreated.json) ? tipoCreated.json[0] : null
  if (!tipoRow?.id) throw new Error('No se pudo crear el tipo de prenda de prueba.')
  createdTipos.push(tipoRow.id)

  const productoCreated = await rpc(
    'create_producto_with_variantes',
    {
      p_nombre: PRODUCTO_NAME,
      p_tipo_prenda_id: tipoRow.id,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaRow.id, precio: 50000, stock: 5 }],
    },
    adminToken,
  )
  const productoId = typeof productoCreated.json === 'string' ? productoCreated.json : null
  if (!productoId) throw new Error(`No se pudo crear el producto: ${errorDetail(productoCreated)}`)
  createdProductos.push(productoId)

  const variantesGet = await request(
    `/rest/v1/producto_variantes?producto_id=eq.${productoId}&select=id,talla_id,precio`,
    { token: adminToken },
  )
  const variante = (variantesGet.json ?? [])[0] ?? null
  if (!variante?.id) throw new Error('No se pudo leer la variante de prueba.')

  const fechaHoy = santiagoToday()

  // Cuentas bancarias: lectura, normalización y validaciones ------------------

  const listarCuentas = async (token = adminToken) =>
    request(
      '/rest/v1/cuentas_bancarias?select=id,nombre,banco,tipo_cuenta,numero_cuenta,rut_titular,nombre_titular,correo,activo,es_efectivo,order&order=order.asc',
      { token },
    )

  const cuentasIniciales = await listarCuentas()
  const cuentasRows = Array.isArray(cuentasIniciales.json) ? cuentasIniciales.json : []
  const efectivo = cuentasRows.find((row) => row.es_efectivo) ?? null
  const maxOrderInicial = cuentasRows.reduce(
    (maximo, row) => Math.max(maximo, Number(row.order)),
    0,
  )

  check(
    'Existe la cuenta EFECTIVO con sus datos bancarios en NULL y activa',
    cuentasIniciales.status === 200 &&
      cuentasRows.filter((row) => row.es_efectivo).length === 1 &&
      efectivo?.nombre === 'EFECTIVO' &&
      efectivo?.banco === null &&
      efectivo?.tipo_cuenta === null &&
      efectivo?.numero_cuenta === null &&
      efectivo?.activo === true,
    errorDetail(cuentasIniciales),
  )

  const cuentaACreated = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: {
      nombre: `  ${CUENTA_A.toUpperCase()}  `,
      banco: 'Banco del Estado de Chile (BancoEstado)',
      tipo_cuenta: 'Cuenta RUT',
      numero_cuenta: '000123456',
      rut_titular: '12.345.678-9',
      nombre_titular: 'Juan Perez',
      correo: ' TESORERIA@PRISMAR.TEST ',
    },
  })
  const cuentaA = Array.isArray(cuentaACreated.json) ? cuentaACreated.json[0] : null
  if (cuentaA?.id) createdCuentas.push(cuentaA.id)

  check(
    'Admin crea una cuenta con nombre normalizado a UPPERCASE y ceros iniciales intactos',
    [200, 201].includes(cuentaACreated.status) &&
      cuentaA?.nombre === CUENTA_A.toUpperCase() &&
      cuentaA?.numero_cuenta === '000123456' &&
      cuentaA?.correo === 'tesoreria@prismar.test' &&
      cuentaA?.activo === true &&
      cuentaA?.es_efectivo === false &&
      Number(cuentaA?.order) === maxOrderInicial + 1,
    errorDetail(cuentaACreated),
  )

  const duplicada = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: adminToken,
    body: {
      nombre: CUENTA_A,
      banco: 'Banco de Chile',
      tipo_cuenta: 'Cuenta Corriente',
      numero_cuenta: '1',
      rut_titular: '1-9',
      nombre_titular: 'Titular',
    },
  })
  check(
    'No se puede repetir el nombre de una cuenta (23505)',
    isConflict(duplicada, '23505'),
    errorDetail(duplicada),
  )

  const cuentaInvalida = async (overrides) =>
    request('/rest/v1/cuentas_bancarias', {
      method: 'POST',
      token: adminToken,
      body: {
        nombre: `cuenta invalida ${SUFFIX} ${Math.random().toString(36).slice(2, 7)}`,
        banco: 'Banco de Chile',
        tipo_cuenta: 'Cuenta Corriente',
        numero_cuenta: '1',
        rut_titular: '1-9',
        nombre_titular: 'Titular',
        ...overrides,
      },
    })

  const bancoInvalido = await cuentaInvalida({ banco: 'Banco Fantasma' })
  check(
    'Se rechaza un banco fuera de la lista (23514)',
    isRejected(bancoInvalido, '23514'),
    errorDetail(bancoInvalido),
  )

  const tipoInvalido = await cuentaInvalida({ tipo_cuenta: 'Cuenta Extranjera' })
  check(
    'Se rechaza un tipo de cuenta fuera de la lista (23514)',
    isRejected(tipoInvalido, '23514'),
    errorDetail(tipoInvalido),
  )

  const nombreVacio = await cuentaInvalida({ nombre: '   ' })
  check(
    'Se rechaza un nombre vacío (23514)',
    isRejected(nombreVacio, '23514'),
    errorDetail(nombreVacio),
  )

  const correoInvalido = await cuentaInvalida({ correo: 'correo@' })
  check(
    'Se rechaza un correo inválido (23514)',
    isRejected(correoInvalido, '23514'),
    errorDetail(correoInvalido),
  )

  const sinDatos = await cuentaInvalida({
    nombre: `sin datos ${SUFFIX}`,
    banco: null,
    tipo_cuenta: null,
    numero_cuenta: null,
    rut_titular: null,
    nombre_titular: null,
  })
  check(
    'Una cuenta normal exige banco, tipo, número y titular (23514)',
    isRejected(sinDatos, '23514'),
    errorDetail(sinDatos),
  )

  // Manager: creación, edición, baja sin pagos y reordenamiento ---------------

  const cuentaBCreated = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: managerToken,
    prefer: 'return=representation',
    body: {
      nombre: CUENTA_B,
      banco: 'Banco de Chile',
      tipo_cuenta: 'Cuenta Corriente',
      numero_cuenta: '123456789',
      rut_titular: '76.543.210-K',
      nombre_titular: 'Empresa Prismar SpA',
    },
  })
  const cuentaB = Array.isArray(cuentaBCreated.json) ? cuentaBCreated.json[0] : null
  if (cuentaB?.id) createdCuentas.push(cuentaB.id)

  check(
    'Manager crea una cuenta bancaria',
    [200, 201].includes(cuentaBCreated.status) &&
      cuentaB?.nombre === CUENTA_B.toUpperCase(),
    errorDetail(cuentaBCreated),
  )

  const cuentaTemporalCreated = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: {
      nombre: CUENTA_TEMPORAL,
      banco: 'Banco BICE',
      tipo_cuenta: 'Cuenta de Ahorro',
      numero_cuenta: '999',
      rut_titular: '11.111.111-1',
      nombre_titular: 'Temporal',
    },
  })
  const cuentaTemporal = Array.isArray(cuentaTemporalCreated.json)
    ? cuentaTemporalCreated.json[0]
    : null
  if (cuentaTemporal?.id) createdCuentas.push(cuentaTemporal.id)

  const eliminarTemporal = cuentaTemporal?.id
    ? await deleteRow('cuentas_bancarias', cuentaTemporal.id)
    : { status: 0, json: null, text: '' }
  const temporalRestante = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${cuentaTemporal?.id ?? '00000000-0000-4000-8000-000000000000'}&select=id`,
    { token: adminToken },
  )
  check(
    'Una cuenta sin pagos asociados puede eliminarse',
    [200, 204].includes(eliminarTemporal.status) &&
      (temporalRestante.json ?? []).length === 0,
    errorDetail(eliminarTemporal),
  )

  const desactivarB = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${cuentaB?.id}&select=id,activo`,
    {
      method: 'PATCH',
      token: managerToken,
      prefer: 'return=representation',
      body: { activo: false },
    },
  )
  const cuentaBTrasPatch = Array.isArray(desactivarB.json) ? desactivarB.json[0] : null

  check(
    'Manager puede desactivar una cuenta bancaria',
    desactivarB.status === 200 && cuentaBTrasPatch?.activo === false,
    errorDetail(desactivarB),
  )

  const reorderFirst = await rpc(
    'reorder_cuenta_bancaria',
    { p_cuenta_bancaria_id: cuentaA?.id, p_action: 'first' },
    managerToken,
  )
  const cuentasTrasFirst = await listarCuentas()
  const primera = (cuentasTrasFirst.json ?? [])[0] ?? null

  check(
    'Manager puede subir una cuenta al principio del orden persistido',
    [200, 204].includes(reorderFirst.status) && primera?.id === cuentaA?.id,
    errorDetail(reorderFirst),
  )

  const reorderLast = await rpc(
    'reorder_cuenta_bancaria',
    { p_cuenta_bancaria_id: cuentaA?.id, p_action: 'last' },
    adminToken,
  )
  const cuentasTrasLast = await listarCuentas()
  const filasLast = cuentasTrasLast.json ?? []
  const ultima = filasLast[filasLast.length - 1] ?? null

  check(
    'Admin puede bajar una cuenta al final del orden persistido',
    [200, 204].includes(reorderLast.status) && ultima?.id === cuentaA?.id,
    errorDetail(reorderLast),
  )

  const reorderEfectivo = await rpc(
    'reorder_cuenta_bancaria',
    { p_cuenta_bancaria_id: efectivo?.id, p_action: 'first' },
    adminToken,
  )
  const cuentasTrasEfectivo = await listarCuentas()
  const primeraEfectivo = (cuentasTrasEfectivo.json ?? [])[0] ?? null

  check(
    'EFECTIVO puede reordenarse con las acciones normales',
    [200, 204].includes(reorderEfectivo.status) && primeraEfectivo?.es_efectivo === true,
    errorDetail(reorderEfectivo),
  )

  // Protecciones de EFECTIVO ---------------------------------------------------

  const efectivoPatchNombre = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${efectivo?.id}`,
    { method: 'PATCH', token: adminToken, body: { nombre: 'OTRO' } },
  )
  check(
    'EFECTIVO no puede cambiar de nombre (23514)',
    isRejected(efectivoPatchNombre, '23514'),
    errorDetail(efectivoPatchNombre),
  )

  const efectivoPatchActivo = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${efectivo?.id}`,
    { method: 'PATCH', token: adminToken, body: { activo: false } },
  )
  check(
    'EFECTIVO no puede desactivarse (23514)',
    isRejected(efectivoPatchActivo, '23514'),
    errorDetail(efectivoPatchActivo),
  )

  const efectivoPatchBanco = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${efectivo?.id}`,
    { method: 'PATCH', token: adminToken, body: { banco: 'Banco de Chile' } },
  )
  check(
    'EFECTIVO no admite datos bancarios (23514)',
    isRejected(efectivoPatchBanco, '23514'),
    errorDetail(efectivoPatchBanco),
  )

  const efectivoDelete = await deleteRow('cuentas_bancarias', efectivo?.id)
  check(
    'EFECTIVO no puede eliminarse (23514)',
    isConflict(efectivoDelete, '23514') || isRejected(efectivoDelete, '23514'),
    errorDetail(efectivoDelete),
  )

  const segundoEfectivo = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: adminToken,
    body: { nombre: 'EFECTIVO', activo: true, es_efectivo: true },
  })
  check(
    'No puede existir una segunda cuenta EFECTIVO (23505)',
    isConflict(segundoEfectivo, '23505'),
    errorDetail(segundoEfectivo),
  )

  // User y anónimo sobre cuentas bancarias ------------------------------------

  const cuentasUser = await listarCuentas(userToken)
  check(
    'User no puede ver cuentas bancarias por RLS',
    cuentasUser.status === 200 && (cuentasUser.json ?? []).length === 0,
    errorDetail(cuentasUser),
  )

  const cuentaUserCreate = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: userToken,
    body: {
      nombre: `cuenta user ${SUFFIX}`,
      banco: 'Banco de Chile',
      tipo_cuenta: 'Cuenta Corriente',
      numero_cuenta: '1',
      rut_titular: '1-9',
      nombre_titular: 'Titular',
    },
  })
  check(
    'User no puede crear cuentas bancarias (42501)',
    [401, 403].includes(cuentaUserCreate.status) &&
      /42501|permission denied/i.test(cuentaUserCreate.text),
    errorDetail(cuentaUserCreate),
  )

  await request(`/rest/v1/cuentas_bancarias?id=eq.${cuentaA?.id}`, {
    method: 'PATCH',
    token: userToken,
    body: { activo: false },
  })
  await deleteRow('cuentas_bancarias', cuentaB?.id, userToken)
  const cuentasTrasUser = await listarCuentas()
  const filaATrasUser = (cuentasTrasUser.json ?? []).find((row) => row.id === cuentaA?.id)
  const filaBTrasUser = (cuentasTrasUser.json ?? []).find((row) => row.id === cuentaB?.id)

  check(
    'User no puede editar ni eliminar cuentas bancarias por RLS',
    filaATrasUser?.activo === true && Boolean(filaBTrasUser),
    `${filaATrasUser?.activo}/${Boolean(filaBTrasUser)}`,
  )

  const cuentasUserReorder = await rpc(
    'reorder_cuenta_bancaria',
    { p_cuenta_bancaria_id: cuentaA?.id, p_action: 'up' },
    userToken,
  )
  check(
    'User no puede reordenar cuentas bancarias (42501)',
    isRejected(cuentasUserReorder, '42501'),
    errorDetail(cuentasUserReorder),
  )

  const cuentasAnon = await request('/rest/v1/cuentas_bancarias?select=id')
  const cuentasAnonReorder = await rpc(
    'reorder_cuenta_bancaria',
    { p_cuenta_bancaria_id: cuentaA?.id, p_action: 'up' },
    null,
  )
  check(
    'anon no puede leer ni reordenar cuentas bancarias (42501)',
    [401, 403].includes(cuentasAnon.status) &&
      /42501|permission denied/i.test(cuentasAnon.text) &&
      [401, 403].includes(cuentasAnonReorder.status),
    errorDetail(cuentasAnon),
  )

  // Pagos: creación transaccional y reglas financieras ------------------------

  const itemPayload = (precio = 50000, cantidad = 2) => [
    { producto_id: productoId, variante_id: variante.id, precio, cantidad },
  ]
  const pagoInsert = (cuentaId, monto, fecha) => ({
    op: 'insert',
    cuenta_bancaria_id: cuentaId,
    monto,
    fecha_pago: fecha,
  })
  const listarPagos = (pedidoId, token = adminToken) =>
    request(
      `/rest/v1/pagos?pedido_id=eq.${pedidoId}&select=id,cuenta_bancaria_id,monto,fecha_pago,created_by,updated_by&order=created_at.asc`,
      { token },
    )

  const columnasAnulado = await request(
    '/rest/v1/pagos?select=anulado,anulado_at,anulado_by&limit=1',
    { token: adminToken },
  )
  check(
    'Las columnas de anulación ya no existen en public.pagos (42703)',
    columnasAnulado.status === 400 && columnasAnulado.json?.code === '42703',
    errorDetail(columnasAnulado),
  )

  const crearPedido1 = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente pagos ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 3),
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(50000, 2),
      p_pagos: [pagoInsert(cuentaA?.id, 20000, '2026-12-10')],
    },
    adminToken,
  )
  const pedido1Id = typeof crearPedido1.json === 'string' ? crearPedido1.json : null
  if (pedido1Id) createdPedidos.push(pedido1Id)

  const pagosIniciales = pedido1Id ? await listarPagos(pedido1Id) : { json: [] }
  const pagoInicial = (pagosIniciales.json ?? [])[0] ?? null

  check(
    'Crear un pedido con un pago guarda pedido y pago en la misma transacción',
    crearPedido1.status === 200 &&
      Boolean(pedido1Id) &&
      (pagosIniciales.json ?? []).length === 1 &&
      Number(pagoInicial?.monto) === 20000 &&
      pagoInicial?.fecha_pago === '2026-12-10' &&
      pagoInicial?.cuenta_bancaria_id === cuentaA?.id &&
      pagoInicial?.created_by === adminId &&
      !('anulado' in (pagoInicial ?? {})),
    errorDetail(crearPedido1),
  )

  const items1Get = pedido1Id
    ? await request(`/rest/v1/pedido_items?pedido_id=eq.${pedido1Id}&select=id,precio,cantidad`, {
        token: adminToken,
      })
    : { json: [] }
  const item1 = (items1Get.json ?? [])[0] ?? null

  const actualizarPedido1 = (pagosOps, item = item1, pagosEliminarIds = []) =>
    rpc(
      'update_pedido_with_items',
      {
        p_pedido_id: pedido1Id,
        p_nombre_cliente: `Cliente pagos ${SUFFIX}`,
        p_telefono_cliente: TELEFONO,
        p_fecha_entrega: addDays(fechaHoy, 3),
        p_empresa_id: null,
        p_entregado: false,
        p_items: [{ id: item?.id, precio: Number(item?.precio), cantidad: Number(item?.cantidad) }],
        p_pagos: pagosOps,
        p_pagos_eliminar_ids: pagosEliminarIds,
      },
      adminToken,
    )

  const agregarEfectivo = await actualizarPedido1([
    pagoInsert(efectivo?.id, 15000, '2026-12-11'),
  ])
  const pagosConDos = await listarPagos(pedido1Id)
  const filasConDos = pagosConDos.json ?? []
  const sumaDos = filasConDos.reduce((total, row) => total + Number(row.monto), 0)

  check(
    'Un pedido admite varios pagos registrados con cuentas distintas, incluida EFECTIVO',
    [200, 204].includes(agregarEfectivo.status) &&
      filasConDos.length === 2 &&
      sumaDos === 35000 &&
      filasConDos.some((row) => row.cuenta_bancaria_id === efectivo?.id),
    errorDetail(agregarEfectivo),
  )

  const sobrepago = await actualizarPedido1([pagoInsert(efectivo?.id, 70000, '2026-12-12')])
  const pagosTrasSobrepago = await listarPagos(pedido1Id)
  const sumaTrasSobrepago = (pagosTrasSobrepago.json ?? []).reduce(
    (total, row) => total + Number(row.monto),
    0,
  )

  check(
    'Un pago que supera el saldo pendiente se rechaza sin efectos parciales (23514)',
    isRejected(sobrepago, '23514') &&
      (pagosTrasSobrepago.json ?? []).length === 2 &&
      sumaTrasSobrepago === 35000,
    errorDetail(sobrepago),
  )

  const omitirPagos = await actualizarPedido1([])
  const pagosTrasOmitir = await listarPagos(pedido1Id)
  check(
    'Los pagos omitidos en el payload de edición no se modifican ni eliminan',
    [200, 204].includes(omitirPagos.status) && (pagosTrasOmitir.json ?? []).length === 2,
    errorDetail(omitirPagos),
  )

  const nombreSobrepago = `CLIENTE SOBREPAGO ${SUFFIX}`
  const crearSobrepago = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: nombreSobrepago,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(10000, 1),
      p_pagos: [pagoInsert(efectivo?.id, 20000, '2026-12-10')],
    },
    adminToken,
  )
  const pedidoSobrepagoGet = await request(
    `/rest/v1/pedidos?nombre_cliente=eq.${encodeURIComponent(nombreSobrepago)}&select=id`,
    { token: adminToken },
  )
  check(
    'Si falla el pago al crear, no queda un pedido parcial (23514)',
    isRejected(crearSobrepago, '23514') && (pedidoSobrepagoGet.json ?? []).length === 0,
    errorDetail(crearSobrepago),
  )

  const crearPagoCompleto = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente pago completo ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 1),
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(10000, 1),
      p_pagos: [pagoInsert(efectivo?.id, 10000, fechaHoy)],
    },
    adminToken,
  )
  const pedido2Id = typeof crearPagoCompleto.json === 'string' ? crearPagoCompleto.json : null
  if (pedido2Id) createdPedidos.push(pedido2Id)

  const pagosPedido2 = pedido2Id ? await listarPagos(pedido2Id) : { json: [] }
  const pagoPedido2 = (pagosPedido2.json ?? [])[0] ?? null
  const sumaPedido2 = (pagosPedido2.json ?? []).reduce(
    (total, row) => total + Number(row.monto),
    0,
  )

  check(
    'Un pago completo deja el saldo pendiente en cero',
    crearPagoCompleto.status === 200 && Boolean(pedido2Id) && sumaPedido2 === 10000,
    errorDetail(crearPagoCompleto),
  )

  const crearConPago = (overrides = {}) =>
    rpc(
      'create_pedido_with_items',
      {
        p_nombre_cliente: `Cliente rechazo ${SUFFIX} ${Math.random().toString(36).slice(2, 6)}`,
        p_telefono_cliente: TELEFONO,
        p_fecha_entrega: fechaHoy,
        p_empresa_id: null,
        p_entregado: false,
        p_items: itemPayload(10000, 1),
        p_pagos: [pagoInsert(efectivo?.id, 1000, '2026-12-10')],
        ...overrides,
      },
      adminToken,
    )

  const montoCero = await crearConPago({
    p_pagos: [pagoInsert(efectivo?.id, 0, '2026-12-10')],
  })
  check('Se rechaza un pago de monto cero (23514)', isRejected(montoCero, '23514'), errorDetail(montoCero))

  const montoNegativo = await crearConPago({
    p_pagos: [pagoInsert(efectivo?.id, -100, '2026-12-10')],
  })
  check('Se rechaza un pago de monto negativo (23514)', isRejected(montoNegativo, '23514'), errorDetail(montoNegativo))

  const montoDecimal = await crearConPago({
    p_pagos: [pagoInsert(efectivo?.id, 100.5, '2026-12-10')],
  })
  check('Se rechaza un pago con decimales (23514)', isRejected(montoDecimal, '23514'), errorDetail(montoDecimal))

  const cuentaInexistente = await crearConPago({
    p_pagos: [pagoInsert('00000000-0000-4000-8000-000000000000', 1000, '2026-12-10')],
  })
  check(
    'Se rechaza un pago con una cuenta inexistente (23503)',
    isRejected(cuentaInexistente, '23503'),
    errorDetail(cuentaInexistente),
  )

  const nombreInactiva = `CLIENTE INACTIVA ${SUFFIX}`
  const cuentaInactivaPago = await crearConPago({
    p_nombre_cliente: nombreInactiva,
    p_pagos: [pagoInsert(cuentaB?.id, 1000, '2026-12-10')],
  })
  const pedidoInactivaGet = await request(
    `/rest/v1/pedidos?nombre_cliente=eq.${encodeURIComponent(nombreInactiva)}&select=id`,
    { token: adminToken },
  )
  check(
    'Se rechaza una cuenta inactiva para pagos nuevos sin dejar pedido (23514)',
    isRejected(cuentaInactivaPago, '23514') && (pedidoInactivaGet.json ?? []).length === 0,
    errorDetail(cuentaInactivaPago),
  )

  const fechaInvalida = await crearConPago({
    p_pagos: [pagoInsert(efectivo?.id, 1000, '10-12-2026')],
  })
  check(
    'Se rechaza una fecha de pago con formato inválido (22023)',
    isRejected(fechaInvalida, '22023'),
    errorDetail(fechaInvalida),
  )

  const pagosActuales = await listarPagos(pedido1Id)
  const filasActuales = pagosActuales.json ?? []
  const pagoRut = filasActuales.find((row) => Number(row.monto) === 20000) ?? null
  const pagoEfectivo =
    filasActuales.find((row) => row.cuenta_bancaria_id === efectivo?.id) ?? null

  const editarPago = pagoRut
    ? await actualizarPedido1([
        {
          op: 'update',
          id: pagoRut.id,
          cuenta_bancaria_id: cuentaA?.id,
          monto: 25000,
          fecha_pago: '2026-12-09',
        },
      ])
    : { status: 0, json: null, text: '' }
  const pagosTrasEditar = await listarPagos(pedido1Id)
  const pagoRutEditado =
    (pagosTrasEditar.json ?? []).find((row) => row.id === pagoRut?.id) ?? null

  check(
    'Editar un pago actualiza monto, fecha y usuario sin duplicar el registro',
    [200, 204].includes(editarPago.status) &&
      (pagosTrasEditar.json ?? []).length === 2 &&
      Number(pagoRutEditado?.monto) === 25000 &&
      pagoRutEditado?.fecha_pago === '2026-12-09' &&
      pagoRutEditado?.updated_by === adminId,
    errorDetail(editarPago),
  )

  const eliminarPago = pagoEfectivo
    ? await actualizarPedido1([], item1, [pagoEfectivo.id])
    : { status: 0, json: null, text: '' }
  const pagosTrasEliminar = await listarPagos(pedido1Id)
  const filasTrasEliminar = pagosTrasEliminar.json ?? []
  const pagoEliminadoRestante =
    filasTrasEliminar.find((row) => row.id === pagoEfectivo?.id) ?? null
  const sumaTrasEliminar = filasTrasEliminar.reduce(
    (total, row) => total + Number(row.monto),
    0,
  )

  check(
    'Eliminar un pago persistido lo borra físicamente al guardar el pedido y lo excluye del total abonado',
    [200, 204].includes(eliminarPago.status) &&
      filasTrasEliminar.length === 1 &&
      !pagoEliminadoRestante &&
      sumaTrasEliminar === 25000,
    errorDetail(eliminarPago),
  )

  const eliminarPagoAjeno = pagoPedido2
    ? await actualizarPedido1([], item1, [pagoPedido2.id])
    : { status: 0, json: null, text: '' }
  const pagosPedido2TrasIntento = pedido2Id
    ? await listarPagos(pedido2Id)
    : { json: [] }
  check(
    'No se puede eliminar un pago de otro pedido (22023) y el pago permanece',
    isRejected(eliminarPagoAjeno, '22023') &&
      (pagosPedido2TrasIntento.json ?? []).length === 1,
    errorDetail(eliminarPagoAjeno),
  )

  const eliminarPagoDuplicado = pagoRut
    ? await actualizarPedido1([], item1, [pagoRut.id, pagoRut.id])
    : { status: 0, json: null, text: '' }
  const pagosTrasDuplicado = await listarPagos(pedido1Id)
  check(
    'No se admiten UUID repetidos en la lista de eliminación (22023)',
    isRejected(eliminarPagoDuplicado, '22023') &&
      (pagosTrasDuplicado.json ?? []).length === 1,
    errorDetail(eliminarPagoDuplicado),
  )

  const eliminarConSobrepago = pagoRut
    ? await actualizarPedido1(
        [pagoInsert(efectivo?.id, 999999, '2026-12-12')],
        item1,
        [pagoRut.id],
      )
    : { status: 0, json: null, text: '' }
  const pagosTrasRollback = await listarPagos(pedido1Id)
  check(
    'Si falla la inserción, la eliminación del pago se revierte (23514)',
    isRejected(eliminarConSobrepago, '23514') &&
      (pagosTrasRollback.json ?? []).length === 1 &&
      Number((pagosTrasRollback.json ?? [])[0]?.monto) === 25000,
    errorDetail(eliminarConSobrepago),
  )

  const escribirPagoDirecto = await request(`/rest/v1/pagos?id=eq.${pagoRut?.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { monto: 1 },
  })
  check(
    'authenticated no puede actualizar pagos directamente (42501)',
    [401, 403].includes(escribirPagoDirecto.status) &&
      /42501|permission denied/i.test(escribirPagoDirecto.text),
    errorDetail(escribirPagoDirecto),
  )

  const eliminarPagoDirecto = await request(`/rest/v1/pagos?id=eq.${pagoRut?.id}`, {
    method: 'DELETE',
    token: adminToken,
  })
  check(
    'authenticated no puede eliminar pagos directamente (42501)',
    [401, 403].includes(eliminarPagoDirecto.status) &&
      /42501|permission denied/i.test(eliminarPagoDirecto.text),
    errorDetail(eliminarPagoDirecto),
  )

  const eliminarPedidoConPagos = await rpc(
    'delete_pedido',
    { p_pedido_id: pedido1Id },
    adminToken,
  )
  check(
    'Un pedido con pagos registrados no puede eliminarse (23503)',
    isRejected(eliminarPedidoConPagos, '23503'),
    errorDetail(eliminarPedidoConPagos),
  )

  const eliminarCuentaConPagos = await request(
    `/rest/v1/cuentas_bancarias?id=eq.${cuentaA?.id}`,
    { method: 'DELETE', token: adminToken },
  )
  check(
    'Una cuenta con pagos registrados no puede eliminarse (23503)',
    isConflict(eliminarCuentaConPagos, '23503'),
    errorDetail(eliminarCuentaConPagos),
  )

  // Consultas agregadas, permisos y ajuste del total --------------------------

  const conPagosAdmin = await rpc('cuentas_bancarias_con_pagos', {}, adminToken)
  const conPagosManager = await rpc('cuentas_bancarias_con_pagos', {}, managerToken)
  const conPagosUser = await rpc('cuentas_bancarias_con_pagos', {}, userToken)
  const conPagosAnon = await rpc('cuentas_bancarias_con_pagos', {}, null)

  check(
    'cuentas_bancarias_con_pagos devuelve las cuentas con pagos a Admin y Manager',
    conPagosAdmin.status === 200 &&
      (conPagosAdmin.json ?? []).some((row) => row.cuenta_bancaria_id === cuentaA?.id) &&
      conPagosManager.status === 200,
    errorDetail(conPagosAdmin),
  )
  check(
    'User y anon no pueden ejecutar cuentas_bancarias_con_pagos (42501)',
    isRejected(conPagosUser, '42501') && isRejected(conPagosAnon, '42501'),
    `${errorDetail(conPagosUser)} / ${errorDetail(conPagosAnon)}`,
  )

  const totalInferior = await actualizarPedido1([], { ...item1, precio: 5000, cantidad: 1 })
  const itemTrasRechazo = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedido1Id}&select=precio,cantidad`,
    { token: adminToken },
  )
  check(
    'No se puede guardar un total inferior al total abonado (23514)',
    isRejected(totalInferior, '23514') &&
      Number((itemTrasRechazo.json ?? [])[0]?.precio) === 50000,
    errorDetail(totalInferior),
  )

  // Cuenta y pedido quedan libres tras eliminar físicamente su pago ----------

  const CUENTA_FISICA = `cuenta fisica ${SUFFIX}`
  const cuentaFisicaCreated = await request('/rest/v1/cuentas_bancarias', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: {
      nombre: CUENTA_FISICA,
      banco: 'Banco BICE',
      tipo_cuenta: 'Cuenta de Ahorro',
      numero_cuenta: '777',
      rut_titular: '9.999.999-9',
      nombre_titular: 'Temporal Fisica',
    },
  })
  const cuentaFisica = Array.isArray(cuentaFisicaCreated.json)
    ? cuentaFisicaCreated.json[0]
    : null
  if (cuentaFisica?.id) createdCuentas.push(cuentaFisica.id)

  const crearPedidoFisico = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente fisico ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 4),
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(10000, 1),
      p_pagos: [pagoInsert(cuentaFisica?.id, 5000, '2026-12-10')],
    },
    adminToken,
  )
  const pedidoFisicoId = typeof crearPedidoFisico.json === 'string' ? crearPedidoFisico.json : null
  if (pedidoFisicoId) createdPedidos.push(pedidoFisicoId)

  const pagosFisicos = pedidoFisicoId ? await listarPagos(pedidoFisicoId) : { json: [] }
  const pagoFisico = (pagosFisicos.json ?? [])[0] ?? null
  const itemsFisicos = pedidoFisicoId
    ? await request(
        `/rest/v1/pedido_items?pedido_id=eq.${pedidoFisicoId}&select=id,precio,cantidad`,
        { token: adminToken },
      )
    : { json: [] }
  const itemFisico = (itemsFisicos.json ?? [])[0] ?? null

  const eliminarPagoFisico = pagoFisico
    ? await rpc(
        'update_pedido_with_items',
        {
          p_pedido_id: pedidoFisicoId,
          p_nombre_cliente: `Cliente fisico ${SUFFIX}`,
          p_telefono_cliente: TELEFONO,
          p_fecha_entrega: addDays(fechaHoy, 4),
          p_empresa_id: null,
          p_entregado: false,
          p_items: [
            {
              id: itemFisico?.id,
              precio: Number(itemFisico?.precio),
              cantidad: Number(itemFisico?.cantidad),
            },
          ],
          p_pagos: [],
          p_pagos_eliminar_ids: [pagoFisico.id],
        },
        adminToken,
      )
    : { status: 0, json: null, text: '' }

  const pagosFisicosTrasEliminar = pedidoFisicoId
    ? await listarPagos(pedidoFisicoId)
    : { json: [] }
  check(
    'Guardar el pedido elimina físicamente el pago del pedido nuevo',
    Boolean(pagoFisico?.id) &&
      [200, 204].includes(eliminarPagoFisico.status) &&
      (pagosFisicosTrasEliminar.json ?? []).length === 0,
    errorDetail(eliminarPagoFisico),
  )

  const conPagosTrasFisico = await rpc('cuentas_bancarias_con_pagos', {}, adminToken)
  check(
    'La cuenta deja de aparecer en cuentas_bancarias_con_pagos al no tener pagos reales',
    cuentaFisica?.id != null &&
      !(conPagosTrasFisico.json ?? []).some(
        (row) => row.cuenta_bancaria_id === cuentaFisica.id,
      ),
    errorDetail(conPagosTrasFisico),
  )

  const eliminarCuentaFisica = cuentaFisica?.id
    ? await deleteRow('cuentas_bancarias', cuentaFisica.id)
    : { status: 0, json: null, text: '' }
  const cuentasTrasFisica = await listarCuentas()
  check(
    'Una cuenta sin pagos reales puede eliminarse tras eliminar su pago',
    [200, 204].includes(eliminarCuentaFisica.status) &&
      !(cuentasTrasFisica.json ?? []).some((row) => row.id === cuentaFisica?.id),
    errorDetail(eliminarCuentaFisica),
  )

  const eliminarPedidoFisico = pedidoFisicoId
    ? await rpc('delete_pedido', { p_pedido_id: pedidoFisicoId }, adminToken)
    : { status: 0, json: null, text: '' }
  const pedidoFisicoRestante = pedidoFisicoId
    ? await request(`/rest/v1/pedidos?id=eq.${pedidoFisicoId}&select=id`, { token: adminToken })
    : { json: [] }
  check(
    'Un pedido sin pagos puede eliminarse tras eliminar físicamente sus pagos',
    [200, 204].includes(eliminarPedidoFisico.status) &&
      (pedidoFisicoRestante.json ?? []).length === 0,
    errorDetail(eliminarPedidoFisico),
  )

  // Manager: registrar y eliminar pagos --------------------------------------

  const crearManager = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente manager ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 2),
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(10000, 1),
      p_pagos: [pagoInsert(efectivo?.id, 5000, fechaHoy)],
    },
    managerToken,
  )
  const pedidoManagerId = typeof crearManager.json === 'string' ? crearManager.json : null
  if (pedidoManagerId) createdPedidos.push(pedidoManagerId)

  const pagosManager = pedidoManagerId
    ? await listarPagos(pedidoManagerId, adminToken)
    : { json: [] }
  const pagoManager = (pagosManager.json ?? [])[0] ?? null

  check(
    'Manager puede crear un pedido con un pago',
    crearManager.status === 200 &&
      Boolean(pedidoManagerId) &&
      pagoManager?.created_by === managerId,
    errorDetail(crearManager),
  )

  const itemsManager = pedidoManagerId
    ? await request(`/rest/v1/pedido_items?pedido_id=eq.${pedidoManagerId}&select=id,precio,cantidad`, {
        token: adminToken,
      })
    : { json: [] }
  const itemManager = (itemsManager.json ?? [])[0] ?? null

  const eliminarManager = pagoManager
    ? await rpc(
        'update_pedido_with_items',
        {
          p_pedido_id: pedidoManagerId,
          p_nombre_cliente: `Cliente manager ${SUFFIX}`,
          p_telefono_cliente: TELEFONO,
          p_fecha_entrega: addDays(fechaHoy, 2),
          p_empresa_id: null,
          p_entregado: false,
          p_items: [
            {
              id: itemManager?.id,
              precio: Number(itemManager?.precio),
              cantidad: Number(itemManager?.cantidad),
            },
          ],
          p_pagos: [],
          p_pagos_eliminar_ids: [pagoManager.id],
        },
        managerToken,
      )
    : { status: 0, json: null, text: '' }
  const pagosManagerFinal = pedidoManagerId
    ? await listarPagos(pedidoManagerId, adminToken)
    : { json: [] }

  check(
    'Manager puede eliminar físicamente un pago al editar el pedido',
    [200, 204].includes(eliminarManager.status) &&
      (pagosManagerFinal.json ?? []).length === 0,
    errorDetail(eliminarManager),
  )

  // User y anónimo sobre pagos -----------------------------------------------

  const pagosUser = await listarPagos(pedido1Id, userToken)
  check(
    'User no puede ver pagos por RLS',
    pagosUser.status === 200 && (pagosUser.json ?? []).length === 0,
    errorDetail(pagosUser),
  )

  const crearUserRpc = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente user ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: itemPayload(10000, 1),
      p_pagos: [],
    },
    userToken,
  )
  check(
    'User no puede crear pedidos ni pagos (42501)',
    isRejected(crearUserRpc, '42501'),
    errorDetail(crearUserRpc),
  )

  const actualizarUserRpc = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedido1Id,
      p_nombre_cliente: `Cliente pagos ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 3),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        { id: item1?.id, precio: Number(item1?.precio), cantidad: Number(item1?.cantidad) },
      ],
      p_pagos: [],
    },
    userToken,
  )
  check(
    'User no puede editar pagos mediante la RPC de pedidos (42501)',
    isRejected(actualizarUserRpc, '42501'),
    errorDetail(actualizarUserRpc),
  )

  const pagosAnon = await request('/rest/v1/pagos?select=id')
  check(
    'anon no puede leer pagos (42501)',
    [401, 403].includes(pagosAnon.status) && /42501|permission denied/i.test(pagosAnon.text),
    errorDetail(pagosAnon),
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
    console.log(
      'Limpieza: datos temporales eliminados; los pedidos y cuentas con pagos se conservan por ON DELETE RESTRICT.',
    )

    if (failures.length > 0) process.exitCode = 1
  })
