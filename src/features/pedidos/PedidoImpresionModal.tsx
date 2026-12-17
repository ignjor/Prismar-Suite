import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bluetooth, Printer } from 'lucide-react'

import { Modal } from '../../components/Modal'
import { useAuth } from '../auth/auth-context'
import { crearEncabezadoTicket } from './impresion/encabezado'
import { serializarTicket } from './impresion/escpos'
import { crearTicketPedido } from './impresion/ticket-model'
import {
  conectarImpresora,
  detectarSoporteImpresion,
  mensajeDeErrorImpresora,
  type ConexionImpresora,
} from './impresion/transporte'
import type { PedidoListado } from './pedidos-api'
import { formatNumeroPedido } from './pedido-utils'
import { PedidoTicketPreview } from './PedidoTicketPreview'
import { usePedidoDetalleQuery } from './use-pedidos'

type PedidoImpresionModalProps = {
  pedido: PedidoListado
  onClose: () => void
}

type EstadoImpresion =
  | 'sin-conectar'
  | 'conectando'
  | 'conectada'
  | 'enviando'
  | 'desconectada'
  | 'no-compatible'
  | 'error'

const ESTADO_TEXTO: Record<EstadoImpresion, string> = {
  'sin-conectar': 'Sin conectar',
  conectando: 'Conectando',
  conectada: 'Conectada',
  enviando: 'Enviando impresión',
  desconectada: 'Desconectada',
  'no-compatible': 'No compatible',
  error: 'Error de conexión',
}

const ESTADO_PILL: Record<EstadoImpresion, string> = {
  'sin-conectar': 'pill pill--neutral',
  conectando: 'pill pill--used',
  conectada: 'pill pill--new',
  enviando: 'pill pill--used',
  desconectada: 'pill pill--neutral',
  'no-compatible': 'pill pill--danger',
  error: 'pill pill--danger',
}

function esCancelacionDeSeleccion(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotFoundError'
}

/**
 * Impresión térmica del pedido sobre una MPT-II. La conexión se abre solo con
 * el gesto explícito del usuario, se cierra después de imprimir y nunca se
 * guarda en el pedido ni en el navegador.
 */
export function PedidoImpresionModal({ pedido, onClose }: PedidoImpresionModalProps) {
  const { session } = useAuth()
  const detalleQuery = usePedidoDetalleQuery(session?.user.id, pedido.id)

  const [soporte] = useState(() => detectarSoporteImpresion())

  // El encabezado se dibuja una sola vez por apertura del modal; la misma
  // imagen alimenta la vista previa y el raster ESC/POS.
  const encabezado = useMemo(() => {
    try {
      return { dato: crearEncabezadoTicket(), error: null }
    } catch (error) {
      return { dato: null, error: mensajeDeErrorImpresora(error) }
    }
  }, [])

  const [estado, setEstado] = useState<EstadoImpresion>(() =>
    !soporte.metodo ? 'no-compatible' : encabezado.error ? 'error' : 'sin-conectar',
  )
  const [mensaje, setMensaje] = useState<string | null>(encabezado.error)
  const [enviado, setEnviado] = useState(false)
  const [nombreImpresora, setNombreImpresora] = useState<string | null>(null)

  const conexion = useRef<ConexionImpresora | null>(null)
  const montado = useRef(true)
  const numero = formatNumeroPedido(pedido.numeroPedido)
  const ocupado = estado === 'conectando' || estado === 'enviando'
  const nombreImpresoraMostrado =
    estado === 'conectada' || estado === 'enviando'
      ? (nombreImpresora ?? 'NOMBRE NO DISPONIBLE')
      : 'SIN CONEXIÓN'

  // Cerrar el modal nunca deja una conexión viva.
  useEffect(() => {
    montado.current = true

    return () => {
      montado.current = false

      const actual = conexion.current
      conexion.current = null

      if (actual) void actual.desconectar()
    }
  }, [])

  const alDesconectarse = useCallback(() => {
    conexion.current = null
    setNombreImpresora(null)
    setEstado('desconectada')
    setMensaje('La conexión con la impresora se perdió.')
  }, [])

  const ticket = useMemo(() => {
    if (!detalleQuery.data) return { dato: null, error: null }

    try {
      return {
        dato: crearTicketPedido({
          pedidoId: pedido.id,
          numeroPedido: pedido.numeroPedido,
          nombreCliente: pedido.nombreCliente,
          telefonoCliente: pedido.telefonoCliente,
          fechaEntrega: pedido.fechaEntrega,
          empresaNombre: pedido.empresaNombre,
          total: pedido.total,
          items: detalleQuery.data.items,
        }),
        error: null,
      }
    } catch (error) {
      return { dato: null, error: mensajeDeErrorImpresora(error) }
    }
  }, [detalleQuery.data, pedido])

  const cerrar = () => {
    if (ocupado) return

    const actual = conexion.current
    conexion.current = null

    if (actual) void actual.desconectar()

    onClose()
  }

  const conectar = async () => {
    if (!soporte.metodo || ocupado || estado === 'conectada') return

    setMensaje(null)
    setEnviado(false)
    setNombreImpresora(null)
    setEstado('conectando')

    try {
      const nueva = await conectarImpresora(soporte.metodo, { alDesconectarse })

      if (!montado.current) {
        await nueva.desconectar()
        return
      }

      conexion.current = nueva
      setNombreImpresora(nueva.nombre)
      setEstado('conectada')
    } catch (error) {
      conexion.current = null
      setNombreImpresora(null)
      setEstado(esCancelacionDeSeleccion(error) ? 'sin-conectar' : 'error')
      setMensaje(mensajeDeErrorImpresora(error))
    }
  }

  const imprimir = async () => {
    const actual = conexion.current

    if (!actual || !ticket.dato || !encabezado.dato || estado !== 'conectada') return

    setMensaje(null)
    setEnviado(false)
    setEstado('enviando')

    try {
      await actual.enviar(serializarTicket(ticket.dato, encabezado.dato.raster))
      setEnviado(true)
      setEstado('desconectada')
    } catch (error) {
      setEstado('error')
      setMensaje(mensajeDeErrorImpresora(error))
    } finally {
      conexion.current = null
      setNombreImpresora(null)

      try {
        await actual.desconectar()
      } catch {
        // La limpieza no debe ocultar el resultado del envío.
      }
    }
  }

  return (
    <Modal
      title="Imprimir pedido"
      description={numero}
      size="wide"
      initialFocus="dialog"
      isBusy={ocupado}
      onClose={cerrar}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={cerrar} disabled={ocupado}>
            Cerrar
          </button>

          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void imprimir()}
            disabled={estado !== 'conectada' || !ticket.dato || !encabezado.dato}
          >
            <Printer size={15} strokeWidth={1.75} aria-hidden="true" />
            {estado === 'enviando' ? 'Enviando…' : 'Imprimir pedido'}
          </button>
        </>
      }
    >
      <div className="pedido-impresion">
        <section className="pedido-impresion__panel" aria-label="Estado de la impresora">
          <dl className="pedido-impresion__datos">
            <div className="pedido-impresion__dato">
              <dt>Impresora</dt>
              <dd>{nombreImpresoraMostrado}</dd>
            </div>

            <div className="pedido-impresion__dato">
              <dt>Método</dt>
              <dd>{soporte.etiqueta}</dd>
            </div>

            <div className="pedido-impresion__dato">
              <dt>Estado</dt>
              <dd>
                <span className={ESTADO_PILL[estado]}>{ESTADO_TEXTO[estado]}</span>
              </dd>
            </div>
          </dl>

          {soporte.metodo ? (
            <>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void conectar()}
                disabled={estado === 'conectando' || estado === 'enviando' || estado === 'conectada'}
              >
                <Bluetooth size={15} strokeWidth={1.75} aria-hidden="true" />
                {estado === 'conectando'
                  ? 'Conectando…'
                  : estado === 'conectada'
                    ? 'Impresora conectada'
                    : 'Conectar impresora'}
              </button>

              <p className="field__hint">
                El navegador mostrará las impresoras térmicas Bluetooth disponibles. 
                La sesión de la impresora se cierra al terminar para liberar la conexión.</p>
            </>
          ) : (
            <div className="banner banner--warning" role="note">
              <span>{soporte.motivo}</span>
            </div>
          )}

          {mensaje && (
            <div className="banner banner--error" role="status">
              <span>{mensaje}</span>
            </div>
          )}

          {enviado && (
            <div className="banner banner--success" role="status">
              <span>
                Ticket enviado correctamente a la impresora. El sistema confirma el envío de los datos, no la salida
                física del papel.
              </span>
            </div>
          )}
        </section>

        <section className="pedido-impresion__vista" aria-label="Vista previa del ticket">
          <p className="pedido-impresion__vista-titulo">Vista previa · papel de 58 mm</p>

          {detalleQuery.isPending && (
            <div className="pedido-impresion__cargando" role="status" aria-live="polite">
              <span className="visually-hidden">Cargando productos del pedido…</span>
              <span className="skeleton pedido-impresion__skeleton" />
              <span className="skeleton pedido-impresion__skeleton" />
              <span className="skeleton pedido-impresion__skeleton" />
            </div>
          )}

          {detalleQuery.isError && (
            <div className="banner banner--error" role="alert">
              <span>
                {detalleQuery.error instanceof Error && detalleQuery.error.message
                  ? detalleQuery.error.message
                  : 'No se pudieron cargar los productos del pedido.'}
              </span>

              <button
                type="button"
                className="btn btn--sm btn--secondary"
                onClick={() => void detalleQuery.refetch()}
              >
                Reintentar
              </button>
            </div>
          )}

          {ticket.error && (
            <div className="banner banner--error" role="alert">
              <span>{ticket.error}</span>
            </div>
          )}

          {ticket.dato && (
            <PedidoTicketPreview
              ticket={ticket.dato}
              encabezadoUrl={encabezado.dato ? encabezado.dato.dataUrl : null}
            />
          )}
        </section>
      </div>
    </Modal>
  )
}


