import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Pencil,
  Trash2,
} from 'lucide-react'

import { RowActionsMenu, type RowMenuItem } from '../../components/RowActionsMenu'
import type { CuentaBancaria, CuentaBancariaReorderAction } from './cuentas-bancarias-api'

type CuentasBancariasTableProps = {
  cuentas: CuentaBancaria[]
  orderedIds: string[]
  canManage: boolean
  isBusy: boolean
  cuentasConPagos: string[]
  isPagosPending: boolean
  onMove: (cuenta: CuentaBancaria, action: CuentaBancariaReorderAction) => void
  onEdit: (cuenta: CuentaBancaria) => void
  onDelete: (cuenta: CuentaBancaria) => void
}

/**
 * Tabla principal del catálogo: solo Nombre, Banco y Tipo de cuenta.
 * EFECTIVO se muestra con Banco y Tipo de cuenta vacíos y sus acciones de
 * edición y eliminación protegidas.
 */
export function CuentasBancariasTable({
  cuentas,
  orderedIds,
  canManage,
  isBusy,
  cuentasConPagos,
  isPagosPending,
  onMove,
  onEdit,
  onDelete,
}: CuentasBancariasTableProps) {
  const conPagos = new Set(cuentasConPagos)

  return (
    <div className="table-scroll">
      <table className="data-table cuentas-table">
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Banco</th>
            <th scope="col">Tipo de cuenta</th>
            {canManage && (
              <th scope="col" className="is-actions">
                Acciones
              </th>
            )}
          </tr>
        </thead>

        <tbody>
          {cuentas.map((cuenta) => {
            const position = orderedIds.indexOf(cuenta.id)
            const isFirst = position <= 0
            const isLast = position === orderedIds.length - 1
            const tienePagos = conPagos.has(cuenta.id)
            const puedeEditar = !cuenta.esEfectivo && !isBusy
            const puedeEliminar =
              !cuenta.esEfectivo && !tienePagos && !isPagosPending && !isBusy

            const actions: RowMenuItem[] = [
              {
                label: 'Subir',
                icon: ArrowUp,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(cuenta, 'up'),
              },
              {
                label: 'Bajar',
                icon: ArrowDown,
                disabled: isLast || isBusy,
                onSelect: () => onMove(cuenta, 'down'),
              },
              {
                label: 'Subir al principio',
                icon: ArrowUpToLine,
                disabled: isFirst || isBusy,
                onSelect: () => onMove(cuenta, 'first'),
              },
              {
                label: 'Bajar al final',
                icon: ArrowDownToLine,
                disabled: isLast || isBusy,
                onSelect: () => onMove(cuenta, 'last'),
              },
              {
                label: 'Editar cuenta bancaria',
                icon: Pencil,
                disabled: !puedeEditar,
                onSelect: () => onEdit(cuenta),
              },
              {
                label: 'Eliminar cuenta bancaria',
                icon: Trash2,
                tone: 'danger',
                disabled: !puedeEliminar,
                onSelect: () => onDelete(cuenta),
              },
            ]

            return (
              <tr key={cuenta.id}>
                <td>
                  <span className="cell-primary">{cuenta.nombre}</span>
                </td>

                <td>
                  {cuenta.banco && <span className="cuentas-table__texto">{cuenta.banco}</span>}
                </td>

                <td>
                  {cuenta.tipoCuenta && (
                    <span className="cuentas-table__texto">{cuenta.tipoCuenta}</span>
                  )}
                </td>

                {canManage && (
                  <td className="is-actions">
                    <RowActionsMenu
                      label={`Acciones para la cuenta bancaria ${cuenta.nombre}`}
                      items={actions}
                      disabled={isBusy}
                    />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
