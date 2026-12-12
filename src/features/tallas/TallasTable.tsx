import type { Talla } from './tallas-api'
import { TallaRowMenu } from './TallaRowMenu'

type TallasTableProps = {
  tallas: Talla[]
  onEdit: (talla: Talla) => void
  onDelete: (talla: Talla) => void
}

export function TallasTable({ tallas, onEdit, onDelete }: TallasTableProps) {
  return (
    <div className="table-scroll">
      <table className="data-table tallas-table">
        <thead>
          <tr>
            <th scope="col">Talla</th>
            <th scope="col" className="is-actions">
              Acciones
            </th>
          </tr>
        </thead>

        <tbody>
          {tallas.map((talla) => (
            <tr key={talla.id}>
              <td>
                <span className="cell-primary">{talla.nombre}</span>
              </td>

              <td className="is-actions">
                <TallaRowMenu
                  tallaNombre={talla.nombre}
                  onEdit={() => onEdit(talla)}
                  onDelete={() => onDelete(talla)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
