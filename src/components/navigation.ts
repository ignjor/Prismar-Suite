import {
  Building2,
  ClipboardList,
  CreditCard,
  PiggyBank,
  Package,
  Ruler,
  Shirt,
  Users
} from 'lucide-react'

import { ADMIN_ROLES, ALL_ROLES, BUSINESS_ROLES, type AppRole } from '../features/auth/roles'

type NavIcon = typeof Ruler

export type NavItem = {
  path: string
  label: string
  description: string
  icon: NavIcon
  /** Roles que pueden ver y abrir el módulo. Denegación por defecto. */
  roles: AppRole[]
}

/**
 * Configuración visual de la navegación principal. Las rutas se declaran de
 * forma explícita en App.tsx y se protegen con guardias de rol.
 */
export const NAV_ITEMS: NavItem[] = [

  {
    path: '/pedidos',
    label: 'Pedidos',
    description: 'Registra y sigue los pedidos de los clientes de Prismar.',
    icon: ClipboardList,
    roles: BUSINESS_ROLES,
  },
  {
    path: '/productos',
    label: 'Productos',
    description: 'Administra los productos disponibles para los pedidos.',
    icon: Package,
    roles: BUSINESS_ROLES,
  },
  {
    path: '/empresas',
    label: 'Empresas',
    description: 'Administra las empresas con las que trabaja Prismar.',
    icon: Building2,
    roles: ALL_ROLES,
  },
  {
    path: '/tipos-de-prenda',
    label: 'Tipos de prenda',
    description: 'Define los tipos de prenda y las medidas que utiliza cada uno.',
    icon: Shirt,
    roles: ALL_ROLES,
  },
  {
    path: '/tallas',
    label: 'Tallas',
    description: 'Administra las tallas disponibles para los productos de Prismar.',
    icon: Ruler,
    roles: ALL_ROLES,
  },
  {
    path: '/dashboard',
    label: 'Dashboard financiero',
    description: 'Resumen general de la operación de Prismar.',
    icon: PiggyBank,
    roles: BUSINESS_ROLES,
  },
  {
    path: '/cuentas-bancarias',
    label: 'Cuentas Bancarias',
    description: 'Administra las cuentas bancarias disponibles para registrar pagos.',
    icon: CreditCard,
    roles: BUSINESS_ROLES,
  },
  {
    path: '/usuarios',
    label: 'Gestionar usuarios',
    description: 'Administra los usuarios y sus permisos de acceso a Prismar Suite.',
    icon: Users,
    roles: ADMIN_ROLES,
  },
]

/** Devuelve solo los módulos permitidos para el rol. Un rol nulo no ve nada. */
export function getNavItemsForRole(role: AppRole | null): NavItem[] {
  if (!role) return []

  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}

