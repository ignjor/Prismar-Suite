import { formatCLP } from '../../lib/currency'
import type { Talla } from '../tallas/tallas-api'
import type { ProductoVariante } from './productos-api'

const SIN_STOCK_MENSAJE = 'Sin stock ingresado'

/** Texto de stock para la tabla expandida. `null` no es lo mismo que `0`. */
function describeStock(stock: number | null): string {
  if (stock === null) return SIN_STOCK_MENSAJE
  if (stock === 0) return '0 unidades'

  return `${stock} ${stock === 1 ? 'unidad' : 'unidades'}`
}

type ProductoVariantesDetailProps = {
  detalleId: string
  variantes: ProductoVariante[]
  tallas: Talla[]
}

/**
 * Detalle expandido de un producto: todas sus tallas con precio y stock,
 * ordenadas por el `"order"` del catálogo de tallas.
 */
export function ProductoVariantesDetail({
  detalleId,
  variantes,
  tallas,
}: ProductoVariantesDetailProps) {
  const tallaPorId = new Map(tallas.map((talla) => [talla.id, talla]))

  const variantesOrdenadas = [...variantes].sort((a, b) => {
    const ordenA = tallaPorId.get(a.tallaId)?.order ?? Number.MAX_SAFE_INTEGER
    const ordenB = tallaPorId.get(b.tallaId)?.order ?? Number.MAX_SAFE_INTEGER

    return ordenA - ordenB
  })

  return (
    <div className="producto-detail" id={detalleId}>
      <div className="producto-detail__head">
        <h3 className="producto-detail__title">Tallas, precios y stock</h3>
        <span className="producto-detail__count">
          {variantesOrdenadas.length}{' '}
          {variantesOrdenadas.length === 1 ? 'talla' : 'tallas'}
        </span>
      </div>

      {variantesOrdenadas.length === 0 ? (
        <p className="producto-detail__empty">Este producto no tiene tallas registradas.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table producto-variantes-table">
            <caption className="visually-hidden">
              Precios y stock por talla del producto seleccionado
            </caption>

            <thead>
              <tr>
                <th scope="col">Talla</th>
                <th scope="col" className="is-num">
                  Precio
                </th>
                <th scope="col" className="is-num">
                  Stock
                </th>
              </tr>
            </thead>

            <tbody>
              {variantesOrdenadas.map((variante) => {
                const talla = tallaPorId.get(variante.tallaId)

                return (
                  <tr key={variante.id}>
                    <td>
                      <span className="producto-detail__talla">
                        {talla?.nombre ?? 'Talla no disponible'}
                      </span>
                    </td>
                    <td className="is-num mono">{formatCLP(variante.precio)}</td>
                    <td
                      className={
                        variante.stock === null
                          ? 'is-num producto-detail__stock producto-detail__stock--unknown'
                          : 'is-num producto-detail__stock'
                      }
                    >
                      {describeStock(variante.stock)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
