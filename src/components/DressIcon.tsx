type DressIconProps = {
  /** Lado del icono en píxeles. */
  size?: number
  /** Grosor del trazo; 2 es el valor original del icono de Lucide. */
  strokeWidth?: number
  className?: string
}

/**
 * Icono Dress de Lucide que identifica a Prismar Suite. Conserva los trazados
 * originales y usa negro fijo, sin heredar el color del texto.
 */
export function DressIcon({ size = 24, strokeWidth = 2, className }: DressIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#000000"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `dress-icon ${className}` : 'dress-icon'}
      focusable={false}
      aria-hidden="true"
    >
      <path d="M16 2v3a5.14 5.14 0 0 1 .7 4.8l-.2.5a7.64 7.64 0 0 0 .4 6.3C17.7 17.9 19 20 19 20s-3.1 2-7 2-7-2-7-2 1.3-2.1 2.1-3.5a7.64 7.64 0 0 0 .4-6.2l-.2-.5A5.66 5.66 0 0 1 8 5V2" />
      <path d="M16 5c-1.8 0-3.3 1-4 2.5C11.3 6 9.8 5 8 5" />
    </svg>
  )
}
