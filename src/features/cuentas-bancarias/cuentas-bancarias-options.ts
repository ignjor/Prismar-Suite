/**
 * Catálogos estáticos de bancos y tipos de cuenta de Chile.
 *
 * Se centralizan aquí para actualizarlos sin tocar componentes. La lista debe
 * coincidir con las funciones public.cuenta_bancaria_banco_valido y
 * public.cuenta_bancaria_tipo_valido de PostgreSQL, que son la validación real.
 */
export const BANCOS_CHILE = [
  'Banco de Chile',
  'Banco del Estado de Chile (BancoEstado)',
  'Banco Internacional',
  'Scotiabank Chile',
  'Banco de Crédito e Inversiones (BCI)',
  'Banco BICE',
  'HSBC Bank (Chile)',
  'Banco Santander-Chile',
  'Banco Itaú Chile',
  'Banco Falabella',
  'Banco Ripley',
  'Banco Consorcio',
  'Banco BTG Pactual Chile',
  'Tanner Banco Digital',
  'Tenpo Bank Chile',
  'JPMorgan Chase Bank, N.A. (Agencia en Chile)',
  'China Construction Bank (Agencia en Chile)',
  'Bank of China (Agencia en Chile)',
  'Otro',
] as const

export const TIPOS_CUENTA = [
  'Cuenta Corriente',
  'Cuenta Vista',
  'Cuenta de Ahorro',
  'Cuenta RUT',
  'Otro',
] as const

export type BancoChile = (typeof BANCOS_CHILE)[number]
export type TipoCuenta = (typeof TIPOS_CUENTA)[number]

export function isBancoChile(value: string): boolean {
  return (BANCOS_CHILE as readonly string[]).includes(value)
}

export function isTipoCuenta(value: string): boolean {
  return (TIPOS_CUENTA as readonly string[]).includes(value)
}
