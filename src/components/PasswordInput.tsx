import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type Ref,
} from 'react'
import { Eye, EyeOff } from 'lucide-react'

type PasswordInputProps = Omit<ComponentPropsWithoutRef<'input'>, 'type'> & {
  /** Ref de React Hook Form: se reenvía al input real. */
  ref?: Ref<HTMLInputElement>
}

type CaretPosition = { start: number; end: number }

/** Asigna una ref de objeto o de callback sin depender de su forma. */
function assignRef(ref: Ref<HTMLInputElement> | undefined, node: HTMLInputElement | null) {
  if (!ref) return

  if (typeof ref === 'function') {
    ref(node)
    return
  }

  ;(ref as { current: HTMLInputElement | null }).current = node
}

/**
 * Campo de contraseña con control para mostrar u ocultar el valor.
 *
 * La visibilidad es estado local y no se persiste: cada vez que el formulario
 * vuelve a abrirse, la contraseña comienza oculta. Alternar la visibilidad solo
 * cambia el atributo `type` del mismo input, por lo que no se pierde el valor,
 * el foco ni el formulario.
 */
export function PasswordInput({ ref, id, disabled, ...inputProps }: PasswordInputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const inputRef = useRef<HTMLInputElement | null>(null)
  const externalRef = useRef(ref)
  const caretRef = useRef<CaretPosition | null>(null)
  const [isVisible, setIsVisible] = useState(false)

  useLayoutEffect(() => {
    externalRef.current = ref
  }, [ref])

  const setInputRef = useCallback((node: HTMLInputElement | null) => {
    inputRef.current = node
    assignRef(externalRef.current, node)
  }, [])

  // Al cambiar `type`, algunos navegadores mueven el cursor al final. Se
  // restaura la selección previa solo si el foco seguía en el input.
  useLayoutEffect(() => {
    const input = inputRef.current
    const caret = caretRef.current

    caretRef.current = null

    if (!input || !caret || document.activeElement !== input) return

    input.setSelectionRange(caret.start, caret.end)
  }, [isVisible])

  const toggleVisibility = () => {
    const input = inputRef.current

    if (input) {
      const end = input.value.length

      caretRef.current = {
        start: input.selectionStart ?? end,
        end: input.selectionEnd ?? end,
      }
    }

    setIsVisible((visible) => !visible)
  }

  const actionLabel = isVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'

  return (
    <div className="password-field">
      <input
        {...inputProps}
        id={inputId}
        ref={setInputRef}
        type={isVisible ? 'text' : 'password'}
        disabled={disabled}
      />

      <button
        type="button"
        className="password-field__toggle"
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleVisibility}
        disabled={disabled}
        aria-label={actionLabel}
        aria-pressed={isVisible}
        aria-controls={inputId}
        title={actionLabel}
      >
        {isVisible ? (
          <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
