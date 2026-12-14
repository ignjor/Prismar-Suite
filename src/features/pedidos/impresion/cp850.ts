/**
 * Codificación CP850 (DOS Latin-1) para la MPT-II.
 *
 * La impresora se configura con `ESC t 2`, por lo que el texto debe viajar en
 * CP850: `TextEncoder` (UTF-8) produciría caracteres incorrectos en los acentos
 * y en la ñ. Solo se mapean los caracteres españoles comprobados; cualquier
 * carácter fuera de CP850 se sustituye por `?` de forma determinista, sin
 * alterar el resto del contenido.
 */
const MAPA_CP850: Record<string, number> = {
  á: 0xa0,
  é: 0x82,
  í: 0xa1,
  ó: 0xa2,
  ú: 0xa3,
  Á: 0xb5,
  É: 0x90,
  Í: 0xd6,
  Ó: 0xe0,
  Ú: 0xe9,
  ñ: 0xa4,
  Ñ: 0xa5,
  ü: 0x81,
  Ü: 0x9a,
  ç: 0x87,
  Ç: 0x80,
  '¿': 0xa8,
  '¡': 0xad,
}

/** Byte de reemplazo para caracteres no representables en CP850. */
export const REEMPLAZO_CP850 = 0x3f // '?'

export function encodeCP850(texto: string): Uint8Array {
  const bytes = new Uint8Array(texto.length)

  for (let indice = 0; indice < texto.length; indice += 1) {
    const caracter = texto[indice]
    const codigo = texto.charCodeAt(indice)

    if (codigo >= 0x20 && codigo <= 0x7e) {
      bytes[indice] = codigo
      continue
    }

    bytes[indice] = MAPA_CP850[caracter] ?? REEMPLAZO_CP850
  }

  return bytes
}
