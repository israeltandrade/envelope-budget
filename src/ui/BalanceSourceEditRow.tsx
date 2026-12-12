import { type FormEvent, useState } from 'react'

import type { BalanceSourceInput } from '../application/balance-sources-service'
import type { BalanceSource } from '../domain/balance-source'
import { formatCentsForInput, parseAmountToCents } from '../domain/money'
import { AmountField, type AmountFeedback } from './AmountField'
import { useTransientWarning } from './useTransientWarning'

interface BalanceSourceEditRowProps {
  source: BalanceSource
  onSave: (input: BalanceSourceInput) => Promise<void>
  onCancel: () => void
}

export function BalanceSourceEditRow({
  source,
  onSave,
  onCancel,
}: BalanceSourceEditRowProps) {
  const [name, setName] = useState(source.name)
  const [initialBalance, setInitialBalance] = useState(
    formatCentsForInput(source.initialBalance),
  )
  const [minimumBalance, setMinimumBalance] = useState(
    formatCentsForInput(source.minimumBalance),
  )
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useTransientWarning()
  const [isSubmitting, setIsSubmitting] = useState(false)

  function handleAmountFeedback(feedback: AmountFeedback | null) {
    if (feedback?.kind === 'warning') {
      setWarning(feedback.message)
      setError(null)
    } else if (feedback?.kind === 'error') {
      setWarning(null)
      setError(feedback.message)
    } else {
      setWarning(null)
      setError(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWarning(null)

    if (name.trim() === '') {
      setError('Nome é obrigatório.')
      return
    }

    const initialCents = parseAmountToCents(initialBalance)
    const minimumCents = parseAmountToCents(minimumBalance)

    if (initialCents === null || minimumCents === null) {
      setError(
        'Informe valores válidos, maiores ou iguais a zero (ex.: 1.234,56).',
      )
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      await onSave({
        name,
        initialBalance: initialCents,
        minimumBalance: minimumCents,
      })
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível salvar a Fonte de Saldo.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <tr className="bg-amber-50/50">
      <td colSpan={6} className="px-5 py-4">
        <form onSubmit={handleSubmit}>
          <div className="grid gap-3 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-4">
              <label
                htmlFor={`edit-source-name-${source.id}`}
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Nome
              </label>
              <input
                id={`edit-source-name-${source.id}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                // biome-ignore lint/a11y/noAutofocus: focusing the name when the inline editor opens is deliberate UX
                autoFocus
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <AmountField
              id={`edit-source-initial-${source.id}`}
              label="Saldo Inicial"
              value={initialBalance}
              onChange={setInitialBalance}
              onFeedback={handleAmountFeedback}
              className="lg:col-span-2"
            />

            <AmountField
              id={`edit-source-minimum-${source.id}`}
              label="Saldo Mínimo"
              value={minimumBalance}
              onChange={setMinimumBalance}
              onFeedback={handleAmountFeedback}
              className="lg:col-span-2"
            />

            <div className="flex flex-wrap gap-2 lg:col-span-4 lg:justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Salvando…' : 'Salvar'}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Cancelar
              </button>
            </div>
          </div>

          {warning !== null && (
            <p
              role="status"
              className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-800"
            >
              {warning}
            </p>
          )}

          {error !== null && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
            >
              {error}
            </p>
          )}
        </form>
      </td>
    </tr>
  )
}
