import { type FormEvent, useState } from 'react'

import type { PlannedAmountInput } from '../application/plan-service'
import { formatCentsForInput, parseAmountToCents } from '../domain/money'
import { AmountField } from './AmountField'
import { useAmountFeedback } from './useAmountFeedback'

const EMPTY_AMOUNT = formatCentsForInput(0)

interface PlanItemFormProps {
  idPrefix: string
  title: string
  description: string
  submitLabel: string
  onSubmit: (input: PlannedAmountInput) => Promise<void>
}

export function PlanItemForm({
  idPrefix,
  title,
  description,
  submitLabel,
  onSubmit,
}: PlanItemFormProps) {
  const [name, setName] = useState('')
  const [plannedAmount, setPlannedAmount] = useState(EMPTY_AMOUNT)
  const { warning, error, handleAmountFeedback, setError, setWarning } =
    useAmountFeedback()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(_event: FormEvent<HTMLFormElement>) {
    if (name.trim() === '') {
      setError('Nome é obrigatório.')
      return
    }

    const plannedCents = parseAmountToCents(plannedAmount)
    if (plannedCents === null) {
      setError(
        'Informe um Valor Previsto válido, maior ou igual a zero (ex.: 1.234,56).',
      )
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      await onSubmit({ name, plannedAmount: plannedCents })
      setName('')
      setPlannedAmount(EMPTY_AMOUNT)
      setWarning(null)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível salvar o item do plano.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section
      aria-labelledby={`${idPrefix}-form-title`}
      className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-5 shadow-sm"
    >
      <div className="mb-4">
        <h3
          id={`${idPrefix}-form-title`}
          className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]"
        >
          {title}
        </h3>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A3B8]">
          {description}
        </p>
      </div>

      <form className="grid gap-4 sm:grid-cols-3" onSubmit={handleSubmit}>
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-name`}
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
          >
            Nome
          </label>
          <input
            id={`${idPrefix}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nome único"
            className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
          />
        </div>

        <AmountField
          id={`${idPrefix}-planned-amount`}
          label="Valor Previsto"
          value={plannedAmount}
          onChange={setPlannedAmount}
          onFeedback={handleAmountFeedback}
        />

        {warning !== null && (
          <p
            role="status"
            className="sm:col-span-3 rounded-lg bg-amber-50 dark:bg-amber-400/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
          >
            {warning}
          </p>
        )}

        {error !== null && (
          <p
            role="alert"
            className="sm:col-span-3 rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-3 py-2 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {error}
          </p>
        )}

        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Salvando…' : submitLabel}
          </button>
        </div>
      </form>
    </section>
  )
}
