import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
import { ModulePlaceholder } from './components/ModulePlaceholder'
import { ScrollToTop } from './components/ScrollToTop'
import {
  DEFAULT_ROUTE,
  RedirectIfAuthenticated,
  RequireAuth,
  RequireRole,
} from './features/auth/RouteGuards'
import { LoginPage } from './features/auth/LoginPage'
import { ADMIN_ROLES, BUSINESS_ROLES } from './features/auth/roles'
import { CuentasBancariasPage } from './features/cuentas-bancarias/CuentasBancariasPage'
import { EmpresasPage } from './features/empresas/EmpresasPage'
import { PedidoDetallePage } from './features/pedidos/PedidoDetallePage'
import { PedidosPage } from './features/pedidos/PedidosPage'
import { ProductosPage } from './features/productos/ProductosPage'
import { TallasPage } from './features/tallas/TallasPage'
import { TiposPrendaPage } from './features/tipos-prenda/TiposPrendaPage'
import { UsersPage } from './features/users/UsersPage'

/**
 * Rutas explícitas de los módulos pendientes. No se derivan de NAV_ITEMS: una
 * entrada de menú nueva no debe publicar una URL por sí sola.
 */
const PENDING_MODULES = [
  {
    path: '/dashboard',
    title: 'Dashboard',
    description: 'Resumen general de la operación de Prismar.',
  },
]

function App() {
  return (
    <>
      <ScrollToTop />

      <Routes>
        <Route element={<RedirectIfAuthenticated />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<Navigate to={DEFAULT_ROUTE} replace />} />
            <Route path="/empresas" element={<EmpresasPage />} />
            <Route path="/tipos-de-prenda" element={<TiposPrendaPage />} />
            <Route path="/tallas" element={<TallasPage />} />

            <Route element={<RequireRole allow={BUSINESS_ROLES} />}>
              <Route path="/pedidos" element={<PedidosPage />} />
              <Route path="/pedido/:id" element={<PedidoDetallePage />} />
              <Route path="/productos" element={<ProductosPage />} />

              {PENDING_MODULES.map((module) => (
                <Route
                  key={module.path}
                  path={module.path}
                  element={
                    <ModulePlaceholder title={module.title} description={module.description} />
                  }
                />
              ))}

              <Route path="/cuentas-bancarias" element={<CuentasBancariasPage />} />

              {/* Compatibilidad: la antigua ruta /cuentas ahora es Dashboard. */}
              <Route path="/cuentas" element={<Navigate to="/dashboard" replace />} />
            </Route>

            <Route element={<RequireRole allow={ADMIN_ROLES} />}>
              <Route path="/usuarios" element={<UsersPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to={DEFAULT_ROUTE} replace />} />
      </Routes>
    </>
  )
}

export default App

