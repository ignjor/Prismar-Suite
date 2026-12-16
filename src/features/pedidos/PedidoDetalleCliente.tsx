import { Building2, MessageCircle, Phone } from 'lucide-react'

import type { PedidoDetalle } from './pedidos-api'
import {
  formatFechaEntrega,
  formatFechaHoraSantiago,
  formatPhoneForDisplay,
  tiempoRestante,
  type TonoTiempo,
} from './pedido-utils'

type PedidoDetalleClienteProps = {
  detalle: PedidoDetalle
  hoy: string
  whatsappUrl: string | null
  empresaNombre: string | null
  empresaCargando: boolean
  empresaError: boolean
}

const TONO_CLASE: Record<TonoTiempo, string> = {
  neutral: 'pedido-tiempo--neutral',
  soon: 'pedido-tiempo--soon',
  warning: 'pedido-tiempo--warning',
  urgent: 'pedido-tiempo--urgent',
}

/** Tarjeta «Cliente y entrega» con los campos reales del pedido. */
export function PedidoDetalleCliente({
  detalle,
  hoy,
  whatsappUrl,
  empresaNombre,
  empresaCargando,
  empresaError,
}: PedidoDetalleClienteProps) {
  const tiempo = tiempoRestante(detalle.fechaEntrega, hoy)

  let empresaTexto: string

  if (!detalle.empresaId) {
    empresaTexto = 'Sin empresa asignada'
  } else if (empresaCargando) {
    empresaTexto = 'Cargando empresa…'
  } else if (empresaError) {
    empresaTexto = 'No se pudo cargar la empresa'
  } else {
    empresaTexto = empresaNombre ?? 'Sin empresa asignada'
  }

  return (
    <section
      className="card pedido-detalle__side-card pedido-detalle__cliente"
      aria-labelledby="pedido-cliente-title"
    >
      <div className="pedido-detalle__card-head">
        <h2 className="pedido-detalle__card-title" id="pedido-cliente-title">
          Cliente y entrega
        </h2>
      </div>

      <div className="pedido-detalle__card-body pedido-detalle__sections">
        <p className="pedido-detalle__cliente-nombre">{detalle.nombreCliente}</p>

        <div className="pedido-detalle__bloque">
          <p className="pedido-detalle__label">Contacto</p>

          <div className="pedido-detalle__contacto">
            <span className="pedido-detalle__contacto-valor">
              <Phone size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{formatPhoneForDisplay(detalle.telefonoCliente)}</span>
            </span>

            {whatsappUrl && (
              <a
                className="btn btn--ghost btn--icon btn--sm"
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Enviar WhatsApp a ${detalle.nombreCliente}`}
                title="Enviar WhatsApp"
              >
                <MessageCircle size={15} strokeWidth={1.75} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="pedido-detalle__bloque">
          <p className="pedido-detalle__label">Datos de entrega</p>

          <dl className="pedido-detalle__kv">
            <div className="pedido-detalle__kv-row">
              <dt>Fecha de entrega</dt>
              <dd>{formatFechaEntrega(detalle.fechaEntrega)}</dd>
            </div>

            <div className="pedido-detalle__kv-row">
              <dt>Estado</dt>
              <dd>{detalle.entregado ? 'Entregado' : 'Pendiente'}</dd>
            </div>

            <div className="pedido-detalle__kv-row">
              <dt>Plazo de entrega</dt>
              <dd>
                {detalle.entregado ? (
                  'Pedido entregado'
                ) : (
                  <span className={`pedido-tiempo ${TONO_CLASE[tiempo.tono]}`}>{tiempo.texto}</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className="pedido-detalle__bloque">
          <p className="pedido-detalle__label">Empresa</p>

          <p className="pedido-detalle__empresa">
            <Building2 size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{empresaTexto}</span>
          </p>
        </div>

        <div className="pedido-detalle__bloque">
          <p className="pedido-detalle__label">Registro</p>

          <dl className="pedido-detalle__kv">
            <div className="pedido-detalle__kv-row">
              <dt>Creado</dt>
              <dd>{formatFechaHoraSantiago(detalle.createdAt)}</dd>
            </div>

            <div className="pedido-detalle__kv-row">
              <dt>Actualizado</dt>
              <dd>{formatFechaHoraSantiago(detalle.updatedAt)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
