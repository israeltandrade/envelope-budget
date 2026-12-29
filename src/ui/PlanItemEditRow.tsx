import { type FormEvent, useState } from 'react'

import type { PlannedAmountInput } from '../application/plan-service'
import { formatCentsForInput, parseAmountToCents } from '../domain/money'
import type { PlannedItem } from '../domain/plan'
import { AmountField } from './AmountField'
import { useAmountFeedback } from './useAmountFeedback'

interface PlanItemEditRowProps {
  item: PlannedItem
  onSave: (input: PlannedAmountInput) => Promise<void>
  onCancel: () => void
}

export function PlanItemEditRow({
  item,
  onSave,
  onCancel,
}: PlanItemEditRowProps) {
  const [name, setName] = useState(item.name)
  const [plannedAmount, setPlannedAmount] = useState(
    formatCentsForInput(item.plannedAmount),
  )
  const { warning, error, handleAmountFeedback, setError, setWarning } =
    useAmountFeedback()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWarning(null)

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
      await onSave({ name, plannedAmount: plannedCents })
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
    <tr className="bg-amber-50/50 dark:bg-amber-400/10">
      <td colSpan={7} className="px-5 py-4">
        <form onSubmit={handleSubmit}>
          <div className="grid gap-3 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-5">
              <label
                htmlFor={`edit-plan-name-${item.id}`}
                className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
              >
                Nome
              </label>
              <input
                id={`edit-plan-name-${item.id}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                // biome-ignore lint/a11y/noAutofocus: focusing the name when the inline editor opens is deliberate UX
                autoFocus
                className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
              />
            </div>

            <AmountField
              id={`edit-plan-amount-${item.id}`}
              label="Valor Previsto"
              value={plannedAmount}
              onChange={setPlannedAmount}
              onFeedback={handleAmountFeedback}
              className="lg:col-span-3"
            />

            <div className="flex flex-wrap gap-2 lg:col-span-4 lg:justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Salvando…' : 'Salvar'}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg border border-slate-300 dark:border-[#334155] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                Cancelar
              </button>
            </div>
          </div>

          {warning !== null && (
            <p
              role="status"
              className="mt-3 rounded-lg bg-amber-100 dark:bg-amber-400/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
            >
              {warning}
            </p>
          )}

          {error !== null && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-3 py-2 text-sm text-rose-700 dark:text-[#FB7185]"
            >
              {error}
            </p>
          )}
        </form>
      </td>
    </tr>
  )
}
