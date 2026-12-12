import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/auth-context'
import { canManageBusinessData } from '../auth/roles'
import { useEmpresasQuery } from '../empresas/use-empresas'
import { useTallasQuery } from '../tallas/use-tallas'
import { useTiposPrendaQuery } from '../tipos-prenda/use-tipos-prenda'
import { ProductoDeleteModal } from './ProductoDeleteModal'
import { ProductoEstadoModal } from './ProductoEstadoModal'
import { ProductoFormModal } from './ProductoFormModal'
import { ProductoRow } from './ProductoRow'
import type {
  Producto,
  ProductoEstadoFiltro,
  ProductoInput,
  ProductoVariante,
} from './productos-api'
import {
  useCreateProducto,
  useDeleteProducto,
  useProductosQuery,
  useSetProductoActivo,
  useUpdateProducto,
} from './use-productos'

type GrupoProductos = {
  key: string
  nombre: string
  productos: Producto[]
}

const SIN_EMPRESA_KEY = 'sin-empresa'

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function ProductosSkeleton() {
  return (
    <div className="productos-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Cargando productos…</span>

      {[0, 1, 2].map((group) => (
        <div className="productos-skeleton__group" key={group} aria-hidden="true">
          <span className="skeleton productos-skeleton__title" />

          {[0, 1].map((row) => (
            <span className="skeleton productos-skeleton__row" key={row} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function ProductosPage() {
  const { session, role } = useAuth()
  const userId = session?.user.id
  const canManage = canManageBusinessData(role)
  const canDelete = role === 'admin'

  const productosQuery = useProductosQuery(userId)
  const empresasQuery = useEmpresasQuery(userId)
  const tallasQuery = useTallasQuery(userId)
  const tiposPrendaQuery = useTiposPrendaQuery(userId)

  const createMutation = useCreateProducto(userId)
  const updateMutation = useUpdateProducto(userId)
  const estadoMutation = useSetProductoActivo(userId)
  const deleteMutation = useDeleteProducto(userId)

  const [searchTerm, setSearchTerm] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<ProductoEstadoFiltro>('activos')
  const [gruposCerrados, setGruposCerrados] = useState<Record<string, boolean>>({})
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [formTarget, setFormTarget] = useState<{ producto: Producto | null } | null>(null)
  const [estadoTarget, setEstadoTarget] = useState<Producto | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Producto | null>(null)

  const empresasData = empresasQuery.data
  const tallasData = tallasQuery.data
  const tiposPrendaData = tiposPrendaQuery.data
  const snapshot = productosQuery.data

  const empresas = useMemo(() => empresasData ?? [], [empresasData])
  const tallas = useMemo(() => tallasData ?? [], [tallasData])
  const tiposPrenda = useMemo(() => tiposPrendaData ?? [], [tiposPrendaData])

  const empresaPorId = useMemo(
    () => new Map(empresas.map((empresa) => [empresa.id, empresa])),
    [empresas],
  )
  const tipoPorId = useMemo(
    () => new Map(tiposPrenda.map((tipo) => [tipo.id, tipo])),
    [tiposPrenda],
  )

  const variantesPorProducto = useMemo(() => {
    const map = new Map<string, ProductoVariante[]>()

    for (const variante of snapshot?.variantes ?? []) {
      const actuales = map.get(variante.productoId)

      if (actuales) actuales.push(variante)
      else map.set(variante.productoId, [variante])
    }

    return map
  }, [snapshot])

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')

  const filteredProductos = useMemo(() => {
    const productos = snapshot?.productos ?? []

    return productos.filter((producto) => {
      if (estadoFiltro === 'activos' && !producto.activo) return false
      if (estadoFiltro === 'inactivos' && producto.activo) return false

      if (!normalizedSearch) return true

      const empresa = producto.empresaId
        ? empresaPorId.get(producto.empresaId)?.nombre ?? ''
        : ''
      const tipo = producto.tipoPrendaId ? tipoPorId.get(producto.tipoPrendaId)?.nombre ?? '' : ''

      return `${producto.nombre} ${empresa} ${tipo}`
        .toLocaleLowerCase('es')
        .includes(normalizedSearch)
    })
  }, [snapshot, estadoFiltro, normalizedSearch, empresaPorId, tipoPorId])

  // La agrupación usa el catálogo actual de Empresas, ya ordenado por "order".
  // No se guarda ninguna copia del orden dentro de los productos.
  const grupos = useMemo<GrupoProductos[]>(() => {
    const porEmpresa = new Map<string, Producto[]>()
    const sinEmpresa: Producto[] = []

    for (const producto of filteredProductos) {
      if (producto.empresaId && empresaPorId.has(producto.empresaId)) {
        const actuales = porEmpresa.get(producto.empresaId)

        if (actuales) actuales.push(producto)
        else porEmpresa.set(producto.empresaId, [producto])
      } else {
        sinEmpresa.push(producto)
      }
    }

    const resultado: GrupoProductos[] = []

    for (const empresa of empresas) {
      const productos = porEmpresa.get(empresa.id)

      if (productos && productos.length > 0) {
        resultado.push({ key: empresa.id, nombre: empresa.nombre, productos })
      }
    }

    if (sinEmpresa.length > 0) {
      resultado.push({
        key: SIN_EMPRESA_KEY,
        nombre: 'SIN EMPRESA ASIGNADA',
        productos: sinEmpresa,
      })
    }

    return resultado
  }, [filteredProductos, empresaPorId, empresas])

  const totalProductos = snapshot?.productos.length ?? 0
  const tieneFiltros = Boolean(normalizedSearch) || estadoFiltro !== 'activos'
  const catalogsLoading =
    empresasQuery.isPending || tallasQuery.isPending || tiposPrendaQuery.isPending
  const catalogError = empresasQuery.isError
    ? getErrorMessage(empresasQuery.error, 'No se pudieron cargar las empresas.')
    : tallasQuery.isError
      ? getErrorMessage(tallasQuery.error, 'No se pudieron cargar las tallas.')
      : tiposPrendaQuery.isError
        ? getErrorMessage(tiposPrendaQuery.error, 'No se pudieron cargar los tipos de prenda.')
        : null

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isBusy = isSaving || estadoMutation.isPending || deleteMutation.isPending

  const retryCatalogs = () => {
    void empresasQuery.refetch()
    void tallasQuery.refetch()
    void tiposPrendaQuery.refetch()
  }

  // Cierre del detalle al pulsar fuera del producto expandido. Se ignoran los
  // menús flotantes y los modales (se renderizan en portales fuera de la fila).
  useEffect(() => {
    if (!expandedId) return

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null

      if (!target) return
      if (target.closest('.overlay') || target.closest('[role="menu"]')) return

      const fila = target.closest('[data-producto-id]')

      if (fila?.getAttribute('data-producto-id') === expandedId) return

      setExpandedId(null)
    }

    document.addEventListener('mousedown', handlePointerDown)

    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [expandedId])

  useEffect(() => {
    if (!expandedId) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('[role="dialog"]')) return

      setExpandedId(null)
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [expandedId])

  const toggleProducto = (producto: Producto) => {
    setExpandedId((current) => (current === producto.id ? null : producto.id))
  }

  const toggleGrupo = (grupo: GrupoProductos) => {
    const seCierra = !gruposCerrados[grupo.key]

    setGruposCerrados((current) => ({ ...current, [grupo.key]: seCierra }))

    if (seCierra && expandedId && grupo.productos.some((producto) => producto.id === expandedId)) {
      setExpandedId(null)
    }
  }

  const limpiarFiltros = () => {
    setSearchTerm('')
    setEstadoFiltro('activos')
  }

  const handleSave = async (input: ProductoInput) => {
    if (!formTarget) return

    const { producto } = formTarget

    try {
      if (producto) {
        await updateMutation.mutateAsync({ id: producto.id, input })
        toast.success('Producto actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Producto creado.')
      }

      setExpandedId(null)
      setFormTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar el producto.'))
    }
  }

  const handleEstado = async () => {
    if (!estadoTarget) return

    try {
      await estadoMutation.mutateAsync({ id: estadoTarget.id, activo: !estadoTarget.activo })
      toast.success(estadoTarget.activo ? 'Producto desactivado.' : 'Producto reactivado.')
      setExpandedId((current) => (current === estadoTarget.id ? null : current))
      setEstadoTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo cambiar el estado del producto.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      toast.success('Producto eliminado.')
      setExpandedId((current) => (current === deleteTarget.id ? null : current))
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el producto.'))
    }
  }

  const renderPanelContent = () => {
    if (productosQuery.isPending) {
      return <ProductosSkeleton />
    }

    if (productosQuery.isError) {
      return (
        <div className="productos-feedback">
          <div className="banner banner--error" role="alert">
            <span>
              {getErrorMessage(productosQuery.error, 'No se pudieron cargar los productos.')}
            </span>

            <button
              type="button"
              className="btn btn--sm btn--secondary"
              onClick={() => void productosQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        </div>
      )
    }

    if (grupos.length > 0) {
      return (
        <div className="productos-groups">
          {grupos.map((grupo) => {
            const abierto = !gruposCerrados[grupo.key]
            const panelId = `grupo-panel-${grupo.key}`
            const headingId = `grupo-${grupo.key}`

            return (
              <section className="productos-group" key={grupo.key} aria-labelledby={headingId}>
                <h2 className="productos-group__heading">
                  <button
                    type="button"
                    className="productos-group__toggle"
                    aria-expanded={abierto}
                    aria-controls={panelId}
                    onClick={() => toggleGrupo(grupo)}
                  >
                    <ChevronRight
                      size={16}
                      strokeWidth={2}
                      className={abierto ? 'group-chevron is-open' : 'group-chevron'}
                      aria-hidden="true"
                    />

                    <span className="productos-group__name" id={headingId}>
                      {grupo.nombre}
                    </span>

                    <span className="productos-group__count">
                      {grupo.productos.length}
                      <span className="visually-hidden">
                        {' '}
                        {grupo.productos.length === 1 ? 'producto' : 'productos'}
                      </span>
                    </span>
                  </button>
                </h2>

                <div className="productos-group__panel" id={panelId} hidden={!abierto}>
                  <div className="productos-list__head" aria-hidden="true">
                    <span>Producto</span>
                    <span>Tipo de prenda</span>
                    <span>Empresa</span>
                    <span />
                  </div>

                  <ul className="productos-list">
                    {grupo.productos.map((producto) => (
                      <ProductoRow
                        key={producto.id}
                        producto={producto}
                        tipo={
                          producto.tipoPrendaId
                            ? tipoPorId.get(producto.tipoPrendaId) ?? null
                            : null
                        }
                        empresa={
                          producto.empresaId
                            ? empresaPorId.get(producto.empresaId) ?? null
                            : null
                        }
                        variantes={variantesPorProducto.get(producto.id) ?? []}
                        tallas={tallas}
                        isExpanded={expandedId === producto.id}
                        isBusy={isBusy}
                        canDelete={canDelete}
                        onToggle={() => toggleProducto(producto)}
                        onEdit={() => setFormTarget({ producto })}
                        onToggleActivo={() => setEstadoTarget(producto)}
                        onDelete={() => setDeleteTarget(producto)}
                      />
                    ))}
                  </ul>
                </div>
              </section>
            )
          })}
        </div>
      )
    }

    if (tieneFiltros) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Sin resultados</p>
          <p className="empty-state__text">
            Ningún producto coincide con la búsqueda o el filtro seleccionado.
          </p>

          <div className="empty-state__actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          </div>
        </div>
      )
    }

    if (totalProductos > 0) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">No hay productos activos</p>
          <p className="empty-state__text">
            Todos los productos están desactivados. Cambia el filtro a «Todos» para verlos o
            reactiva uno.
          </p>

          <div className="empty-state__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setEstadoFiltro('todos')}
            >
              Ver todos
            </button>
          </div>
        </div>
      )
    }

    if (!canManage) {
      return (
        <div className="empty-state">
          <p className="empty-state__title">Todavía no hay productos</p>
          <p className="empty-state__text">
            Pide a un administrador o manager que cree el primer producto.
          </p>
        </div>
      )
    }

    return (
      <div className="empty-state">
        <p className="empty-state__title">Todavía no hay productos</p>
        <p className="empty-state__text">
          Crea el primer producto y asigna sus tallas con precio para preparar los pedidos.
        </p>

        <div className="empty-state__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setFormTarget({ producto: null })}
          >
            <Plus size={15} aria-hidden="true" />
            Nuevo producto
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Productos</h1>
          <p className="page-head__text">
            Administra los productos, sus tallas, precios y stock por empresa.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setFormTarget({ producto: null })}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nuevo producto
          </button>
        )}
      </header>

      <section className="card productos-panel" aria-label="Listado de productos">
        <div className="toolbar">
          <div className="toolbar__search">
            <Search
              size={15}
              strokeWidth={1.75}
              className="toolbar__search-icon"
              aria-hidden="true"
            />

            <input
              className="input"
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar producto, empresa o tipo"
              aria-label="Buscar producto por nombre, empresa o tipo de prenda"
            />
          </div>

          <label className="productos-filtro">
            <span className="visually-hidden">Filtrar productos por estado</span>

            <select
              className="select toolbar__filter"
              value={estadoFiltro}
              onChange={(event) => setEstadoFiltro(event.target.value as ProductoEstadoFiltro)}
            >
              <option value="activos">Activos</option>
              <option value="todos">Todos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>

          <span className="toolbar__meta">
            {filteredProductos.length}{' '}
            {filteredProductos.length === 1 ? 'producto' : 'productos'}
          </span>
        </div>

        {renderPanelContent()}
      </section>

      {formTarget && (
        <ProductoFormModal
          producto={formTarget.producto}
          variantes={
            formTarget.producto
              ? variantesPorProducto.get(formTarget.producto.id) ?? []
              : []
          }
          tiposPrenda={tiposPrenda}
          empresas={empresas}
          tallas={tallas}
          isLoadingCatalogs={catalogsLoading}
          catalogError={catalogError}
          onRetryCatalogs={retryCatalogs}
          canDeleteVariantes={canDelete}
          isSaving={isSaving}
          onClose={() => setFormTarget(null)}
          onSave={(input) => void handleSave(input)}
        />
      )}

      {estadoTarget && (
        <ProductoEstadoModal
          producto={estadoTarget}
          isPending={estadoMutation.isPending}
          onClose={() => setEstadoTarget(null)}
          onConfirm={() => void handleEstado()}
        />
      )}

      {deleteTarget && (
        <ProductoDeleteModal
          producto={deleteTarget}
          variantesCount={variantesPorProducto.get(deleteTarget.id)?.length ?? 0}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </>
  )
}
