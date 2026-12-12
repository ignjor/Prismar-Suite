/**
 * Normaliza un nombre de catálogo: UPPERCASE y sin espacios al inicio ni al final.
 *
 * La base de datos aplica la misma normalización mediante triggers, de modo que
 * el valor canónico no depende de que la operación se haya enviado desde la UI.
 */
export function normalizeUppercaseText(value: string): string {
  return value.trim().toUpperCase()
}
