import { useMemo } from 'react'

import { caminoQr, crearMatrizQr, QR_TAMANO_MODULO } from './impresion/qr'
import {
  TICKET_COLUMNAS,
  TICKET_SEPARADOR,
  type Ticket,
  type TicketItem,
  type TicketTamano,
} from './impresion/ticket-model'

type PedidoTicketPreviewProps = {
  ticket: Ticket
  encabezadoUrl: string | null
}

/** 384 puntos de impresión se representan en 192 px de vista previa. */
const ESCALA = 0.5
const MODULO_PX = QR_TAMANO_MODULO * ESCALA

const TAMANO_TEXTO: Record<TicketTamano, { fontSize: string; lineHeight: string }> = {
  normal: { fontSize: '10px', lineHeight: '14px' },
  'doble-alto': { fontSize: '10px', lineHeight: '22px' },
  doble: { fontSize: '18px', lineHeight: '30px' },
}

/**
 * Vista previa del papel térmico. Recorre el mismo modelo que la serialización
 * ESC/POS: lo que se muestra es lo que se envía a la impresora.
 */
export function PedidoTicketPreview({ ticket, encabezadoUrl }: PedidoTicketPreviewProps) {
  const qr = useMemo(() => {
    const itemQr = ticket.items.find(
      (item): item is Extract<TicketItem, { tipo: 'qr' }> => item.tipo === 'qr',
    )

    if (!itemQr) return null

    const matriz = crearMatrizQr(itemQr.datos)

    return { modulos: matriz.modulos, camino: caminoQr(matriz.filas) }
  }, [ticket])

  return (
    <div className="ticket-preview" aria-label="Vista previa del ticket">
      <div className="ticket-preview__papel">
        {ticket.items.map((item, indice) => {
          const clave = `${item.tipo}-${indice}`

          switch (item.tipo) {
            case 'encabezado':
              return encabezadoUrl ? (
                <img
                  key={clave}
                  className="ticket-preview__logo"
                  src={encabezadoUrl}
                  alt="PRISMAR CONFECCIONES"
                />
              ) : (
                <div key={clave} className="ticket-preview__logo-vacio" aria-hidden="true" />
              )

            case 'qr':
              return qr ? (
                <div key={clave} className="ticket-preview__qr">
                  <svg
                    viewBox={`-4 -4 ${qr.modulos + 8} ${qr.modulos + 8}`}
                    width={(qr.modulos + 8) * MODULO_PX}
                    height={(qr.modulos + 8) * MODULO_PX}
                    role="img"
                    aria-label="Código QR de Prismar Suite"
                  >
                    <path d={qr.camino} fill="#000000" />
                  </svg>
                </div>
              ) : null

            case 'texto':
              return (
                <p
                  key={clave}
                  className="ticket-preview__linea"
                  style={{
                    textAlign: item.alineacion,
                    fontWeight: item.negrita ? 700 : 400,
                    ...TAMANO_TEXTO[item.tamano],
                  }}
                >
                  {item.texto || '\u00a0'}
                </p>
              )

            case 'separador':
              return (
                <p key={clave} className="ticket-preview__linea" aria-hidden="true">
                  {TICKET_SEPARADOR}
                </p>
              )

            case 'espacio':
              return (
                <div
                  key={clave}
                  className="ticket-preview__espacio"
                  style={{ height: `${item.lineas * 14}px` }}
                  aria-hidden="true"
                />
              )
          }
        })}
      </div>

      <p className="visually-hidden">
        El ticket usa {TICKET_COLUMNAS} columnas de texto en papel de 58 mm.
      </p>
    </div>
  )
}
