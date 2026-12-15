import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { useCuentasBancariasQuery } from '../cuentas-bancarias/use-cuentas-bancarias'
import { useEmpresasQuery } from '../empresas/use-empresas'
import { useTiposPrendaQuery } from '../tipos-prenda/use-tipos-prenda'
import { PagoDeleteModal, type PagoEliminar } from './PagoDeleteModal'
import { PagoFormModal } from './PagoFormModal'
import { PedidoDeleteModal } from './PedidoDeleteModal'
import { PedidoDetalleCliente } from './PedidoDetalleCliente'
import { PedidoDetalleHeader } from './PedidoDetalleHeader'
import { PedidoDetalleNotas } from './PedidoDetalleNotas'
import { PedidoDetallePagos } from './PedidoDetallePagos'
import { PedidoDetalleProductos } from './PedidoDetalleProductos'
import { PedidoEntregadoModal } from './PedidoEntregadoModal'
import { PedidoEstadoModal } from './PedidoEstadoModal'
import { PedidoFormModal } from './PedidoFormModal'
import { PedidoImpresionModal } from './PedidoImpresionModal'
import { PedidoItemEstadoModal } from './PedidoItemEstadoModal'
import type {
  PedidoInput,
  PedidoItem,
  PedidoListado,
  PedidoPago,
  PedidoPagoInput,
} from './pedidos-api'
import {
  buildWhatsAppUrl,
  calcularAbonado,
  calcularTotal,
  construirPedidoInput,
  esUuidValido,
  pagosToInput,
} from './pedido-detalle-utils'
import { getSantiagoToday } from './pedido-utils'
import {
  useDeletePedido,
  usePagosPedidoQuery,
  usePedidoDetalleQuery,
  useSetPedidoActivo,
  useSetPedidoEntregado,
  useUpdatePedido,
} from './use-pedidos'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function PedidoDetalleSkeleton() {
  return (
    <div className="pedido-detalle-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando pedido…</span>

      <div className="pedido-detalle-skeleton__head" aria-hidden="true">
        <span className="skeleton pedido-detalle-skeleton__title" />
        <span className="skeleton pedido-detalle-skeleton__pill" />
      </div>

      <div className="pedido-detalle__layout" aria-hidden="true">
        <div className="pedido-detalle__main">
          <div className="card pedido-detalle-skeleton__card">
            <span className="skeleton pedido-detalle-skeleton__line" />
            <span className="skeleton pedido-detalle-skeleton__row" />
            <span className="skeleton pedido-detalle-skeleton__row" />
            <span className="skeleton pedido-detalle-skeleton__row" />
          </div>

          <div className="card pedido-detalle-skeleton__card">
            <span className="skeleton pedido-detalle-skeleton__line" />
            <span className="skeleton pedido-detalle-skeleton__row" />
          </div>
        </div>

        <div className="pedido-detalle__side">
          <div className="card pedido-detalle-skeleton__card">
            <span className="skeleton pedido-detalle-skeleton__line" />
            <span className="skeleton pedido-detalle-skeleton__row" />
          </div>

          <div className="card pedido-detalle-skeleton__card">
            <span className="skeleton pedido-detalle-skeleton__line" />
            <span className="skeleton pedido-detalle-skeleton__row" />
            <span className="skeleton pedido-detalle-skeleton__row" />
          </div>
        </div>
      </div>
    </div>
  )
}

type PedidoDetalleEstadoProps = {
  titulo: string
  texto: string
  onRetry?: () => void
}

function PedidoDetalleEstado({ titulo, texto, onRetry }: PedidoDetalleEstadoProps) {
  return (
    <>
      <header className="page-head">
        <div className="pedido-detalle__title-group">
          <Link
            to="/pedidos"
            className="btn btn--ghost btn--icon pedido-detalle__back"
            aria-label="Volver al listado de pedidos"
            title="Volver a Pedidos"
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <div>
            <h1 className="page-head__title">Pedido</h1>
            <p className="page-head__text">Detalle del pedido seleccionado.</p>
          </div>
        </div>
      </header>

      <section className="card pedido-detalle__estado">
        <div className="empty-state">
          <p className="empty-state__title">{titulo}</p>
          <p className="empty-state__text">{texto}</p>

          <div className="empty-state__actions">
            <Link to="/pedidos" className="btn btn--secondary btn--sm">
              Volver a Pedidos
            </Link>

            {onRetry && (
              <button type="button" className="btn btn--primary btn--sm" onClick={onRetry}>
                Reintentar
              </button>
            )}
          </div>
        </div>
      </section>
    </>
  )
}

/** Ruta /pedido/:id. Valida el identificador antes de consultar la base de datos. */
export function PedidoDetallePage() {
  const { id } = useParams<{ id: string }>()

  if (!esUuidValido(id)) {
    return (
      <PedidoDetalleEstado
        titulo="Pedido no encontrado"
        texto="El identificador del pedido no es válido. Vuelve al listado y selecciona un pedido existente."
      />
    )
  }

  return <PedidoDetalleContenido key={id} pedidoId={id} />
}

type PedidoDetalleContenidoProps = {
  pedidoId: string
}

function PedidoDetalleContenido({ pedidoId }: PedidoDetalleContenidoProps) {
  const { session, role } = useAuth()
  const navigate = useNavigate()
  const userId = session?.user.id
  const hoy = useMemo(() => getSantiagoToday(), [])
  const canDelete = role === 'admin'

  const detalleQuery = usePedidoDetalleQuery(userId, pedidoId)
  const pagosQuery = usePagosPedidoQuery(userId, pedidoId)
  const cuentasQuery = useCuentasBancariasQuery(userId)
  const empresasQuery = useEmpresasQuery(userId)
  const tiposPrendaQuery = useTiposPrendaQuery(userId)

  const updateMutation = useUpdatePedido(userId)
  const estadoMutation = useSetPedidoActivo(userId)
  const entregadoMutation = useSetPedidoEntregado(userId)
  const deleteMutation = useDeletePedido(userId)

  const [editOpen, setEditOpen] = useState(false)
  const [estadoOpen, setEstadoOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [entregarOpen, setEntregarOpen] = useState(false)
  const [itemEstadoTarget, setItemEstadoTarget] = useState<PedidoItem | null>(null)
  const [pagoFormTarget, setPagoFormTarget] = useState<{ pagoId: string | null } | null>(null)
  const [pagoDeleteTarget, setPagoDeleteTarget] = useState<PedidoPago | null>(null)
  const [notasPorPedido, setNotasPorPedido] = useState<Record<string, string>>({})

  const detalle = detalleQuery.data
  const pagos = pagosQuery.data ?? []
  const cuentas = cuentasQuery.data ?? []
  const items = detalle?.items ?? []

  const total = calcularTotal(items)
  const abonado = calcularAbonado(pagos)

  const empresaId = detalle?.empresaId ?? null
  const empresaNombre = empresaId
    ? (empresasQuery.data ?? []).find((empresa) => empresa.id === empresaId)?.nombre ?? null
    : null

  const empresaCargando = Boolean(empresaId) && empresasQuery.isPending
  const empresaError = Boolean(empresaId) && empresasQuery.isError

  const whatsappUrl = buildWhatsAppUrl(detalle?.telefonoCliente)

  const cuentaNombrePorId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta.nombre]))

  const pagoEditando = pagoFormTarget?.pagoId
    ? pagos.find((pago) => pago.id === pagoFormTarget.pagoId) ?? null
    : null

  const montoMaxPago = pagoEditando
    ? Math.max(0, total - abonado + pagoEditando.monto)
    : Math.max(0, total - abonado)

  const pagoFormEditando = pagoEditando
    ? {
        key: pagoEditando.id,
        cuentaBancariaId: pagoEditando.cuentaBancariaId,
        monto: pagoEditando.monto,
        fechaPago: pagoEditando.fechaPago,
      }
    : null

  const pagoEliminar: PagoEliminar | null = pagoDeleteTarget
    ? {
        id: pagoDeleteTarget.id,
        cuentaNombre: cuentaNombrePorId.get(pagoDeleteTarget.cuentaBancariaId) ?? 'CUENTA NO DISPONIBLE',
        monto: pagoDeleteTarget.monto,
      }
    : null

  const impresionPedido: PedidoListado | null = detalle
    ? {
        id: detalle.id,
        numeroPedido: detalle.numeroPedido,
        nombreCliente: detalle.nombreCliente,
        telefonoCliente: detalle.telefonoCliente,
        fechaEntrega: detalle.fechaEntrega,
        entregado: detalle.entregado,
        activo: detalle.activo,
        empresaNombre,
        total,
      }
    : null

  const mutando =
    updateMutation.isPending ||
    estadoMutation.isPending ||
    deleteMutation.isPending ||
    entregadoMutation.isPending

  const isBusy = mutando || detalleQuery.isFetching || pagosQuery.isFetching

  const pagosError = pagosQuery.isError
    ? getErrorMessage(pagosQuery.error, 'No se pudieron cargar los pagos del pedido.')
    : null

  const pedidosPagosListos = !pagosError && !pagosQuery.isPending

  const handleGuardarEdicion = async (input: PedidoInput) => {
    if (!detalle) return

    try {
      await updateMutation.mutateAsync({ id: detalle.id, input })
      toast.success('Pedido actualizado.')
      setEditOpen(false)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el pedido.'))
    }
  }

  const handleEstado = async () => {
    if (!detalle) return

    try {
      await estadoMutation.mutateAsync({ id: detalle.id, activo: !detalle.activo })
      toast.success(detalle.activo ? 'Pedido desactivado.' : 'Pedido reactivado.')
      setEstadoOpen(false)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo cambiar el estado del pedido.'))
    }
  }

  const handleEliminar = async () => {
    if (!detalle) return

    try {
      await deleteMutation.mutateAsync(detalle.id)
      toast.success('Pedido eliminado.')
      setDeleteOpen(false)
      navigate('/pedidos', { replace: true })
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el pedido.'))
    }
  }

  const handleEntregar = async () => {
    if (!detalle) return

    if (detalle.entregado) {
      setEntregarOpen(false)
      return
    }

    try {
      await entregadoMutation.mutateAsync(detalle.id)
      toast.success('Pedido marcado como entregado.')
      setEntregarOpen(false)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo marcar el pedido como entregado.'))
    }
  }

  const handleCambiarEstadoItem = async () => {
    if (!detalle || !itemEstadoTarget) return

    if (!pedidosPagosListos) {
      toast.error('Espera a que carguen los pagos del pedido antes de modificarlo.')
      return
    }

    const nuevoCompleto = !itemEstadoTarget.completo
    const itemsActualizados = detalle.items.map((item) =>
      item.id === itemEstadoTarget.id ? { ...item, completo: nuevoCompleto } : item,
    )

    try {
      await updateMutation.mutateAsync({
        id: detalle.id,
        input: construirPedidoInput(detalle, pagosToInput(pagos), { items: itemsActualizados }),
      })
      toast.success(
        nuevoCompleto
          ? 'Producto marcado como completado.'
          : 'Producto marcado como pendiente.',
      )
      setItemEstadoTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo actualizar el estado del producto.'))
    }
  }

  const handleGuardarPago = async (values: {
    cuentaBancariaId: string
    monto: number
    fechaPago: string
  }) => {
    if (!detalle || !pagoFormTarget) return

    const pagosActuales = pagosToInput(pagos)
    const pagosSiguientes: PedidoPagoInput[] = pagoFormTarget.pagoId
      ? pagosActuales.map((pago) =>
          pago.id === pagoFormTarget.pagoId ? { ...pago, ...values } : pago,
        )
      : [...pagosActuales, values]

    try {
      await updateMutation.mutateAsync({
        id: detalle.id,
        input: construirPedidoInput(detalle, pagosSiguientes),
      })
      toast.success(pagoFormTarget.pagoId ? 'Pago actualizado.' : 'Pago registrado.')
      setPagoFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el pago.'))
    }
  }

  const handleEliminarPago = async () => {
    if (!detalle || !pagoDeleteTarget) return

    const restantes = pagosToInput(pagos).filter((pago) => pago.id !== pagoDeleteTarget.id)

    try {
      await updateMutation.mutateAsync({
        id: detalle.id,
        input: construirPedidoInput(detalle, restantes, {
          pagosEliminarIds: [pagoDeleteTarget.id],
        }),
      })
      toast.success('Pago eliminado.')
      setPagoDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el pago.'))
    }
  }

  if (detalleQuery.isPending || pagosQuery.isPending) {
    return <PedidoDetalleSkeleton />
  }

  if (detalleQuery.isError) {
    const mensaje = getErrorMessage(detalleQuery.error, 'No se pudo cargar el pedido.')
    const noEncontrado = mensaje.toLocaleLowerCase('es').includes('ya no existe')

    if (noEncontrado) {
      return (
        <PedidoDetalleEstado
          titulo="Pedido no encontrado"
          texto="El pedido ya no existe o no está disponible. Vuelve al listado para abrir otro pedido."
        />
      )
    }

    return (
      <PedidoDetalleEstado
        titulo="No se pudo cargar el pedido"
        texto={mensaje}
        onRetry={() => {
          void detalleQuery.refetch()
          void pagosQuery.refetch()
        }}
      />
    )
  }

  if (!detalle) {
    return (
      <PedidoDetalleEstado
        titulo="Pedido no encontrado"
        texto="El pedido no existe o no está disponible. Vuelve al listado para abrir otro pedido."
      />
    )
  }

  return (
    <>
      <div className="pedido-detalle">
        <PedidoDetalleHeader
          detalle={detalle}
          isBusy={isBusy}
          entregarDeshabilitado={!pedidosPagosListos || detalle.items.length === 0}
          canDelete={canDelete}
          eliminarDeshabilitado={!pedidosPagosListos || pagos.length > 0}
          onPrint={() => setPrintOpen(true)}
          onEdit={() => setEditOpen(true)}
          onToggleActivo={() => setEstadoOpen(true)}
          onDelete={() => setDeleteOpen(true)}
          onEntregar={() => setEntregarOpen(true)}
        />

        <div className="pedido-detalle__layout">
          <div className="pedido-detalle__main">
            <PedidoDetalleProductos
              items={detalle.items}
              tiposPrenda={tiposPrendaQuery.data ?? []}
              fechaEntrega={detalle.fechaEntrega}
              hoy={hoy}
              entregado={detalle.entregado}
              isBusy={isBusy || !pedidosPagosListos}
              onCambiarEstadoItem={(item) => setItemEstadoTarget(item)}
            />

            <PedidoDetallePagos
              pagos={pagos}
              cuentas={cuentas}
              cuentasCargando={cuentasQuery.isPending}
              total={total}
              isBusy={isBusy}
              bloqueadoPorEntrega={detalle.entregado}
              error={pagosError}
              onRetry={() => void pagosQuery.refetch()}
              onNuevoPago={() => setPagoFormTarget({ pagoId: null })}
              onEditarPago={(pago) => setPagoFormTarget({ pagoId: pago.id })}
              onEliminarPago={(pago) => setPagoDeleteTarget(pago)}
            />
          </div>

          <aside
            className="pedido-detalle__side"
            aria-label="Información de contexto del pedido"
          >
            <PedidoDetalleNotas
              nota={notasPorPedido[detalle.id] ?? ''}
              onGuardar={(nota) =>
                setNotasPorPedido((actuales) => ({ ...actuales, [detalle.id]: nota }))
              }
            />

            <PedidoDetalleCliente
              detalle={detalle}
              hoy={hoy}
              whatsappUrl={whatsappUrl}
              empresaNombre={empresaNombre}
              empresaCargando={empresaCargando}
              empresaError={empresaError}
            />
          </aside>
        </div>
      </div>

      {editOpen && (
        <PedidoFormModal
          pedidoId={detalle.id}
          isSaving={updateMutation.isPending}
          onClose={() => setEditOpen(false)}
          onSave={(input) => void handleGuardarEdicion(input)}
        />
      )}

      {estadoOpen && (
        <PedidoEstadoModal
          pedido={detalle}
          isPending={estadoMutation.isPending}
          onClose={() => setEstadoOpen(false)}
          onConfirm={() => void handleEstado()}
        />
      )}

      {deleteOpen && (
        <PedidoDeleteModal
          pedido={detalle}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => void handleEliminar()}
        />
      )}

      {entregarOpen && (
        <PedidoEntregadoModal
          pedido={detalle}
          isPending={entregadoMutation.isPending}
          onClose={() => setEntregarOpen(false)}
          onConfirm={() => void handleEntregar()}
        />
      )}

      {itemEstadoTarget && (
        <PedidoItemEstadoModal
          item={itemEstadoTarget}
          isPending={updateMutation.isPending}
          onClose={() => setItemEstadoTarget(null)}
          onConfirm={() => void handleCambiarEstadoItem()}
        />
      )}

      {pagoFormTarget && (
        <PagoFormModal
          pago={pagoFormEditando}
          cuentas={cuentas}
          montoMax={montoMaxPago}
          isBusy={updateMutation.isPending}
          onClose={() => setPagoFormTarget(null)}
          onSave={(values) => void handleGuardarPago(values)}
        />
      )}

      {pagoEliminar && (
        <PagoDeleteModal
          pago={pagoEliminar}
          isBusy={updateMutation.isPending}
          aviso="El pago se eliminará definitivamente del pedido. Después de eliminarlo se recalcularán el total abonado y el saldo pendiente."
          onClose={() => setPagoDeleteTarget(null)}
          onConfirm={() => void handleEliminarPago()}
        />
      )}

      {printOpen && impresionPedido && (
        <PedidoImpresionModal
          key={impresionPedido.id}
          pedido={impresionPedido}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </>
  )
}


