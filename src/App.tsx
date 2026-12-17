import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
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
import { DashboardPage } from './features/dashboard/DashboardPage'
import { EmpresasPage } from './features/empresas/EmpresasPage'
import { PedidoDetallePage } from './features/pedidos/PedidoDetallePage'
import { PedidosPage } from './features/pedidos/PedidosPage'
import { ProductosPage } from './features/productos/ProductosPage'
import { TallasPage } from './features/tallas/TallasPage'
import { TiposPrendaPage } from './features/tipos-prenda/TiposPrendaPage'
import { UsersPage } from './features/users/UsersPage'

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
              <Route path="/dashboard" element={<DashboardPage />} />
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

