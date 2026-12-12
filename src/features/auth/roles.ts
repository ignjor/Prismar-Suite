/**
 * Roles admitidos por Prismar Suite.
 *
 * La fuente de verdad es public.users.role. Las comprobaciones del cliente solo
 * mejoran la experiencia: PostgreSQL (RLS) y la Edge Function admin-users son
 * quienes autorizan de verdad.
 */
export const APP_ROLES = ['admin', 'manager', 'user'] as const

export type AppRole = (typeof APP_ROLES)[number]

export const ALL_ROLES: AppRole[] = ['admin', 'manager', 'user']
export const BUSINESS_ROLES: AppRole[] = ['admin', 'manager']
export const ADMIN_ROLES: AppRole[] = ['admin']

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  manager: 'Manager',
  user: 'Usuario',
}

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value)
}

/** Admin y Manager administran los módulos empresariales. */
export function canManageBusinessData(role: AppRole | null): boolean {
  return role === 'admin' || role === 'manager'
}

/** Solo Admin puede administrar cuentas de usuario. */
export function canManageUsers(role: AppRole | null): boolean {
  return role === 'admin'
}
