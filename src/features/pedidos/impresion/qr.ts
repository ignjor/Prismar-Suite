import qrcode from 'qrcode-generator'

/**
 * Parámetros del QR compartidos por la vista previa y los comandos ESC/POS.
 * La MPT-II imprime el código mediante sus comandos nativos; esta dependencia
 * solo dibuja la misma matriz en el modal.
 */
export const QR_NIVEL_CORRECCION = 'M'

/** Byte ESC/POS del nivel de corrección: 0x31 = '1' → nivel M. */
export const QR_NIVEL_ESC_POS = 0x31

/** Módulos de 6 puntos: legible en 58 mm sin salir del ancho de 384 puntos. */
export const QR_TAMANO_MODULO = 6

export type MatrizQr = {
  modulos: number
  filas: boolean[][]
}

export function crearMatrizQr(datos: string): MatrizQr {
  const qr = qrcode(0, QR_NIVEL_CORRECCION)

  qr.addData(datos)
  qr.make()

  const modulos = qr.getModuleCount()

  const filas = Array.from({ length: modulos }, (_, fila) =>
    Array.from({ length: modulos }, (_, columna) => qr.isDark(fila, columna)),
  )

  return { modulos, filas }
}

/** Un solo `path` SVG para todos los módulos oscuros del QR. */
export function caminoQr(filas: boolean[][]): string {
  const segmentos: string[] = []

  filas.forEach((fila, indiceFila) => {
    fila.forEach((oscuro, indiceColumna) => {
      if (oscuro) segmentos.push(`M${indiceColumna} ${indiceFila}h1v1h-1z`)
    })
  })

  return segmentos.join('')
}
