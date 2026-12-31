import { useState } from 'react'
import { formatCentsForInput, normalizeAmountInput } from '../domain/money'

const EMPTY_AMOUNT = formatCentsForInput(0)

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
  /**
   * When true, an empty/zero value renders as a native `R$ 0,00` placeholder
   * (dimmed, matching the text inputs' placeholders) instead of dark filled
   * text. Opted into by the Movimentação form's Valor field.
   */
  emptyAsPlaceholder?: boolean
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
  emptyAsPlaceholder = false,
}: AmountFieldProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [hasBeenFocused, setHasBeenFocused] = useState(false)

  const isEmpty = value === EMPTY_AMOUNT || value === ''
  // Opt-in native placeholder: an empty/zero value shows as a real, dimmed
  // placeholder (exactly like the Descrição/Valor text placeholders), not as
  // dark filled text. The parent still stores the normalized "R$ 0,00".
  const useNativePlaceholder = emptyAsPlaceholder && isEmpty
  // Default (fake) placeholder: dim the stored value while empty and unfocused.
  const showAsPlaceholder =
    !emptyAsPlaceholder &&
    value === EMPTY_AMOUNT &&
    !isFocused &&
    !hasBeenFocused
  const displayValue = useNativePlaceholder ? '' : value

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
                  ? "after:ml-0.5 after:text-rose-500 dark:after:text-[#FB7185] after:content-['*']"
                  : ''
              } ${invalid ? 'text-rose-600 dark:text-[#FB7185]' : 'text-slate-700 dark:text-[#E2E8F0]'}`
        }
      >
        {label}
      </label>
      <input
        id={id}
        value={displayValue}
        placeholder={useNativePlaceholder ? EMPTY_AMOUNT : ''}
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
        className={`w-full rounded-lg border dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30 placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] ${
          invalid
            ? 'border-rose-400 dark:border-[#FB7185]'
            : 'border-slate-300 dark:border-[#334155]'
        } ${showAsPlaceholder ? 'text-slate-400 dark:text-[#94A3B8]' : 'text-slate-900 dark:text-[#F8FAFC]'}`}
      />
    </div>
  )
}
