import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'

import './index.css'
import './styles/base.css'
import './styles/content-gutters.css'
import './styles/app-shell.css'
import './styles/auth.css'
import './styles/site-footer.css'
import './styles/overlays.css'
import './styles/tallas.css'
import './styles/empresas.css'
import './styles/tipos-prenda.css'
import './styles/productos.css'
import './styles/pedidos.css'
import './styles/pedidos-pagos.css'
import './styles/pedido-impresion.css'
import './styles/pedido-detalle.css'
import './styles/cuentas-bancarias.css'
import './styles/dashboard.css'
import './styles/users.css'

import App from './App.tsx'
import { AuthProvider } from './features/auth/AuthProvider'
import { queryClient } from './lib/query-client'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />

          <Toaster
            position="top-center"
            offset={16}
            toastOptions={{
              style: {
                fontFamily: 'var(--font)',
                fontSize: '14px',
              },
            }}
          />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

