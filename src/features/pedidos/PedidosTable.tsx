import type { PedidoListado } from './pedidos-api'
import { PedidoRow } from './PedidoRow'

type PedidosTableProps = {
  pedidos: PedidoListado[]
  hoy: string
  isBusy: boolean
  canDelete: boolean
  onView: (pedido: PedidoListado) => void
  onEdit: (pedido: PedidoListado) => void
  onPrint: (pedido: PedidoListado) => void
  onToggleActivo: (pedido: PedidoListado) => void
  onDelete: (pedido: PedidoListado) => void
}

/**
 * Listado compacto y responsive. En escritorio usa una grilla con encabezado;
 * en móvil cada fila reorganiza la información sin scroll horizontal.
 */
export function PedidosTable({
  pedidos,
  hoy,
  isBusy,
  canDelete,
  onView,
  onEdit,
  onPrint,
  onToggleActivo,
  onDelete,
}: PedidosTableProps) {
  return (
    <div className="pedidos-table">
      <div className="pedidos-table__head" aria-hidden="true">
        <span>Cliente</span>
        <span>Entrega</span>
        <span>Empresa</span>
        <span className="is-num">Total</span>
        <span>Estado</span>
        <span className="is-actions">Pedido</span>
      </div>

      <ul className="pedidos-list">
        {pedidos.map((pedido) => (
          <PedidoRow
            key={pedido.id}
            pedido={pedido}
            hoy={hoy}
            isBusy={isBusy}
            canDelete={canDelete}
            onView={() => onView(pedido)}
            onEdit={() => onEdit(pedido)}
            onPrint={() => onPrint(pedido)}
            onToggleActivo={() => onToggleActivo(pedido)}
            onDelete={() => onDelete(pedido)}
          />
        ))}
      </ul>
    </div>
  )
}
