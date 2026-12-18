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

/** Grupos visuales del menú; cada grupo se separa con un espacio en la barra lateral. */
export type NavGroup = 'pedidos' | 'operacion' | 'finanzas' | 'administracion'

export type NavItem = {
  path: string
  label: string
  description: string
  icon: NavIcon
  group: NavGroup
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
    group: 'pedidos',
    roles: BUSINESS_ROLES,
  },
  {
    path: '/productos',
    label: 'Productos',
    description: 'Administra los productos disponibles para los pedidos.',
    icon: Package,
    group: 'operacion',
    roles: BUSINESS_ROLES,
  },
  {
    path: '/empresas',
    label: 'Empresas',
    description: 'Administra las empresas con las que trabaja Prismar.',
    icon: Building2,
    group: 'operacion',
    roles: ALL_ROLES,
  },
  {
    path: '/tipos-de-prenda',
    label: 'Tipos de prenda',
    description: 'Define los tipos de prenda y las medidas que utiliza cada uno.',
    icon: Shirt,
    group: 'operacion',
    roles: ALL_ROLES,
  },
  {
    path: '/tallas',
    label: 'Tallas',
    description: 'Administra las tallas disponibles para los productos de Prismar.',
    icon: Ruler,
    group: 'operacion',
    roles: ALL_ROLES,
  },
  {
    path: '/dashboard',
    label: 'Dashboard financiero',
    description: 'Resumen general de la operación de Prismar.',
    icon: PiggyBank,
    group: 'finanzas',
    roles: BUSINESS_ROLES,
  },
  {
    path: '/cuentas-bancarias',
    label: 'Cuentas Bancarias',
    description: 'Administra las cuentas bancarias disponibles para registrar pagos.',
    icon: CreditCard,
    group: 'finanzas',
    roles: BUSINESS_ROLES,
  },
  {
    path: '/usuarios',
    label: 'Gestionar usuarios',
    description: 'Administra los usuarios y sus permisos de acceso a Prismar Suite.',
    icon: Users,
    group: 'administracion',
    roles: ADMIN_ROLES,
  },
]

/**
 * Devuelve los módulos permitidos para el rol agrupados por `group`, en el
 * orden de NAV_ITEMS. Un rol nulo no ve nada y los grupos sin elementos
 * visibles no se devuelven.
 */
export function getNavGroupsForRole(role: AppRole | null): NavItem[][] {
  if (!role) return []

  const groups: NavItem[][] = []

  for (const item of NAV_ITEMS) {
    if (!item.roles.includes(role)) continue

    const currentGroup = groups[groups.length - 1]

    if (currentGroup && currentGroup[0].group === item.group) {
      currentGroup.push(item)
    } else {
      groups.push([item])
    }
  }

  return groups
}

