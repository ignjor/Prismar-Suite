/**
 * Transporte de la MPT-II desde el navegador.
 *
 * Windows: Web Serial sobre Bluetooth Classic SPP a 9600 baudios.
 * Android: Web Bluetooth (BLE/GATT), características de escritura descubiertas.
 *
 * No se guardan direcciones, identificadores ni permisos: el navegador gestiona
 * los dispositivos autorizados y la conexión se libera tras cada impresión.
 */
export type MetodoImpresion = 'serial' | 'bluetooth'

export const UUID_SPP = '00001101-0000-1000-8000-00805f9b34fb'
export const SERVICIO_BLE = '000018f0-0000-1000-8000-00805f9b34fb'
export const PREFIJO_NOMBRE_IMPRESORA = 'MPT'

const BAUDIOS_SERIAL = 9600
const BLOQUE_SERIAL = 256
const PAUSA_SERIAL_MS = 30
const BLOQUE_BLE = 20
const PAUSA_BLE_MS = 25

export type SoporteImpresion = {
  metodo: MetodoImpresion | null
  etiqueta: string
  motivo: string | null
}

export type ConexionImpresora = {
  metodo: MetodoImpresion
  /** Nombre informado por la API; `null` si no lo expone (Web Serial). */
  nombre: string | null
  enviar(bytes: Uint8Array): Promise<void>
  desconectar(): Promise<void>
}

type EscritorSerial = {
  write(datos: Uint8Array): Promise<void>
  releaseLock(): void
}

type PuertoSerial = {
  writable: { getWriter(): EscritorSerial } | null
  open(opciones: { baudRate: number }): Promise<void>
  close(): Promise<void>
}

type ApiSerial = {
  requestPort(opciones?: { allowedBluetoothServiceClassIds?: string[] }): Promise<PuertoSerial>
}

type CaracteristicaBluetooth = {
  properties: { write: boolean; writeWithoutResponse: boolean }
  writeValueWithResponse(valor: Uint8Array): Promise<void>
  writeValueWithoutResponse(valor: Uint8Array): Promise<void>
}

type ServicioBluetooth = {
  getCharacteristics(): Promise<CaracteristicaBluetooth[]>
}

type ServidorGatt = {
  connected: boolean
  connect(): Promise<ServidorGatt>
  disconnect(): void
  getPrimaryService(servicio: string): Promise<ServicioBluetooth>
}

type DispositivoBluetooth = {
  name?: string | null
  gatt?: ServidorGatt
  addEventListener(tipo: 'gattserverdisconnected', escucha: () => void): void
  removeEventListener(tipo: 'gattserverdisconnected', escucha: () => void): void
}

type ApiBluetooth = {
  requestDevice(opciones: {
    filters: { namePrefix: string }[]
    optionalServices?: string[]
  }): Promise<DispositivoBluetooth>
}

type NavigatorConImpresion = Navigator & {
  serial?: ApiSerial
  bluetooth?: ApiBluetooth
  userAgentData?: { mobile?: boolean }
}

type OpcionesConexion = {
  /** Avisa al modal cuando la impresora desaparece del enlace GATT. */
  alDesconectarse?: () => void
}

function apiSerial(): ApiSerial | undefined {
  return (navigator as NavigatorConImpresion).serial
}

function apiBluetooth(): ApiBluetooth | undefined {
  return (navigator as NavigatorConImpresion).bluetooth
}

/**
 * Elige el transporte según la plataforma real y la API disponible.
 * En Android se usa BLE; en escritorio, Web Serial. No se intenta Web
 * Bluetooth en Windows ni Web Serial en Android.
 */
export function detectarSoporteImpresion(): SoporteImpresion {
  const nav = navigator as NavigatorConImpresion
  const esAndroid =
    typeof nav.userAgentData?.mobile === 'boolean'
      ? nav.userAgentData.mobile
      : /Android/i.test(nav.userAgent)

  if (esAndroid) {
    return nav.bluetooth
      ? { metodo: 'bluetooth', etiqueta: 'Web Bluetooth', motivo: null }
      : {
          metodo: null,
          etiqueta: 'No compatible',
          motivo:
            'Este navegador no permite Web Bluetooth. Usa Chrome en Android con conexión HTTPS.',
        }
  }

  return nav.serial
    ? { metodo: 'serial', etiqueta: 'Web Serial', motivo: null }
    : {
        metodo: null,
        etiqueta: 'No compatible',
        motivo:
          'Este navegador no permite Web Serial. Usa Chrome o Edge en Windows con conexión HTTPS.',
      }
}

export function mensajeDeErrorImpresora(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotFoundError':
        return 'No se seleccionó ninguna impresora.'
      case 'SecurityError':
        return 'El navegador bloqueó el acceso a la impresora. Revisa los permisos del sitio.'
      case 'NetworkError':
        return 'No se pudo establecer la conexión con la impresora.'
      case 'NotSupportedError':
        return 'La impresora no expone un servicio compatible con esta implementación.'
      case 'InvalidStateError':
        return 'La impresora ya está en uso o la conexión no está disponible.'
    }
  }

  if (error instanceof Error && error.message) return error.message

  return 'No se pudo conectar con la impresora.'
}

function esperar(milisegundos: number): Promise<void> {
  return new Promise((resolver) => {
    window.setTimeout(resolver, milisegundos)
  })
}

function* dividirEnBloques(bytes: Uint8Array, tamano: number): Generator<Uint8Array> {
  for (let inicio = 0; inicio < bytes.length; inicio += tamano) {
    yield bytes.subarray(inicio, Math.min(inicio + tamano, bytes.length))
  }
}

async function conectarSerial(): Promise<ConexionImpresora> {
  const serial = apiSerial()

  if (!serial) throw new Error('Este navegador no permite Web Serial.')

  const puerto = await serial.requestPort({
    allowedBluetoothServiceClassIds: [UUID_SPP],
  })

  await puerto.open({ baudRate: BAUDIOS_SERIAL })

  return {
    metodo: 'serial',
    // Web Serial no expone el nombre del dispositivo, solo sus identificadores.
    nombre: null,

    async enviar(bytes) {
      if (!puerto.writable) {
        throw new Error('La conexión con la impresora está cerrada.')
      }

      const escritor = puerto.writable.getWriter()

      try {
        for (const bloque of dividirEnBloques(bytes, BLOQUE_SERIAL)) {
          await escritor.write(bloque)
          await esperar(PAUSA_SERIAL_MS)
        }
      } finally {
        escritor.releaseLock()
      }
    },

    async desconectar() {
      // `writable` es nulo cuando el puerto ya está cerrado.
      if (!puerto.writable) return

      try {
        await puerto.close()
      } catch {
        // El navegador puede haber cerrado el puerto al caer el enlace.
      }
    },
  }
}

async function conectarBluetooth(opciones: OpcionesConexion): Promise<ConexionImpresora> {
  const bluetooth = apiBluetooth()

  if (!bluetooth) throw new Error('Este navegador no permite Web Bluetooth.')

  const dispositivo = await bluetooth.requestDevice({
    filters: [{ namePrefix: PREFIJO_NOMBRE_IMPRESORA }],
    optionalServices: [SERVICIO_BLE],
  })

  const servidor = dispositivo.gatt

  if (!servidor) {
    throw new Error('La impresora no expone una conexión GATT.')
  }

  await servidor.connect()

  let desconectado = false
  const alDesconectar = () => {
    desconectado = true
    opciones.alDesconectarse?.()
  }

  dispositivo.addEventListener('gattserverdisconnected', alDesconectar)

  try {
    const servicio = await servidor.getPrimaryService(SERVICIO_BLE)
    const caracteristicas = await servicio.getCharacteristics()

    const caracteristica =
      caracteristicas.find((item) => item.properties.writeWithoutResponse) ??
      caracteristicas.find((item) => item.properties.write)

    if (!caracteristica) {
      throw new Error('La impresora no tiene una característica de escritura disponible.')
    }

    const usarSinRespuesta = caracteristica.properties.writeWithoutResponse

    return {
      metodo: 'bluetooth',
      nombre: dispositivo.name?.trim() || null,

      async enviar(bytes) {
        for (const bloque of dividirEnBloques(bytes, BLOQUE_BLE)) {
          if (desconectado || !servidor.connected) {
            throw new Error('La conexión con la impresora se perdió durante el envío.')
          }

          if (usarSinRespuesta) {
            await caracteristica.writeValueWithoutResponse(bloque)
          } else {
            await caracteristica.writeValueWithResponse(bloque)
          }

          await esperar(PAUSA_BLE_MS)
        }
      },

      async desconectar() {
        dispositivo.removeEventListener('gattserverdisconnected', alDesconectar)

        try {
          if (servidor.connected) servidor.disconnect()
        } catch {
          // El enlace ya estaba cerrado; no queda nada que liberar.
        }
      },
    }
  } catch (error) {
    dispositivo.removeEventListener('gattserverdisconnected', alDesconectar)

    try {
      if (servidor.connected) servidor.disconnect()
    } catch {
      // La conexión ya estaba cerrada.
    }

    throw error
  }
}

export function conectarImpresora(
  metodo: MetodoImpresion,
  opciones: OpcionesConexion = {},
): Promise<ConexionImpresora> {
  return metodo === 'serial' ? conectarSerial() : conectarBluetooth(opciones)
}


