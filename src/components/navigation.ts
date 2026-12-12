import { ClipboardList, Landmark, Package, Ruler, Shirt } from 'lucide-react'

type NavIcon = typeof Ruler

export type NavItem = {
  path: string
  label: string
  description: string
  icon: NavIcon
}

/** Única fuente de verdad de la navegación principal de Prismar Suite. */
export const NAV_ITEMS: NavItem[] = [
  {
    path: '/pedidos',
    label: 'Pedidos',
    description: 'Registra y sigue los pedidos de los clientes de Prismar.',
    icon: ClipboardList,
  },
  {
    path: '/cuentas',
    label: 'Cuentas',
    description: 'Administra las cuentas bancarias y los movimientos de la empresa.',
    icon: Landmark,
  },
  {
    path: '/productos',
    label: 'Productos',
    description: 'Administra los productos disponibles para los pedidos.',
    icon: Package,
  },
  {
    path: '/tipos-de-prenda',
    label: 'Tipos de Prenda',
    description: 'Define los tipos de prenda y las medidas que utiliza cada uno.',
    icon: Shirt,
  },
  {
    path: '/tallas',
    label: 'Tallas',
    description: 'Administra las tallas disponibles para los productos de Prismar.',
    icon: Ruler,
  },
]
