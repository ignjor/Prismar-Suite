import { encodeCP850 } from './cp850'
import type { RasterEncabezado } from './encabezado'
import { QR_NIVEL_ESC_POS, QR_TAMANO_MODULO } from './qr'
import {
  TICKET_SEPARADOR,
  type Ticket,
  type TicketAlineacion,
  type TicketTamano,
} from './ticket-model'

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

const ALINEACION: Record<TicketAlineacion, number> = {
  left: 0,
  center: 1,
  right: 2,
}

/** Avance de papel final necesario para retirar el ticket. */
const LINEAS_AVANCE_FINAL = 4

function modoImpresion(tamano: TicketTamano, negrita: boolean): number {
  let modo = 0

  if (negrita) modo |= 0x08

  if (tamano === 'doble-alto') modo |= 0x10
  if (tamano === 'doble') modo |= 0x30

  return modo
}

function bytesRaster(raster: RasterEncabezado): number[] {
  const xL = raster.anchoBytes & 0xff
  const xH = (raster.anchoBytes >> 8) & 0xff
  const yL = raster.alto & 0xff
  const yH = (raster.alto >> 8) & 0xff
  const cabecera = [GS, 0x76, 0x30, 0x00, xL, xH, yL, yH]

  return [...cabecera, ...raster.datos]
}

/**
 * Serializa el modelo del ticket a comandos ESC/POS para la MPT-II.
 * La codificación es CP850 y el encabezado se envía como imagen raster.
 */
export function serializarTicket(ticket: Ticket, encabezado: RasterEncabezado): Uint8Array {
  const bytes: number[] = []

  const emitir = (...valores: number[]) => {
    bytes.push(...valores)
  }

  const emitirTexto = (texto: string) => {
    bytes.push(...encodeCP850(texto))
  }

  // Inicialización y selección de CP850.
  emitir(ESC, 0x40)
  emitir(ESC, 0x74, 0x02)

  for (const item of ticket.items) {
    switch (item.tipo) {
      case 'encabezado':
        emitir(ESC, 0x61, ALINEACION.center)
        emitir(...bytesRaster(encabezado))
        emitir(LF)
        break

      case 'qr': {
        const datos = encodeCP850(item.datos)
        const longitud = datos.length + 3

        emitir(ESC, 0x61, ALINEACION.center)
        // Modelo 2, tamaño de módulo y nivel de corrección.
        emitir(GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00)
        emitir(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, QR_TAMANO_MODULO)
        emitir(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, QR_NIVEL_ESC_POS)
        // Almacenamiento del contenido e impresión del símbolo.
        emitir(
          GS,
          0x28,
          0x6b,
          longitud & 0xff,
          (longitud >> 8) & 0xff,
          0x31,
          0x50,
          0x30,
          ...datos,
        )
        emitir(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30)
        emitir(LF)
        break
      }

      case 'texto':
        emitir(ESC, 0x61, ALINEACION[item.alineacion])
        emitir(ESC, 0x45, item.negrita ? 0x01 : 0x00)
        emitir(ESC, 0x21, modoImpresion(item.tamano, item.negrita))
        emitirTexto(item.texto)
        emitir(LF)
        break

      case 'separador':
        emitir(ESC, 0x61, ALINEACION.left)
        emitir(ESC, 0x45, 0x00)
        emitir(ESC, 0x21, 0x00)
        emitirTexto(TICKET_SEPARADOR)
        emitir(LF)
        break

      case 'espacio':
        emitir(ESC, 0x64, item.lineas)
        break
    }
  }

  emitir(ESC, 0x64, LINEAS_AVANCE_FINAL)

  return Uint8Array.from(bytes)
}
