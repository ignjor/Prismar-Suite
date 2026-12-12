import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
import { ModulePlaceholder } from './components/ModulePlaceholder'
import { NAV_ITEMS } from './components/navigation'
import { DEFAULT_ROUTE, RedirectIfAuthenticated, RequireAuth } from './features/auth/RouteGuards'
import { LoginPage } from './features/auth/LoginPage'
import { TallasPage } from './features/tallas/TallasPage'

const PENDING_MODULES = NAV_ITEMS.filter((item) => item.path !== DEFAULT_ROUTE)

function App() {
  return (
    <Routes>
      <Route element={<RedirectIfAuthenticated />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to={DEFAULT_ROUTE} replace />} />
          <Route path="/tallas" element={<TallasPage />} />

          {PENDING_MODULES.map((module) => (
            <Route
              key={module.path}
              path={module.path}
              element={<ModulePlaceholder title={module.label} description={module.description} />}
            />
          ))}
        </Route>
      </Route>

      <Route path="*" element={<Navigate to={DEFAULT_ROUTE} replace />} />
    </Routes>
  )
}

export default App
