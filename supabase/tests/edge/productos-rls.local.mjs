// Pruebas de integración LOCALES del módulo Productos (RLS, RPC transaccionales,
// invariantes y triggers) sobre el stack local de Supabase.
// Requiere: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
//
// Solo acepta 127.0.0.1:54321, localhost o ::1. No imprime tokens ni contraseñas.
// Crea cuentas temporales y datos de catálogo aislados, y los elimina al final.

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
const MANAGER_PASSWORD = `Prod-${crypto.randomUUID()}!`
const USER_PASSWORD = `Prod-${crypto.randomUUID()}!`

const SUFFIX = crypto.randomUUID().slice(0, 8).toLowerCase()
const MANAGER_EMAIL = `productos-manager-${SUFFIX}@prismar.test`
const USER_EMAIL = `productos-user-${SUFFIX}@prismar.test`

const TALLA_A = `talla-a-${SUFFIX}`
const TALLA_B = `talla-b-${SUFFIX}`
const TALLA_C = `talla-c-${SUFFIX}`
const EMPRESA_NAME = `colegio ${SUFFIX}`
const TIPO_NAME = `tipo ${SUFFIX}`
const PRODUCTO_NAME = `falda ${SUFFIX}`
const PRODUCTO_MANAGER = `polera ${SUFFIX}`
const PRODUCTO_UNIQUE = `sin variantes ${SUFFIX}`

const results = []
const authUserIds = []
const createdProductos = []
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

async function deleteRow(table, id) {
  if (!adminToken) return

  await request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  }).catch(() => undefined)
}

async function cleanup() {
  for (const id of createdProductos.reverse()) await deleteRow('productos', id)
  for (const id of createdTallas.reverse()) await deleteRow('tallas', id)
  for (const id of createdEmpresas.reverse()) await deleteRow('empresas', id)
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
    apellido: 'Productos',
    email: ADMIN_EMAIL,
  })

  const managerId = await ensureAuthUser(MANAGER_EMAIL, MANAGER_PASSWORD)
  await upsertProfile({
    id: managerId,
    role: 'manager',
    nombre: 'Manager',
    apellido: 'Productos',
    email: MANAGER_EMAIL,
  })

  const userId = await ensureAuthUser(USER_EMAIL, USER_PASSWORD)
  await upsertProfile({
    id: userId,
    role: 'user',
    nombre: 'Usuario',
    apellido: 'Productos',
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

  // Catálogos aislados -------------------------------------------------------

  const tallaIds = {}

  for (const [key, nombre] of [
    ['a', TALLA_A],
    ['b', TALLA_B],
    ['c', TALLA_C],
  ]) {
    const created = await request('/rest/v1/tallas', {
      method: 'POST',
      token: adminToken,
      prefer: 'return=representation',
      body: { nombre },
    })
    const row = Array.isArray(created.json) ? created.json[0] : null

    if (!row?.id) throw new Error(`No se pudo crear la talla ${nombre}.`)

    createdTallas.push(row.id)
    tallaIds[key] = row.id
    check(
      `Se crea la talla ${key.toUpperCase()} normalizada`,
      created.status === 201 && row.nombre === nombre.toUpperCase(),
      errorDetail(created),
    )
  }

  const empresaCreated = await request('/rest/v1/empresas', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: EMPRESA_NAME },
  })
  const empresaRow = Array.isArray(empresaCreated.json) ? empresaCreated.json[0] : null
  if (!empresaRow?.id) throw new Error('No se pudo crear la empresa de prueba.')
  createdEmpresas.push(empresaRow.id)

  const tipoCreated = await request('/rest/v1/tipo_prenda', {
    method: 'POST',
    token: adminToken,
    prefer: 'return=representation',
    body: { nombre: TIPO_NAME, medidas: ['cintura'] },
  })
  const tipoRow = Array.isArray(tipoCreated.json) ? tipoCreated.json[0] : null
  if (!tipoRow?.id) throw new Error('No se pudo crear el tipo de prenda de prueba.')
  createdTipos.push(tipoRow.id)

  check(
    'Se crean la empresa y el tipo de prenda de prueba',
    Boolean(empresaRow?.id && tipoRow?.id),
    errorDetail(empresaCreated),
  )

  // Admin: creación transaccional ------------------------------------------

  const variantesAdmin = [
    { talla_id: tallaIds.a, precio: 10000, stock: 4 },
    { talla_id: tallaIds.b, precio: 12000, stock: null },
    { talla_id: tallaIds.c, precio: 15000, stock: 0 },
  ]

  const crearProducto = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: ` ${PRODUCTO_NAME} `,
      p_tipo_prenda_id: tipoRow.id,
      p_empresa_id: empresaRow.id,
      p_variantes: variantesAdmin,
    },
  })

  const productoId = typeof crearProducto.json === 'string' ? crearProducto.json : null
  if (productoId) createdProductos.push(productoId)

  check(
    'Admin crea un producto con tres variantes mediante la RPC',
    crearProducto.status === 200 && Boolean(productoId),
    errorDetail(crearProducto),
  )

  if (!productoId) throw new Error('La RPC de creación no devolvió el id del producto.')

  const productoGet = await request(
    `/rest/v1/productos?select=id,nombre,activo,tipo_prenda_id,empresa_id,updated_at&id=eq.${productoId}`,
    { token: adminToken },
  )
  const productoRow = productoGet.json?.[0] ?? null

  check(
    'El nombre del producto se guarda en UPPERCASE',
    productoGet.status === 200 && productoRow?.nombre === PRODUCTO_NAME.toUpperCase(),
    errorDetail(productoGet),
  )

  check(
    'El producto expone tipo de prenda y empresa asignados',
    productoRow?.tipo_prenda_id === tipoRow.id && productoRow?.empresa_id === empresaRow.id,
    errorDetail(productoGet),
  )

  const variantesGet = await request(
    `/rest/v1/producto_variantes?select=id,talla_id,precio,stock&producto_id=eq.${productoId}&order=precio.asc`,
    { token: adminToken },
  )
  const variantesRows = Array.isArray(variantesGet.json) ? variantesGet.json : []

  check(
    'El producto conserva sus tres variantes, precios y stock',
    variantesGet.status === 200 &&
      variantesRows.length === 3 &&
      variantesRows[0].precio === 10000 &&
      variantesRows[1].stock === null &&
      variantesRows[2].stock === 0,
    errorDetail(variantesGet),
  )

  const varianteIds = variantesRows.map((row) => row.id)

  // Validaciones transaccionales -------------------------------------------

  const nombreDuplicado = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: PRODUCTO_NAME,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000 }],
    },
  })
  check(
    'PostgreSQL rechaza un nombre de producto duplicado (23505)',
    nombreDuplicado.status === 409 && nombreDuplicado.json?.code === '23505',
    errorDetail(nombreDuplicado),
  )

  const tallaDuplicada = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: `duplicada ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [
        { talla_id: tallaIds.a, precio: 1000 },
        { talla_id: tallaIds.a, precio: 2000 },
      ],
    },
  })
  check(
    'La RPC rechaza la misma talla repetida (23505)',
    tallaDuplicada.status === 409 && tallaDuplicada.json?.code === '23505',
    errorDetail(tallaDuplicada),
  )

  const sinVariantes = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: PRODUCTO_UNIQUE,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [],
    },
  })
  check(
    'La RPC rechaza un producto sin variantes (23514)',
    [400, 422].includes(sinVariantes.status) && sinVariantes.json?.code === '23514',
    errorDetail(sinVariantes),
  )

  const precioNegativo = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: `negativo ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: -10 }],
    },
  })
  check(
    'La RPC rechaza un precio negativo (23514)',
    [400, 422].includes(precioNegativo.status) && precioNegativo.json?.code === '23514',
    errorDetail(precioNegativo),
  )

  const stockNegativo = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: `stock negativo ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000, stock: -1 }],
    },
  })
  check(
    'La RPC rechaza un stock negativo (23514)',
    [400, 422].includes(stockNegativo.status) && stockNegativo.json?.code === '23514',
    errorDetail(stockNegativo),
  )

  const campoExtra = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: `campo extra ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000, extra: true }],
    },
  })
  check(
    'La RPC rechaza campos no permitidos (22023)',
    [400, 422].includes(campoExtra.status) && campoExtra.json?.code === '22023',
    errorDetail(campoExtra),
  )

  // Manager: crea, edita y no elimina ---------------------------------------

  const crearManager = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: managerToken,
    body: {
      p_nombre: PRODUCTO_MANAGER,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.b, precio: 20000, stock: 2 }],
    },
  })
  const productoManagerId = typeof crearManager.json === 'string' ? crearManager.json : null
  if (productoManagerId) createdProductos.push(productoManagerId)

  check(
    'Manager crea un producto mediante la RPC',
    crearManager.status === 200 && Boolean(productoManagerId),
    errorDetail(crearManager),
  )

  const listadoOrdenado = await request(
    '/rest/v1/productos?select=nombre&order=updated_at.desc,created_at.desc,id.desc',
    { token: adminToken },
  )
  check(
    'El listado REST ordena por updated_at DESC',
    listadoOrdenado.status === 200 &&
      listadoOrdenado.json?.[0]?.nombre === PRODUCTO_MANAGER.toUpperCase(),
    errorDetail(listadoOrdenado),
  )

  const actualizarManager = await request('/rest/v1/rpc/update_producto_with_variantes', {
    method: 'POST',
    token: managerToken,
    body: {
      p_producto_id: productoId,
      p_nombre: PRODUCTO_NAME,
      p_tipo_prenda_id: tipoRow.id,
      p_empresa_id: empresaRow.id,
      p_variantes: variantesRows.map((row) => ({
        id: row.id,
        talla_id: row.talla_id,
        precio: row.precio + 500,
        stock: row.stock,
      })),
    },
  })
  check(
    'Manager edita precios con la RPC transaccional',
    [200, 204].includes(actualizarManager.status),
    errorDetail(actualizarManager),
  )

  const eliminarVarianteManager = await request(
    '/rest/v1/rpc/update_producto_with_variantes',
    {
      method: 'POST',
      token: managerToken,
      body: {
        p_producto_id: productoId,
        p_nombre: PRODUCTO_NAME,
        p_tipo_prenda_id: tipoRow.id,
        p_empresa_id: empresaRow.id,
        p_variantes: variantesRows.slice(0, 2).map((row) => ({
          id: row.id,
          talla_id: row.talla_id,
          precio: row.precio,
          stock: row.stock,
        })),
      },
    },
  )
  check(
    'Manager no puede eliminar variantes mediante la RPC (42501)',
    eliminarVarianteManager.status === 403 && eliminarVarianteManager.json?.code === '42501',
    errorDetail(eliminarVarianteManager),
  )

  const deleteProductoManager = await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'DELETE',
    token: managerToken,
    prefer: 'return=representation',
  })
  check(
    'Manager no puede eliminar productos por REST (0 filas)',
    [200, 204].includes(deleteProductoManager.status) &&
      (!Array.isArray(deleteProductoManager.json) || deleteProductoManager.json.length === 0),
    errorDetail(deleteProductoManager),
  )

  const deleteVarianteManager = await request(
    `/rest/v1/producto_variantes?id=eq.${varianteIds[0]}`,
    { method: 'DELETE', token: managerToken, prefer: 'return=representation' },
  )
  check(
    'Manager no puede eliminar variantes por REST (0 filas)',
    [200, 204].includes(deleteVarianteManager.status) &&
      (!Array.isArray(deleteVarianteManager.json) || deleteVarianteManager.json.length === 0),
    errorDetail(deleteVarianteManager),
  )

  const productoTrasManager = await request(
    `/rest/v1/productos?id=eq.${productoId}&select=id`,
    { token: adminToken },
  )
  const variantesTrasManager = await request(
    `/rest/v1/producto_variantes?producto_id=eq.${productoId}&select=id`,
    { token: adminToken },
  )
  check(
    'El producto y sus variantes permanecen intactos tras los intentos del Manager',
    productoTrasManager.json?.length === 1 && variantesTrasManager.json?.length === 3,
    errorDetail(productoTrasManager),
  )

  // Triggers de fecha -------------------------------------------------------

  const antesUpdatedAt = await request(
    `/rest/v1/productos?id=eq.${productoId}&select=updated_at`,
    { token: adminToken },
  )
  const actualizarVariante = await request(`/rest/v1/producto_variantes?id=eq.${varianteIds[0]}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { precio: 11000 },
  })
  const despuesUpdatedAt = await request(
    `/rest/v1/productos?id=eq.${productoId}&select=updated_at`,
    { token: adminToken },
  )
  check(
    'Modificar el precio de una variante actualiza updated_at del producto',
    actualizarVariante.status === 200 &&
      new Date(despuesUpdatedAt.json?.[0]?.updated_at) >
        new Date(antesUpdatedAt.json?.[0]?.updated_at),
    errorDetail(actualizarVariante),
  )

  // Desactivación y reactivación -------------------------------------------

  const desactivar = await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { activo: false },
  })
  check(
    'Admin desactiva el producto sin borrar datos',
    desactivar.status === 200 && desactivar.json?.[0]?.activo === false,
    errorDetail(desactivar),
  )

  const duplicadoInactivo = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: adminToken,
    body: {
      p_nombre: PRODUCTO_NAME,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000 }],
    },
  })
  check(
    'Un producto inactivo conserva su nombre único (23505)',
    duplicadoInactivo.status === 409 && duplicadoInactivo.json?.code === '23505',
    errorDetail(duplicadoInactivo),
  )

  const reactivar = await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { activo: true },
  })
  check(
    'Admin reactiva el producto',
    reactivar.status === 200 && reactivar.json?.[0]?.activo === true,
    errorDetail(reactivar),
  )

  // FK ON DELETE RESTRICT ---------------------------------------------------

  const deleteTallaEnUso = await request(`/rest/v1/tallas?id=eq.${tallaIds.a}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  })
  check(
    'No se puede eliminar una talla utilizada por una variante (23503)',
    deleteTallaEnUso.status === 409 && deleteTallaEnUso.json?.code === '23503',
    errorDetail(deleteTallaEnUso),
  )

  const deleteEmpresaEnUso = await request(`/rest/v1/empresas?id=eq.${empresaRow.id}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  })
  check(
    'No se puede eliminar una empresa utilizada por un producto (23503)',
    deleteEmpresaEnUso.status === 409 && deleteEmpresaEnUso.json?.code === '23503',
    errorDetail(deleteEmpresaEnUso),
  )

  // User y anónimo ----------------------------------------------------------

  const userProductos = await request('/rest/v1/productos?select=id', { token: userToken })
  check(
    'User no ve productos (RLS devuelve 0 filas)',
    userProductos.status === 200 &&
      Array.isArray(userProductos.json) &&
      userProductos.json.length === 0,
    errorDetail(userProductos),
  )

  const userRpc = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    token: userToken,
    body: {
      p_nombre: `user ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000 }],
    },
  })
  check(
    'User no puede ejecutar la RPC de creación (42501)',
    [401, 403].includes(userRpc.status) && /42501|permission denied/i.test(userRpc.text),
    errorDetail(userRpc),
  )

  const userInsert = await request('/rest/v1/productos', {
    method: 'POST',
    token: userToken,
    body: { nombre: `user producto ${SUFFIX}` },
  })
  check(
    'User no puede insertar productos (42501)',
    [401, 403].includes(userInsert.status) && /42501|permission denied/i.test(userInsert.text),
    errorDetail(userInsert),
  )

  const anonProductos = await request('/rest/v1/productos?select=id')
  check(
    'anon no puede leer productos (42501)',
    [401, 403].includes(anonProductos.status) &&
      /42501|permission denied/i.test(anonProductos.text),
    errorDetail(anonProductos),
  )

  const anonRpc = await request('/rest/v1/rpc/create_producto_with_variantes', {
    method: 'POST',
    body: {
      p_nombre: `anon ${SUFFIX}`,
      p_tipo_prenda_id: null,
      p_empresa_id: null,
      p_variantes: [{ talla_id: tallaIds.a, precio: 1000 }],
    },
  })
  check(
    'anon no puede ejecutar la RPC de creación (42501)',
    [401, 403].includes(anonRpc.status) && /42501|permission denied/i.test(anonRpc.text),
    errorDetail(anonRpc),
  )

  // Admin: eliminación definitiva con CASCADE -------------------------------

  const eliminarProducto = await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  })
  const variantesFinal = await request(
    `/rest/v1/producto_variantes?producto_id=eq.${productoId}&select=id`,
    { token: adminToken },
  )
  const productoFinal = await request(`/rest/v1/productos?id=eq.${productoId}&select=id`, {
    token: adminToken,
  })

  check(
    'Admin elimina definitivamente el producto',
    [200, 204].includes(eliminarProducto.status),
    errorDetail(eliminarProducto),
  )
  check(
    'Las variantes se eliminan en cascada',
    productoFinal.json?.length === 0 && variantesFinal.json?.length === 0,
    errorDetail(variantesFinal),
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
    console.log('Limpieza: cuentas temporales y catálogos de prueba eliminados.')

    if (failures.length > 0) process.exitCode = 1
  })
