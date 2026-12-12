import type { FieldError, FieldErrors, FieldValues, Resolver } from 'react-hook-form'
import type { ZodType } from 'zod'

/**
 * Adaptador mínimo entre Zod y React Hook Form.
 * Devuelve el primer mensaje de error de cada campo para mostrarlo junto al input.
 */
export function createZodResolver<TValues extends FieldValues>(
  schema: ZodType<TValues>,
): Resolver<TValues> {
  return async (values) => {
    const result = schema.safeParse(values)

    if (result.success) {
      return { values: result.data, errors: {} }
    }

    const errors: Record<string, FieldError> = {}

    for (const issue of result.error.issues) {
      const [field] = issue.path

      if (typeof field !== 'string' || errors[field]) continue

      errors[field] = { type: issue.code, message: issue.message }
    }

    return { values: {}, errors: errors as FieldErrors<TValues> }
  }
}

