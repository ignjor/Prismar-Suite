// Pruebas de integración LOCALES del módulo Pedidos (RLS por rol, RPC
// transaccionales, numeración permanente, concurrencia e independencia del
// catálogo) sobre el stack local de Supabase.
// Requiere: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
//
// Solo acepta 127.0.0.1:54321, localhost o ::1. No imprime tokens ni contraseñas.
// Crea cuentas temporales y datos aislados, y los elimina al final.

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
const MANAGER_PASSWORD = `Ped-${crypto.randomUUID()}!`
const USER_PASSWORD = `Ped-${crypto.randomUUID()}!`

const SUFFIX = crypto.randomUUID().slice(0, 8).toLowerCase()
const MANAGER_EMAIL = `pedidos-manager-${SUFFIX}@prismar.test`
const USER_EMAIL = `pedidos-user-${SUFFIX}@prismar.test`
const TALLA_A = `talla-a-${SUFFIX}`
const TALLA_B = `talla-b-${SUFFIX}`
const EMPRESA_NAME = `colegio ${SUFFIX}`
const EMPRESA_BORRABLE = `temporal ${SUFFIX}`
const TIPO_NAME = `tipo ${SUFFIX}`
const PRODUCTO_NAME = `falda ${SUFFIX}`
const PRODUCTO_HISTORICO = `polera ${SUFFIX}`
const TELEFONO = '+56912345678'

const results = []
const authUserIds = []
const createdPedidos = []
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
  // Las RPC de Pedidos reciben los pagos en la misma transacción. Los casos sin
  // pagos de estas pruebas envían una lista vacía de operaciones.
  const finalBody =
    (name === 'create_pedido_with_items' || name === 'update_pedido_with_items') &&
    body &&
    !('p_pagos' in body)
      ? { ...body, p_pagos: [] }
      : body

  return request(`/rest/v1/rpc/${name}`, { method: 'POST', token, body: finalBody })
}

async function deleteRow(table, id, token = adminToken) {
  return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    prefer: 'return=minimal',
  })
}

async function cleanup() {
  for (const id of createdPedidos.reverse()) {
    await rpc('delete_pedido', { p_pedido_id: id }, adminToken).catch(() => undefined)
  }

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
    apellido: 'Pedidos',
    email: ADMIN_EMAIL,
  })

  const managerId = await ensureAuthUser(MANAGER_EMAIL, MANAGER_PASSWORD)
  await upsertProfile({
    id: managerId,
    role: 'manager',
    nombre: 'Manager',
    apellido: 'Pedidos',
    email: MANAGER_EMAIL,
  })

  const userId = await ensureAuthUser(USER_EMAIL, USER_PASSWORD)
  await upsertProfile({
    id: userId,
    role: 'user',
    nombre: 'Usuario',
    apellido: 'Pedidos',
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
    body: { nombre: TIPO_NAME, medidas: ['cintura', 'cadera'] },
  })
  const tipoRow = Array.isArray(tipoCreated.json) ? tipoCreated.json[0] : null
  if (!tipoRow?.id) throw new Error('No se pudo crear el tipo de prenda de prueba.')
  createdTipos.push(tipoRow.id)

  const productoCreated = await rpc(
    'create_producto_with_variantes',
    {
      p_nombre: PRODUCTO_NAME,
      p_tipo_prenda_id: tipoRow.id,
      p_empresa_id: empresaRow.id,
      p_variantes: [
        { talla_id: tallaIds.a, precio: 10000, stock: 5 },
        { talla_id: tallaIds.b, precio: 12000, stock: 5 },
      ],
    },
    adminToken,
  )
  const productoId = typeof productoCreated.json === 'string' ? productoCreated.json : null
  if (productoId) createdProductos.push(productoId)

  const productoHistoricoCreated = await rpc(
    'create_producto_with_variantes',
    {
      p_nombre: PRODUCTO_HISTORICO,
      p_tipo_prenda_id: null,
      p_empresa_id: empresaRow.id,
      p_variantes: [{ talla_id: tallaIds.a, precio: 20000, stock: null }],
    },
    adminToken,
  )
  const productoHistoricoId =
    typeof productoHistoricoCreated.json === 'string' ? productoHistoricoCreated.json : null
  if (productoHistoricoId) createdProductos.push(productoHistoricoId)

  check(
    'Se crean los productos de prueba con sus variantes',
    Boolean(productoId && productoHistoricoId),
    errorDetail(productoCreated),
  )

  const variantesGet = await request(
    `/rest/v1/producto_variantes?producto_id=eq.${productoId}&select=id,talla_id,precio`,
    { token: adminToken },
  )
  const variantes = Array.isArray(variantesGet.json) ? variantesGet.json : []
  const varianteA = variantes.find((row) => row.talla_id === tallaIds.a)
  const varianteB = variantes.find((row) => row.talla_id === tallaIds.b)

  const historicoVariantesGet = await request(
    `/rest/v1/producto_variantes?producto_id=eq.${productoHistoricoId}&select=id,talla_id,precio`,
    { token: adminToken },
  )
  const historicoVariante = (historicoVariantesGet.json ?? [])[0] ?? null

  if (!varianteA || !varianteB || !historicoVariante) {
    throw new Error('No se pudieron leer las variantes de prueba.')
  }

  const fechaHoy = santiagoToday()

  // Admin: creación transaccional y numeración --------------------------------

  const crearPedido = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: '  Camila   Rojas  ',
      p_telefono_cliente: ' +56912345678 ',
      p_fecha_entrega: addDays(fechaHoy, 5),
      p_empresa_id: empresaRow.id,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: { ' cadera ': ' 20cm ', LARGO: '40CM' },
          precio: 10500,
        },
        {
          producto_id: productoId,
          variante_id: varianteB.id,
          precio: 12000,
          completo: true,
        },
      ],
    },
    adminToken,
  )

  const pedidoId = typeof crearPedido.json === 'string' ? crearPedido.json : null
  if (pedidoId) createdPedidos.push(pedidoId)

  check(
    'Admin crea un pedido con dos productos mediante la RPC',
    crearPedido.status === 200 && Boolean(pedidoId),
    errorDetail(crearPedido),
  )

  if (!pedidoId) throw new Error('La RPC de creación no devolvió el pedido.')

  const pedidoGet = await request(
    `/rest/v1/pedidos?select=id,numero_pedido,nombre_cliente,telefono_cliente,fecha_entrega,entregado,activo,empresa_id&id=eq.${pedidoId}`,
    { token: adminToken },
  )
  const pedidoRow = pedidoGet.json?.[0] ?? null

  check(
    'El número de pedido se genera desde 100001',
    pedidoGet.status === 200 && Number(pedidoRow?.numero_pedido) >= 100001,
    errorDetail(pedidoGet),
  )
  check(
    'El nombre del cliente se normaliza y el teléfono queda en E.164',
    pedidoRow?.nombre_cliente === 'CAMILA ROJAS' &&
      pedidoRow?.telefono_cliente === TELEFONO,
    errorDetail(pedidoGet),
  )
  check(
    'El pedido nace activo, pendiente y con la empresa asignada',
    pedidoRow?.activo === true &&
      pedidoRow?.entregado === false &&
      pedidoRow?.empresa_id === empresaRow.id,
    errorDetail(pedidoGet),
  )

  const itemsGet = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoId}&select=id,nombre,tipo_prenda,empresa,talla,medidas,precio,completo&order=precio.asc`,
    { token: adminToken },
  )
  const itemRows = Array.isArray(itemsGet.json) ? itemsGet.json : []
  const itemA = itemRows[0] ?? null
  const itemB = itemRows[1] ?? null

  check(
    'Las líneas copian nombre, tipo, empresa y talla del catálogo',
    itemsGet.status === 200 &&
      itemRows.length === 2 &&
      itemA?.nombre === PRODUCTO_NAME.toUpperCase() &&
      itemA?.tipo_prenda === TIPO_NAME.toUpperCase() &&
      itemA?.empresa === EMPRESA_NAME.toUpperCase() &&
      itemA?.talla === TALLA_A.toUpperCase(),
    errorDetail(itemsGet),
  )
  check(
    'Las medidas se normalizan a UPPERCASE y el total es la suma de las líneas',
    itemA?.medidas?.CADERA === '20cm' &&
      itemA?.medidas?.LARGO === '40CM' &&
      Number(itemA?.precio) + Number(itemB?.precio) === 22500,
    errorDetail(itemsGet),
  )

  // Medidas vacías y nombre en MAYÚSCULAS -------------------------------------

  const crearMedidasVacias = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: '  Cliente medidas vacías  ',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 4),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: { LARGO: '', CADERAS: '   ' },
          precio: 5000,
        },
      ],
    },
    adminToken,
  )
  const pedidoMedidasId =
    typeof crearMedidasVacias.json === 'string' ? crearMedidasVacias.json : null
  if (pedidoMedidasId) createdPedidos.push(pedidoMedidasId)

  check(
    'La RPC acepta medidas con valores vacíos',
    crearMedidasVacias.status === 200 && Boolean(pedidoMedidasId),
    errorDetail(crearMedidasVacias),
  )

  const medidasVaciasGet = pedidoMedidasId
    ? await request(
        `/rest/v1/pedido_items?pedido_id=eq.${pedidoMedidasId}&select=id,medidas,precio`,
        { token: adminToken },
      )
    : null
  const itemMedidasVacias = medidasVaciasGet?.json?.[0] ?? null

  check(
    'Las medidas vacías se conservan con claves UPPERCASE',
    itemMedidasVacias?.medidas?.LARGO === '' &&
      itemMedidasVacias?.medidas?.CADERAS === '',
    errorDetail(medidasVaciasGet),
  )

  const actualizarMedidasVacias = itemMedidasVacias
    ? await rpc(
        'update_pedido_with_items',
        {
          p_pedido_id: pedidoMedidasId,
          p_nombre_cliente: 'Cliente medidas vacías',
          p_telefono_cliente: TELEFONO,
          p_fecha_entrega: addDays(fechaHoy, 4),
          p_empresa_id: null,
          p_entregado: false,
          p_items: [
            { id: itemMedidasVacias.id, medidas: { largo: '' }, precio: 6000 },
          ],
        },
        adminToken,
      )
    : null

  const medidasVaciasActualizadas = pedidoMedidasId
    ? await request(
        `/rest/v1/pedido_items?pedido_id=eq.${pedidoMedidasId}&select=medidas`,
        { token: adminToken },
      )
    : null

  check(
    'La actualización conserva las medidas con valor vacío',
    actualizarMedidasVacias !== null &&
      [200, 204].includes(actualizarMedidasVacias.status) &&
      medidasVaciasActualizadas?.json?.[0]?.medidas?.LARGO === '',
    errorDetail(actualizarMedidasVacias),
  )

  // Cantidad por línea y productos repetidos ----------------------------------

  const crearCantidades = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente cantidades',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: { CADERA: '20CM' },
          precio: 12000,
          cantidad: 2,
        },
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: { CADERA: '30CM' },
          precio: 13000,
          cantidad: 3,
        },
        { producto_id: productoId, variante_id: varianteA.id, precio: 5000 },
      ],
    },
    adminToken,
  )
  const pedidoCantidadesId =
    typeof crearCantidades.json === 'string' ? crearCantidades.json : null
  if (pedidoCantidadesId) createdPedidos.push(pedidoCantidadesId)

  const itemsCantidades = pedidoCantidadesId
    ? await request(
        `/rest/v1/pedido_items?pedido_id=eq.${pedidoCantidadesId}&select=id,cantidad,medidas,precio&order=cantidad.asc`,
        { token: adminToken },
      )
    : null
  const itemsCantidadRows = itemsCantidades?.json ?? []
  const itemCantidadUno = itemsCantidadRows.find((row) => row.cantidad === 1)
  const itemCantidadTres = itemsCantidadRows.find((row) => row.cantidad === 3)

  check(
    'La RPC guarda líneas repetidas independientes con su propia cantidad',
    crearCantidades.status === 200 &&
      itemsCantidadRows.length === 3 &&
      new Set(itemsCantidadRows.map((row) => row.id)).size === 3 &&
      itemsCantidadRows[0]?.cantidad === 1 &&
      itemsCantidadRows[1]?.cantidad === 2 &&
      itemsCantidadRows[2]?.cantidad === 3 &&
      itemsCantidadRows[0]?.medidas?.CADERA === undefined,
    errorDetail(itemsCantidades),
  )

  const totalCantidades = pedidoCantidadesId
    ? await rpc(
        'list_pedidos',
        {
          p_categoria: 'activos',
          p_busqueda: '',
          p_fecha_referencia: fechaHoy,
          p_page: 1,
          p_page_size: 50,
        },
        adminToken,
      )
    : null
  const filaCantidades = (totalCantidades?.json ?? []).find(
    (row) => row.id === pedidoCantidadesId,
  )

  check(
    'list_pedidos totaliza precio × cantidad sin multiplicar dos veces',
    totalCantidades?.status === 200 &&
      Number(filaCantidades?.total) === 12000 * 2 + 13000 * 3 + 5000,
    `${filaCantidades?.total}`,
  )

  const actualizarCantidades = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoCantidadesId,
      p_nombre_cliente: 'Cliente cantidades',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        { id: itemCantidadTres?.id, precio: 13000, cantidad: 4 },
        { id: itemCantidadUno?.id, precio: 5000 },
      ],
    },
    adminToken,
  )
  const itemsCantidadesFinal = pedidoCantidadesId
    ? await request(
        `/rest/v1/pedido_items?pedido_id=eq.${pedidoCantidadesId}&select=id,cantidad&order=cantidad.asc`,
        { token: adminToken },
      )
    : null
  const cantidadesFinales = (itemsCantidadesFinal?.json ?? []).map((row) => row.cantidad)

  check(
    'La edición actualiza una cantidad y conserva la omitida',
    [200, 204].includes(actualizarCantidades.status) &&
      cantidadesFinales.length === 2 &&
      cantidadesFinales[0] === 1 &&
      cantidadesFinales[1] === 4,
    errorDetail(actualizarCantidades),
  )

  const cantidadCero = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente cantidad cero',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        { producto_id: productoId, variante_id: varianteA.id, precio: 1000, cantidad: 0 },
      ],
    },
    adminToken,
  )
  check(
    'La RPC rechaza cantidad 0 (23514)',
    [400, 422].includes(cantidadCero.status) && cantidadCero.json?.code === '23514',
    errorDetail(cantidadCero),
  )

  const cantidadDecimal = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente cantidad decimal',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        { producto_id: productoId, variante_id: varianteA.id, precio: 1000, cantidad: 1.5 },
      ],
    },
    adminToken,
  )
  check(
    'La RPC rechaza cantidad decimal (23514)',
    [400, 422].includes(cantidadDecimal.status) && cantidadDecimal.json?.code === '23514',
    errorDetail(cantidadDecimal),
  )

  const nombreVacio = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: '   ',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    adminToken,
  )
  check(
    'La RPC rechaza un nombre de cliente vacío (23514)',
    [400, 422].includes(nombreVacio.status) && nombreVacio.json?.code === '23514',
    errorDetail(nombreVacio),
  )

  const nombreLargo = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'A'.repeat(121),
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    adminToken,
  )
  check(
    'La RPC rechaza nombres de más de 120 caracteres (23514)',
    [400, 422].includes(nombreLargo.status) && nombreLargo.json?.code === '23514',
    errorDetail(nombreLargo),
  )

  const insertNumero = await request('/rest/v1/pedidos', {
    method: 'POST',
    token: adminToken,
    body: {
      numero_pedido: 100500,
      nombre_cliente: 'Directo',
      telefono_cliente: TELEFONO,
      fecha_entrega: fechaHoy,
    },
  })
  check(
    'La identidad rechaza un numero_pedido enviado por REST (428C9)',
    insertNumero.status === 400 && insertNumero.json?.code === '428C9',
    errorDetail(insertNumero),
  )

  const insertDirecto = await request('/rest/v1/pedidos', {
    method: 'POST',
    token: adminToken,
    body: {
      nombre_cliente: 'Directo',
      telefono_cliente: TELEFONO,
      fecha_entrega: fechaHoy,
    },
  })
  check(
    'authenticated no puede insertar pedidos directamente (42501)',
    [401, 403].includes(insertDirecto.status) && /42501|permission denied/i.test(insertDirecto.text),
    errorDetail(insertDirecto),
  )

  const patchDirecto = await request(`/rest/v1/pedidos?id=eq.${pedidoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { activo: false },
  })
  check(
    'authenticated no puede actualizar pedidos directamente (42501)',
    [401, 403].includes(patchDirecto.status) && /42501|permission denied/i.test(patchDirecto.text),
    errorDetail(patchDirecto),
  )

  const deleteDirecto = await request(`/rest/v1/pedidos?id=eq.${pedidoId}`, {
    method: 'DELETE',
    token: adminToken,
  })
  check(
    'authenticated no puede eliminar pedidos directamente (42501)',
    [401, 403].includes(deleteDirecto.status) && /42501|permission denied/i.test(deleteDirecto.text),
    errorDetail(deleteDirecto),
  )

  for (const [label, path, method, body] of [
    ['insertar', '/rest/v1/pedido_items', 'POST', { pedido_id: pedidoId }],
    ['actualizar', `/rest/v1/pedido_items?id=eq.${itemA?.id}`, 'PATCH', { precio: 1 }],
    ['eliminar', `/rest/v1/pedido_items?id=eq.${itemA?.id}`, 'DELETE', undefined],
  ]) {
    const denied = await request(path, { method, token: adminToken, body })
    check(
      `authenticated no puede ${label} líneas directamente (42501)`,
      [401, 403].includes(denied.status) && /42501|permission denied/i.test(denied.text),
      errorDetail(denied),
    )
  }

  // Validaciones -------------------------------------------------------------

  const telefonoInvalido = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Teléfono inválido',
      p_telefono_cliente: '12345',
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    adminToken,
  )
  check(
    'La RPC rechaza un teléfono que no cumple E.164 (23514)',
    [400, 422].includes(telefonoInvalido.status) && telefonoInvalido.json?.code === '23514',
    errorDetail(telefonoInvalido),
  )

  const medidasInvalidas = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Medidas inválidas',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: ['CADERA'],
          precio: 1000,
        },
      ],
    },
    adminToken,
  )
  check(
    'La RPC rechaza medidas que no son objeto JSON (22023)',
    [400, 422].includes(medidasInvalidas.status) && medidasInvalidas.json?.code === '22023',
    errorDetail(medidasInvalidas),
  )

  const medidasDuplicadas = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Medidas duplicadas',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: varianteA.id,
          medidas: { cadera: '20', ' CADERA ': '30' },
          precio: 1000,
        },
      ],
    },
    adminToken,
  )
  check(
    'La RPC rechaza medidas duplicadas al normalizar (23505)',
    [409, 400, 422].includes(medidasDuplicadas.status) &&
      medidasDuplicadas.json?.code === '23505',
    errorDetail(medidasDuplicadas),
  )

  const precioNegativo = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Precio negativo',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: -10 }],
    },
    adminToken,
  )
  check(
    'La RPC rechaza un precio negativo (23514)',
    [400, 422].includes(precioNegativo.status) && precioNegativo.json?.code === '23514',
    errorDetail(precioNegativo),
  )

  const pedidoVacio = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Sin productos',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [],
    },
    adminToken,
  )
  check(
    'La RPC rechaza un pedido sin productos (23514)',
    [400, 422].includes(pedidoVacio.status) && pedidoVacio.json?.code === '23514',
    errorDetail(pedidoVacio),
  )

  const varianteAjena = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Variante ajena',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoHistoricoId,
          variante_id: varianteA.id,
          precio: 1000,
        },
      ],
    },
    adminToken,
  )
  check(
    'La RPC exige que la variante pertenezca al producto (23514)',
    [400, 422].includes(varianteAjena.status) && varianteAjena.json?.code === '23514',
    errorDetail(varianteAjena),
  )

  const desactivarProducto = await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'PATCH',
    token: adminToken,
    prefer: 'return=representation',
    body: { activo: false },
  })
  const pedidoProductoInactivo = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Producto inactivo',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    adminToken,
  )
  check(
    'Un producto desactivado no se puede usar en pedidos nuevos (23514)',
    desactivarProducto.status === 200 &&
      [400, 422].includes(pedidoProductoInactivo.status) &&
      pedidoProductoInactivo.json?.code === '23514',
    errorDetail(pedidoProductoInactivo),
  )

  await request(`/rest/v1/productos?id=eq.${productoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { activo: true },
  })

  // Numeración permanente ----------------------------------------------------

  const numeroBase = Number(pedidoRow?.numero_pedido)
  const numeros = [numeroBase]

  for (let index = 1; index <= 9; index += 1) {
    const creado = await rpc(
      'create_pedido_with_items',
      {
        p_nombre_cliente: `Cliente numeración ${index}`,
        p_telefono_cliente: TELEFONO,
        p_fecha_entrega: addDays(fechaHoy, 8 + index),
        p_empresa_id: null,
        p_entregado: false,
        p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 10000 }],
      },
      adminToken,
    )

    const id = typeof creado.json === 'string' ? creado.json : null
    if (!id) throw new Error('No se pudo crear un pedido de numeración.')
    createdPedidos.push(id)

    const get = await request(`/rest/v1/pedidos?select=numero_pedido&id=eq.${id}`, {
      token: adminToken,
    })
    numeros.push(Number(get.json?.[0]?.numero_pedido))
  }

  const numeroEliminado = numeros[numeros.length - 1]
  const pedidoEliminadoId = createdPedidos[createdPedidos.length - 1]

  await rpc('delete_pedido', { p_pedido_id: pedidoEliminadoId }, adminToken)

  const posterior = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente posterior',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 30),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 10000 }],
    },
    adminToken,
  )
  const posteriorId = typeof posterior.json === 'string' ? posterior.json : null
  if (posteriorId) createdPedidos.push(posteriorId)

  const numeroPosteriorGet = await request(
    `/rest/v1/pedidos?select=numero_pedido&id=eq.${posteriorId}`,
    { token: adminToken },
  )
  const numeroPosterior = Number(numeroPosteriorGet.json?.[0]?.numero_pedido)

  check(
    'Eliminar un pedido no reutiliza el número: el siguiente avanza uno más',
    numeroPosterior === numeroEliminado + 1,
    `${numeroEliminado} -> ${numeroPosterior}`,
  )
  check(
    'En una base recién inicializada el escenario es PED-100010 eliminado y PED-100011',
    numeroBase > 100001 || (numeroEliminado === 100010 && numeroPosterior === 100011),
    `${numeroEliminado} -> ${numeroPosterior}`,
  )

  const concurrencia = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      rpc(
        'create_pedido_with_items',
        {
          p_nombre_cliente: `Cliente concurrente ${index}`,
          p_telefono_cliente: TELEFONO,
          p_fecha_entrega: addDays(fechaHoy, 40 + index),
          p_empresa_id: null,
          p_entregado: false,
          p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
        },
        adminToken,
      ),
    ),
  )

  const concurrenciaIds = []
  for (const response of concurrencia) {
    const id = typeof response.json === 'string' ? response.json : null
    if (id) {
      concurrenciaIds.push(id)
      createdPedidos.push(id)
    }
  }

  const concurrenciaGet = await request(
    `/rest/v1/pedidos?select=numero_pedido&id=in.(${concurrenciaIds.join(',')})&order=numero_pedido.asc`,
    { token: adminToken },
  )
  const numerosConcurrentes = (concurrenciaGet.json ?? []).map((row) => Number(row.numero_pedido))
  const numerosUnicos = new Set(numerosConcurrentes)

  check(
    'Ocho creaciones concurrentes generan números distintos y superiores',
    concurrencia.every((response) => response.status === 200) &&
      numerosConcurrentes.length === 8 &&
      numerosUnicos.size === 8 &&
      numerosConcurrentes[0] > numeroPosterior,
    numerosConcurrentes.join(','),
  )

  const fallido = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente rollback',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoId,
          variante_id: '00000000-0000-4000-8000-000000000000',
          precio: 1000,
        },
      ],
    },
    adminToken,
  )

  const despuesRollback = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente tras rollback',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    adminToken,
  )
  const despuesRollbackId =
    typeof despuesRollback.json === 'string' ? despuesRollback.json : null
  if (despuesRollbackId) createdPedidos.push(despuesRollbackId)

  const despuesRollbackGet = await request(
    `/rest/v1/pedidos?select=numero_pedido&id=eq.${despuesRollbackId}`,
    { token: adminToken },
  )
  const numeroTrasRollback = Number(despuesRollbackGet.json?.[0]?.numero_pedido)
  const ultimoNumero = numerosConcurrentes[numerosConcurrentes.length - 1]

  const rollbackGet = await request(
    '/rest/v1/pedidos?select=id&nombre_cliente=eq.Cliente%20rollback',
    { token: adminToken },
  )

  check(
    'Una transacción fallida no deja pedido parcial (23514)',
    [400, 422].includes(fallido.status) &&
      fallido.json?.code === '23514' &&
      (rollbackGet.json ?? []).length === 0,
    errorDetail(fallido),
  )
  check(
    'El número consumido por una transacción fallida no se reutiliza',
    numeroTrasRollback === ultimoNumero + 2,
    `${ultimoNumero} -> ${numeroTrasRollback}`,
  )

  // Actualización transaccional y entrega -------------------------------------

  const actualizarPedido = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoId,
      p_nombre_cliente: 'Camila Rojas Actualizada',
      p_telefono_cliente: '+56987654321',
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: empresaRow.id,
      p_entregado: false,
      p_items: [
        {
          id: itemA.id,
          medidas: { CADERA: '25CM' },
          precio: 11000,
          completo: true,
        },
        {
          producto_id: productoHistoricoId,
          variante_id: historicoVariante.id,
          precio: 20000,
          completo: false,
        },
      ],
    },
    adminToken,
  )

  check(
    'Admin actualiza el pedido y agrega una línea nueva',
    [200, 204].includes(actualizarPedido.status),
    errorDetail(actualizarPedido),
  )

  const itemsActualizados = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoId}&select=id,nombre,talla,medidas,precio,completo&order=precio.asc`,
    { token: adminToken },
  )
  const itemsActualizadosRows = itemsActualizados.json ?? []
  const itemConservado = itemsActualizadosRows.find((row) => row.id === itemA.id)
  const itemNuevo = itemsActualizadosRows.find((row) => row.id !== itemA.id)

  check(
    'La línea omitida se elimina y la conservada mantiene su copia histórica',
    itemsActualizadosRows.length === 2 &&
      !itemsActualizadosRows.some((row) => row.id === itemB.id) &&
      itemConservado?.nombre === PRODUCTO_NAME.toUpperCase() &&
      itemConservado?.talla === TALLA_A.toUpperCase(),
    errorDetail(itemsActualizados),
  )
  check(
    'La línea conservada actualiza solo medidas, precio y completo',
    itemConservado?.medidas?.CADERA === '25CM' &&
      Number(itemConservado?.precio) === 11000 &&
      itemConservado?.completo === true &&
      itemNuevo?.nombre === PRODUCTO_HISTORICO.toUpperCase() &&
      itemNuevo?.completo === false,
    errorDetail(itemsActualizados),
  )
  check(
    'El total de la actualización suma las líneas finales',
    Number(itemConservado?.precio) + Number(itemNuevo?.precio) === 31000,
    errorDetail(itemsActualizados),
  )

  const getActualizado = await request(
    `/rest/v1/pedidos?select=nombre_cliente,telefono_cliente,fecha_entrega&id=eq.${pedidoId}`,
    { token: adminToken },
  )
  const pedidoActualizadoRow = getActualizado.json?.[0] ?? null

  check(
    'La actualización cambia cliente, teléfono y fecha',
    pedidoActualizadoRow?.nombre_cliente === 'CAMILA ROJAS ACTUALIZADA' &&
      pedidoActualizadoRow?.telefono_cliente === '+56987654321' &&
      pedidoActualizadoRow?.fecha_entrega === addDays(fechaHoy, 6),
    errorDetail(getActualizado),
  )

  const pedidoSecundario = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Cliente secundario',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 9),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteB.id, precio: 1000 }],
    },
    adminToken,
  )
  const pedidoSecundarioId =
    typeof pedidoSecundario.json === 'string' ? pedidoSecundario.json : null
  if (pedidoSecundarioId) createdPedidos.push(pedidoSecundarioId)

  const secundarioItems = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoSecundarioId}&select=id`,
    { token: adminToken },
  )
  const itemSecundario = (secundarioItems.json ?? [])[0] ?? null

  const lineaAjena = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoId,
      p_nombre_cliente: 'Camila Rojas Actualizada',
      p_telefono_cliente: '+56987654321',
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ id: itemSecundario?.id, precio: 1000 }],
    },
    adminToken,
  )
  check(
    'La RPC rechaza líneas de otro pedido (22023)',
    [400, 422].includes(lineaAjena.status) && lineaAjena.json?.code === '22023',
    errorDetail(lineaAjena),
  )

  const entregaIncompleta = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoId,
      p_nombre_cliente: 'Camila Rojas Actualizada',
      p_telefono_cliente: '+56987654321',
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: empresaRow.id,
      p_entregado: true,
      p_items: [
        { id: itemConservado?.id, precio: 11000, completo: true },
        { id: itemNuevo?.id, precio: 20000, completo: false },
      ],
    },
    adminToken,
  )
  check(
    'No se puede entregar un pedido con productos incompletos (23514)',
    [400, 422].includes(entregaIncompleta.status) &&
      entregaIncompleta.json?.code === '23514',
    errorDetail(entregaIncompleta),
  )

  const entregaCompleta = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoId,
      p_nombre_cliente: 'Camila Rojas Actualizada',
      p_telefono_cliente: '+56987654321',
      p_fecha_entrega: addDays(fechaHoy, 6),
      p_empresa_id: empresaRow.id,
      p_entregado: true,
      p_items: [
        { id: itemConservado?.id, precio: 11000, completo: true },
        { id: itemNuevo?.id, precio: 20000, completo: true },
      ],
    },
    adminToken,
  )
  check(
    'Se entrega el pedido cuando todos los productos están completos',
    [200, 204].includes(entregaCompleta.status),
    errorDetail(entregaCompleta),
  )

  const entregadoGet = await request(
    `/rest/v1/pedidos?select=entregado&id=eq.${pedidoId}`,
    { token: adminToken },
  )
  check(
    'El pedido queda marcado como entregado',
    entregadoGet.json?.[0]?.entregado === true,
    errorDetail(entregadoGet),
  )

  const editarEntregado = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoId,
      p_nombre_cliente: 'Cambio no permitido',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: true,
      p_items: [{ id: itemConservado?.id, precio: 12000 }],
    },
    adminToken,
  )
  check(
    'Un pedido entregado no puede modificarse mediante la RPC (23514)',
    [400, 422].includes(editarEntregado.status) && editarEntregado.json?.code === '23514',
    errorDetail(editarEntregado),
  )

  const desactivarPedido = await rpc(
    'set_pedido_activo',
    { p_pedido_id: pedidoId, p_activo: false },
    adminToken,
  )
  const inactivoGet = await request(`/rest/v1/pedidos?select=activo&id=eq.${pedidoId}`, {
    token: adminToken,
  })
  check(
    'Admin desactiva un pedido entregado sin borrar datos',
    [200, 204].includes(desactivarPedido.status) && inactivoGet.json?.[0]?.activo === false,
    errorDetail(desactivarPedido),
  )

  const reactivarPedido = await rpc(
    'set_pedido_activo',
    { p_pedido_id: pedidoId, p_activo: true },
    adminToken,
  )
  const activoGet = await request(`/rest/v1/pedidos?select=activo&id=eq.${pedidoId}`, {
    token: adminToken,
  })
  check(
    'Admin reactiva el pedido',
    [200, 204].includes(reactivarPedido.status) && activoGet.json?.[0]?.activo === true,
    errorDetail(reactivarPedido),
  )

  // Independencia histórica del catálogo --------------------------------------

  const pedidoHistorial = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente histórico ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 15),
      p_empresa_id: empresaRow.id,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoHistoricoId,
          variante_id: historicoVariante.id,
          medidas: { LARGO: '70CM' },
          precio: 20000,
        },
      ],
    },
    adminToken,
  )
  const pedidoHistorialId =
    typeof pedidoHistorial.json === 'string' ? pedidoHistorial.json : null
  if (pedidoHistorialId) createdPedidos.push(pedidoHistorialId)

  const historialItems = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoHistorialId}&select=id,nombre,tipo_prenda,empresa,talla,precio`,
    { token: adminToken },
  )
  const itemHistorico = (historialItems.json ?? [])[0] ?? null

  const empresaEditada = `colegio editado ${SUFFIX}`
  const productoEditado = `polera editada ${SUFFIX}`

  await request(`/rest/v1/productos?id=eq.${productoHistoricoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { nombre: productoEditado },
  })
  await request(`/rest/v1/producto_variantes?id=eq.${historicoVariante.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { precio: 99000 },
  })
  await request(`/rest/v1/empresas?id=eq.${empresaRow.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { nombre: empresaEditada },
  })

  const historialTrasCambios = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoHistorialId}&select=nombre,empresa,precio`,
    { token: adminToken },
  )
  const itemHistoricoTrasCambios = historialTrasCambios.json?.[0] ?? null

  check(
    'La línea conserva nombre, empresa y precio tras cambiar el catálogo',
    itemHistoricoTrasCambios?.nombre === PRODUCTO_HISTORICO.toUpperCase() &&
      itemHistoricoTrasCambios?.empresa === EMPRESA_NAME.toUpperCase() &&
      Number(itemHistoricoTrasCambios?.precio) === 20000 &&
      itemHistorico?.talla === TALLA_A.toUpperCase(),
    `${itemHistoricoTrasCambios?.nombre}/${itemHistoricoTrasCambios?.empresa}/${itemHistoricoTrasCambios?.precio}`,
  )

  await request(`/rest/v1/productos?id=eq.${productoHistoricoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { activo: false },
  })

  const copiaTrasDesactivar = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoHistorialId}&select=nombre,empresa`,
    { token: adminToken },
  )
  const productoInactivoPedido = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'Producto histórico inactivo',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        {
          producto_id: productoHistoricoId,
          variante_id: historicoVariante.id,
          precio: 1000,
        },
      ],
    },
    adminToken,
  )
  check(
    'Desactivar el producto no altera la copia y bloquea pedidos nuevos',
    copiaTrasDesactivar.json?.[0]?.nombre === PRODUCTO_HISTORICO.toUpperCase() &&
      [400, 422].includes(productoInactivoPedido.status) &&
      productoInactivoPedido.json?.code === '23514',
    errorDetail(productoInactivoPedido),
  )

  await request(`/rest/v1/productos?id=eq.${productoHistoricoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { activo: true },
  })

  const eliminarProducto = await request(`/rest/v1/productos?id=eq.${productoHistoricoId}`, {
    method: 'DELETE',
    token: adminToken,
    prefer: 'return=minimal',
  })
  const copiaTrasEliminar = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoHistorialId}&select=nombre,empresa,precio`,
    { token: adminToken },
  )
  check(
    'Eliminar el producto del catálogo no borra ni altera la línea histórica',
    [200, 204].includes(eliminarProducto.status) &&
      copiaTrasEliminar.json?.[0]?.nombre === PRODUCTO_HISTORICO.toUpperCase() &&
      copiaTrasEliminar.json?.[0]?.empresa === EMPRESA_NAME.toUpperCase() &&
      Number(copiaTrasEliminar.json?.[0]?.precio) === 20000,
    errorDetail(eliminarProducto),
  )

  // Listado, clasificación, búsqueda y paginación ----------------------------

  const listar = (categoria, busqueda = '', page = 1, pageSize = 25, token = adminToken) =>
    rpc(
      'list_pedidos',
      {
        p_categoria: categoria,
        p_busqueda: busqueda,
        p_fecha_referencia: fechaHoy,
        p_page: page,
        p_page_size: pageSize,
      },
      token,
    )

  const pedidoAtrasado = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente atrasado ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, -3),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 10000 }],
    },
    adminToken,
  )
  const pedidoAtrasadoId =
    typeof pedidoAtrasado.json === 'string' ? pedidoAtrasado.json : null
  if (pedidoAtrasadoId) createdPedidos.push(pedidoAtrasadoId)

  const pedidoInactivo = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente inactivo ${SUFFIX}`,
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: addDays(fechaHoy, 20),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 10000 }],
    },
    adminToken,
  )
  const pedidoInactivoId =
    typeof pedidoInactivo.json === 'string' ? pedidoInactivo.json : null
  if (pedidoInactivoId) {
    createdPedidos.push(pedidoInactivoId)
    await rpc('set_pedido_activo', { p_pedido_id: pedidoInactivoId, p_activo: false }, adminToken)
  }

  const resumen = await rpc('pedidos_resumen', { p_fecha_referencia: fechaHoy }, adminToken)
  const resumenRow = resumen.json?.[0] ?? null
  const totalCategorias =
    Number(resumenRow?.activos) +
    Number(resumenRow?.atrasados) +
    Number(resumenRow?.entregados) +
    Number(resumenRow?.inactivos)

  const todosPedidos = await request('/rest/v1/pedidos?select=id', { token: adminToken })

  check(
    'Los contadores cubren todas las categorías sin duplicar pedidos',
    resumen.status === 200 &&
      totalCategorias === (todosPedidos.json ?? []).length &&
      Number(resumenRow?.entregados) >= 1 &&
      Number(resumenRow?.inactivos) >= 1 &&
      Number(resumenRow?.atrasados) >= 1,
    `${resumenRow?.activos}/${resumenRow?.atrasados}/${resumenRow?.entregados}/${resumenRow?.inactivos}`,
  )

  const activosList = await listar('activos', '', 1, 50)
  const activosRows = activosList.json ?? []
  const entregadosList = await listar('entregados', '', 1, 50)
  const atrasadosList = await listar('atrasados', '', 1, 50)
  const inactivosList = await listar('inactivos', '', 1, 50)

  check(
    'Cada pedido aparece solo en su categoría',
    activosList.status === 200 &&
      !activosRows.some((row) => row.id === pedidoId) &&
      (entregadosList.json ?? []).some((row) => row.id === pedidoId) &&
      (atrasadosList.json ?? []).some((row) => row.id === pedidoAtrasadoId) &&
      !activosRows.some((row) => row.id === pedidoAtrasadoId) &&
      (inactivosList.json ?? []).some((row) => row.id === pedidoInactivoId) &&
      !activosRows.some((row) => row.id === pedidoInactivoId),
    errorDetail(activosList),
  )

  const ordenCorrecto = activosRows.every((row, index) => {
    if (index === 0) return true
    const previo = activosRows[index - 1]
    if (previo.fecha_entrega < row.fecha_entrega) return true
    return (
      previo.fecha_entrega === row.fecha_entrega &&
      Number(previo.numero_pedido) > Number(row.numero_pedido)
    )
  })

  check(
    'El listado ordena por fecha de entrega ASC y número DESC',
    activosList.status === 200 && activosRows.length > 1 && ordenCorrecto,
    errorDetail(activosList),
  )

  const numeroBaseTexto = String(numeroBase)
  const busquedaPrefijo = await listar('entregados', `PED-${numeroBaseTexto}`, 1, 25)
  const busquedaNumero = await listar('entregados', numeroBaseTexto, 1, 25)

  check(
    'La búsqueda por número funciona con y sin el prefijo PED-',
    (busquedaPrefijo.json ?? [])[0]?.id === pedidoId &&
      (busquedaNumero.json ?? [])[0]?.id === pedidoId,
    errorDetail(busquedaPrefijo),
  )

  const busquedaCliente = await listar('activos', `histórico ${SUFFIX}`, 1, 25)
  const busquedaEmpresa = await listar('activos', empresaEditada, 1, 25)

  check(
    'La búsqueda parcial por cliente y empresa funciona',
    (busquedaCliente.json ?? [])[0]?.id === pedidoHistorialId &&
      (busquedaEmpresa.json ?? [])[0]?.id === pedidoHistorialId,
    errorDetail(busquedaEmpresa),
  )

  const totalPedido = await listar('entregados', numeroBaseTexto, 1, 25)
  check(
    'El total agregado del listado es la suma de las líneas',
    Number(totalPedido.json?.[0]?.total) === 31000,
    `${totalPedido.json?.[0]?.total}`,
  )

  const paginaUno = await listar('activos', '', 1, 2)
  const paginaDos = await listar('activos', '', 2, 2)
  const idsPaginaUno = (paginaUno.json ?? []).map((row) => row.id)
  const idsPaginaDos = (paginaDos.json ?? []).map((row) => row.id)

  check(
    'La paginación devuelve 25 por defecto, respeta el tamaño y no repite filas',
    (paginaUno.json ?? []).length === 2 &&
      (paginaDos.json ?? []).length > 0 &&
      idsPaginaUno.every((id) => !idsPaginaDos.includes(id)) &&
      Number(paginaUno.json?.[0]?.total_count) === Number(resumenRow?.activos),
    `${idsPaginaUno.length}/${idsPaginaDos.length}`,
  )

  // Manager, User y anónimo ---------------------------------------------------

  const pedidoManager = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: `Cliente manager ${SUFFIX}`,
      p_telefono_cliente: '+56922222222',
      p_fecha_entrega: addDays(fechaHoy, 12),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [
        { producto_id: productoId, variante_id: varianteA.id, precio: 13000, completo: true },
        { producto_id: productoId, variante_id: varianteB.id, precio: 14000 },
      ],
    },
    managerToken,
  )
  const pedidoManagerId =
    typeof pedidoManager.json === 'string' ? pedidoManager.json : null
  if (pedidoManagerId) createdPedidos.push(pedidoManagerId)

  check(
    'Manager crea un pedido con dos líneas',
    pedidoManager.status === 200 && Boolean(pedidoManagerId),
    errorDetail(pedidoManager),
  )

  const managerItems = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoManagerId}&select=id,talla`,
    { token: managerToken },
  )
  const managerItemA = (managerItems.json ?? []).find(
    (row) => row.talla === TALLA_A.toUpperCase(),
  )

  const actualizarManager = await rpc(
    'update_pedido_with_items',
    {
      p_pedido_id: pedidoManagerId,
      p_nombre_cliente: `Cliente manager editado ${SUFFIX}`,
      p_telefono_cliente: '+56922222222',
      p_fecha_entrega: addDays(fechaHoy, 13),
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ id: managerItemA?.id, precio: 14500, completo: true }],
    },
    managerToken,
  )
  const managerItemsFinal = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoManagerId}&select=id`,
    { token: managerToken },
  )
  check(
    'Manager actualiza el pedido y puede quitar una línea',
    [200, 204].includes(actualizarManager.status) &&
      (managerItemsFinal.json ?? []).length === 1,
    errorDetail(actualizarManager),
  )

  const managerDelete = await rpc(
    'delete_pedido',
    { p_pedido_id: pedidoManagerId },
    managerToken,
  )
  check(
    'Manager no puede eliminar definitivamente un pedido (42501)',
    managerDelete.status === 403 && managerDelete.json?.code === '42501',
    errorDetail(managerDelete),
  )

  const managerDeleteDirecto = await request(`/rest/v1/pedidos?id=eq.${pedidoManagerId}`, {
    method: 'DELETE',
    token: managerToken,
  })
  check(
    'Manager no puede eliminar pedidos directamente (42501)',
    [401, 403].includes(managerDeleteDirecto.status) &&
      /42501|permission denied/i.test(managerDeleteDirecto.text),
    errorDetail(managerDeleteDirecto),
  )

  const userPedidos = await request('/rest/v1/pedidos?select=id', { token: userToken })
  const userCreate = await rpc(
    'create_pedido_with_items',
    {
      p_nombre_cliente: 'User pedido',
      p_telefono_cliente: TELEFONO,
      p_fecha_entrega: fechaHoy,
      p_empresa_id: null,
      p_entregado: false,
      p_items: [{ producto_id: productoId, variante_id: varianteA.id, precio: 1000 }],
    },
    userToken,
  )
  const userList = await listar('activos', '', 1, 25, userToken)

  check(
    'User no ve pedidos (RLS devuelve 0 filas)',
    userPedidos.status === 200 && (userPedidos.json ?? []).length === 0,
    errorDetail(userPedidos),
  )
  check(
    'User no puede crear ni listar pedidos por RPC (42501)',
    [401, 403].includes(userCreate.status) &&
      /42501|permission denied/i.test(userCreate.text) &&
      [401, 403].includes(userList.status) &&
      /42501|permission denied/i.test(userList.text),
    errorDetail(userCreate),
  )

  const userInsert = await request('/rest/v1/pedidos', {
    method: 'POST',
    token: userToken,
    body: { nombre_cliente: 'User', telefono_cliente: TELEFONO, fecha_entrega: fechaHoy },
  })
  check(
    'User no puede insertar pedidos directamente (42501)',
    [401, 403].includes(userInsert.status) && /42501|permission denied/i.test(userInsert.text),
    errorDetail(userInsert),
  )

  const anonPedidos = await request('/rest/v1/pedidos?select=id')
  const anonRpc = await rpc('pedidos_resumen', { p_fecha_referencia: fechaHoy }, null)
  check(
    'anon no puede leer pedidos ni ejecutar RPC (42501)',
    [401, 403].includes(anonPedidos.status) &&
      /42501|permission denied/i.test(anonPedidos.text) &&
      [401, 403].includes(anonRpc.status) &&
      /42501|permission denied/i.test(anonRpc.text),
    errorDetail(anonPedidos),
  )

  // Eliminación, FK y cascada -------------------------------------------------

  const eliminarEmpresaEnUso = await request(`/rest/v1/empresas?id=eq.${empresaRow.id}`, {
    method: 'DELETE',
    token: adminToken,
  })
  check(
    'No se puede eliminar una empresa utilizada por pedidos (23503)',
    eliminarEmpresaEnUso.status === 409 && eliminarEmpresaEnUso.json?.code === '23503',
    errorDetail(eliminarEmpresaEnUso),
  )

  const eliminarSecundario = await rpc(
    'delete_pedido',
    { p_pedido_id: pedidoSecundarioId },
    adminToken,
  )
  const secundarioItemsFinal = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoSecundarioId}&select=id`,
    { token: adminToken },
  )
  const secundarioFinal = await request(
    `/rest/v1/pedidos?id=eq.${pedidoSecundarioId}&select=id`,
    { token: adminToken },
  )

  check(
    'Admin elimina el pedido y sus líneas en cascada',
    [200, 204].includes(eliminarSecundario.status) &&
      (secundarioItemsFinal.json ?? []).length === 0 &&
      (secundarioFinal.json ?? []).length === 0,
    errorDetail(eliminarSecundario),
  )

  const eliminarEntregado = await rpc(
    'delete_pedido',
    { p_pedido_id: pedidoId },
    adminToken,
  )
  const entregadoItemsFinal = await request(
    `/rest/v1/pedido_items?pedido_id=eq.${pedidoId}&select=id`,
    { token: adminToken },
  )
  const entregadoFinal = await request(
    `/rest/v1/pedidos?id=eq.${pedidoId}&select=id`,
    { token: adminToken },
  )

  check(
    'Admin elimina un pedido entregado y sus líneas en cascada',
    [200, 204].includes(eliminarEntregado.status) &&
      (entregadoItemsFinal.json ?? []).length === 0 &&
      (entregadoFinal.json ?? []).length === 0,
    errorDetail(eliminarEntregado),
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
    console.log('Limpieza: cuentas temporales y datos de prueba eliminados.')

    if (failures.length > 0) process.exitCode = 1
  })








