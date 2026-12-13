import { useState } from 'react'
import { formatCentsForInput, normalizeAmountInput } from '../domain/money'

const EMPTY_AMOUNT = '0,00'

export interface AmountFeedback {
  kind: 'error' | 'warning'
  message: string
}

interface AmountFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onFeedback: (feedback: AmountFeedback | null) => void
  hideLabel?: boolean
  autoFocus?: boolean
  invalid?: boolean
  showRequired?: boolean
  className?: string
}

export function AmountField({
  id,
  label,
  value,
  onChange,
  onFeedback,
  hideLabel = false,
  autoFocus = false,
  invalid = false,
  showRequired = false,
  className,
}: AmountFieldProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [hasBeenFocused, setHasBeenFocused] = useState(false)

  const isEmpty = value === EMPTY_AMOUNT
  const showAsPlaceholder = isEmpty && !isFocused && !hasBeenFocused

  function handleBlur(raw: string) {
    setIsFocused(false)
    if (raw.trim() === '') {
      onChange(EMPTY_AMOUNT)
      onFeedback(null)
      return
    }

    const normalized = normalizeAmountInput(raw)
    if (normalized.cents === null) {
      onFeedback({
        kind: 'error',
        message:
          'Valor inválido. Use apenas números, com no máximo 2 casas decimais (ex.: 1.234,56).',
      })
      return
    }

    onChange(formatCentsForInput(normalized.cents))
    onFeedback(
      normalized.truncated
        ? {
            kind: 'warning',
            message: 'Valor ajustado para no máximo 2 casas decimais.',
          }
        : null,
    )
  }

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className={
          hideLabel
            ? 'sr-only'
            : `mb-1 block text-left text-sm font-medium ${
                showRequired
                  ? "after:ml-0.5 after:text-rose-500 after:content-['*']"
                  : ''
              } ${invalid ? 'text-rose-600' : 'text-slate-700'}`
        }
      >
        {label}
      </label>
      <input
        id={id}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => {
          setIsFocused(true)
          setHasBeenFocused(true)
          event.currentTarget.select()
        }}
        onBlur={(event) => handleBlur(event.target.value)}
        inputMode="decimal"
        // biome-ignore lint/a11y/noAutofocus: focusing the amount when the inline editor opens is deliberate UX
        autoFocus={autoFocus}
        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 ${
          invalid ? 'border-rose-400' : 'border-slate-300'
        } ${showAsPlaceholder ? 'text-slate-400' : 'text-slate-900'}`}
      />
    </div>
  )
}
