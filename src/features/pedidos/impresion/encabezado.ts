/** Ancho de impresión de la MPT-II en puntos. */
export const ENCABEZADO_ANCHO = 384

/** Alto del encabezado validado en las pruebas físicas. */
export const ENCABEZADO_ALTO = 84

const ICONO_LADO = 68
const ICONO_ESCALA = ICONO_LADO / 24
const SEPARACION_ICONO_TEXTO = 14
const UMBRAL_MONOCROMO = 128

/** Trazados del icono Dress de Lucide, idénticos a `src/components/DressIcon.tsx`. */
const TRAZOS_ICONO = [
  'M16 2v3a5.14 5.14 0 0 1 .7 4.8l-.2.5a7.64 7.64 0 0 0 .4 6.3C17.7 17.9 19 20 19 20s-3.1 2-7 2-7-2-7-2 1.3-2.1 2.1-3.5a7.64 7.64 0 0 0 .4-6.2l-.2-.5A5.66 5.66 0 0 1 8 5V2',
  'M16 5c-1.8 0-3.3 1-4 2.5C11.3 6 9.8 5 8 5',
]

export type RasterEncabezado = {
  anchoBytes: number
  alto: number
  datos: Uint8Array
}

export type EncabezadoTicket = {
  /** Imagen para la vista previa; sale del mismo canvas que el raster. */
  dataUrl: string
  raster: RasterEncabezado
}

function dibujarIcono(contexto: CanvasRenderingContext2D, x: number, y: number) {
  contexto.save()
  contexto.translate(x, y)
  contexto.scale(ICONO_ESCALA, ICONO_ESCALA)
  contexto.strokeStyle = '#000000'
  contexto.lineWidth = 2
  contexto.lineCap = 'round'
  contexto.lineJoin = 'round'

  for (const trazo of TRAZOS_ICONO) {
    contexto.stroke(new Path2D(trazo))
  }

  contexto.restore()
}

/**
 * Genera el encabezado gráfico (384 × 84) como imagen para la vista previa y
 * como raster monocromo para ESC/POS. Ambos salen del mismo canvas.
 */
export function crearEncabezadoTicket(): EncabezadoTicket {
  const canvas = document.createElement('canvas')
  canvas.width = ENCABEZADO_ANCHO
  canvas.height = ENCABEZADO_ALTO

  const contexto = canvas.getContext('2d', { willReadFrequently: true })

  if (!contexto) {
    throw new Error('No se pudo generar el encabezado del ticket.')
  }

  contexto.fillStyle = '#ffffff'
  contexto.fillRect(0, 0, ENCABEZADO_ANCHO, ENCABEZADO_ALTO)

  const iconoX = 86
  const iconoY = (ENCABEZADO_ALTO - ICONO_LADO) / 2
  const textoX = iconoX + ICONO_LADO + SEPARACION_ICONO_TEXTO

  dibujarIcono(contexto, iconoX, iconoY)

  contexto.fillStyle = '#000000'
  contexto.textAlign = 'left'
  contexto.textBaseline = 'alphabetic'
  contexto.font = 'bold 34px Arial, sans-serif'
  contexto.fillText('PRISMAR', textoX, 39)
  contexto.font = 'bold 18px Arial, sans-serif'
  contexto.fillText('CONFECCIONES', textoX, 63)

  const { data } = contexto.getImageData(0, 0, ENCABEZADO_ANCHO, ENCABEZADO_ALTO)
  const anchoBytes = ENCABEZADO_ANCHO / 8
  const raster = new Uint8Array(anchoBytes * ENCABEZADO_ALTO)

  for (let y = 0; y < ENCABEZADO_ALTO; y += 1) {
    for (let x = 0; x < ENCABEZADO_ANCHO; x += 1) {
      const indice = (y * ENCABEZADO_ANCHO + x) * 4
      const luminancia = 0.299 * data[indice] + 0.587 * data[indice + 1] + 0.114 * data[indice + 2]

      if (luminancia < UMBRAL_MONOCROMO) {
        raster[y * anchoBytes + (x >> 3)] |= 0x80 >> (x & 7)
      }
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    raster: { anchoBytes, alto: ENCABEZADO_ALTO, datos: raster },
  }
}
