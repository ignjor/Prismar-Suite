import { useMemo } from 'react'

import { useEmpresasQuery } from '../empresas/use-empresas'
import { useProductosQuery } from '../productos/use-productos'
import type { ProductoVariante } from '../productos/productos-api'
import { useTallasQuery } from '../tallas/use-tallas'
import { useTiposPrendaQuery } from '../tipos-prenda/use-tipos-prenda'
import type { VarianteSeleccionable } from './PedidoProductoSelectModal'

function mensaje(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * Catálogo compartido por el alta de pedidos y la cotización: productos activos
 * con sus variantes por talla, en el mismo orden que /productos, y las empresas
 * para el selector opcional de empresa o colegio.
 */
export function usePedidoCatalogo(userId: string | undefined) {
  const productosQuery = useProductosQuery(userId)
  const tallasQuery = useTallasQuery(userId)
  const tiposPrendaQuery = useTiposPrendaQuery(userId)
  const empresasQuery = useEmpresasQuery(userId)

  const empresas = useMemo(() => empresasQuery.data ?? [], [empresasQuery.data])

  const tallaPorId = useMemo(
    () => new Map((tallasQuery.data ?? []).map((talla) => [talla.id, talla])),
    [tallasQuery.data],
  )
  const tipoPorId = useMemo(
    () => new Map((tiposPrendaQuery.data ?? []).map((tipo) => [tipo.id, tipo])),
    [tiposPrendaQuery.data],
  )
  const empresaPorId = useMemo(
    () => new Map((empresasQuery.data ?? []).map((empresa) => [empresa.id, empresa])),
    [empresasQuery.data],
  )

  const variantesPorProducto = useMemo(() => {
    const mapa = new Map<string, ProductoVariante[]>()

    for (const variante of productosQuery.data?.variantes ?? []) {
      const actuales = mapa.get(variante.productoId)

      if (actuales) actuales.push(variante)
      else mapa.set(variante.productoId, [variante])
    }

    return mapa
  }, [productosQuery.data])

  // Mismo criterio que /productos: grupos según el orden del catálogo de Empresas
  // (ya ordenado por "order") y, dentro de cada empresa, la posición del listado
  // de productos (updated_at DESC, created_at DESC, id DESC). Sin empresa al final.
  const ordenProducto = useMemo(() => {
    const posicionEmpresa = new Map<string, number>(
      (empresasQuery.data ?? []).map((empresa, index) => [empresa.id, index]),
    )
    const posiciones = new Map<string, { empresa: number; producto: number }>()

    for (const [index, producto] of (productosQuery.data?.productos ?? []).entries()) {
      const posicion = producto.empresaId
        ? posicionEmpresa.get(producto.empresaId)
        : undefined

      posiciones.set(producto.id, {
        empresa: posicion ?? Number.MAX_SAFE_INTEGER,
        producto: index,
      })
    }

    return posiciones
  }, [empresasQuery.data, productosQuery.data])

  const catalogo = useMemo<VarianteSeleccionable[]>(() => {
    const items: VarianteSeleccionable[] = []
    const ordenTalla = (nombre: string) =>
      tallasQuery.data?.find((talla) => talla.nombre === nombre)?.order ?? Number.MAX_SAFE_INTEGER

    for (const producto of productosQuery.data?.productos ?? []) {
      if (!producto.activo) continue

      const tipo = producto.tipoPrendaId ? tipoPorId.get(producto.tipoPrendaId) ?? null : null
      const empresa = producto.empresaId ? empresaPorId.get(producto.empresaId) ?? null : null

      for (const variante of variantesPorProducto.get(producto.id) ?? []) {
        const talla = tallaPorId.get(variante.tallaId)

        if (!talla) continue

        items.push({
          productoId: producto.id,
          varianteId: variante.id,
          nombre: producto.nombre,
          tipoPrenda: tipo?.nombre ?? null,
          empresa: empresa?.nombre ?? null,
          talla: talla.nombre,
          precio: variante.precio,
          medidasTemplate: tipo?.medidas ?? [],
        })
      }
    }

    return items.sort((a, b) => {
      const ordenA = ordenProducto.get(a.productoId)
      const ordenB = ordenProducto.get(b.productoId)
      const empresaA = ordenA?.empresa ?? Number.MAX_SAFE_INTEGER
      const empresaB = ordenB?.empresa ?? Number.MAX_SAFE_INTEGER

      return (
        empresaA - empresaB ||
        (ordenA?.producto ?? Number.MAX_SAFE_INTEGER) -
          (ordenB?.producto ?? Number.MAX_SAFE_INTEGER) ||
        ordenTalla(a.talla) - ordenTalla(b.talla) ||
        a.talla.localeCompare(b.talla, 'es')
      )
    })
  }, [
    productosQuery.data,
    variantesPorProducto,
    tipoPorId,
    empresaPorId,
    tallaPorId,
    tallasQuery.data,
    ordenProducto,
  ])

  const isLoading =
    productosQuery.isPending ||
    tallasQuery.isPending ||
    tiposPrendaQuery.isPending ||
    empresasQuery.isPending

  const empresasErrorMessage = empresasQuery.isError
    ? mensaje(empresasQuery.error, 'No se pudieron cargar las empresas.')
    : null

  const errorMessage =
    empresasErrorMessage ??
    (productosQuery.isError
      ? mensaje(productosQuery.error, 'No se pudieron cargar los productos.')
      : tallasQuery.isError
        ? mensaje(tallasQuery.error, 'No se pudieron cargar las tallas.')
        : tiposPrendaQuery.isError
          ? mensaje(tiposPrendaQuery.error, 'No se pudieron cargar los tipos de prenda.')
          : null)

  const retry = () => {
    void empresasQuery.refetch()
    void productosQuery.refetch()
    void tallasQuery.refetch()
    void tiposPrendaQuery.refetch()
  }

  return {
    catalogo,
    empresas,
    isLoading,
    errorMessage,
    empresasPending: empresasQuery.isPending,
    empresasErrorMessage,
    retry,
    retryEmpresas: () => void empresasQuery.refetch(),
  }
}
