import { type FormEvent, useState } from 'react'

import type { BalanceSourceInput } from '../application/balance-sources-service'
import { parseAmountToCents } from '../domain/money'
import { AmountField, type AmountFeedback } from './AmountField'
import { useTransientWarning } from './useTransientWarning'

interface BalanceSourceFormProps {
  onSubmit: (input: BalanceSourceInput) => Promise<void>
}

const EMPTY_AMOUNT = '0,00'

export function BalanceSourceForm({ onSubmit }: BalanceSourceFormProps) {
  const [name, setName] = useState('')
  const [initialBalance, setInitialBalance] = useState(EMPTY_AMOUNT)
  const [minimumBalance, setMinimumBalance] = useState(EMPTY_AMOUNT)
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
      await onSubmit({
        name,
        initialBalance: initialCents,
        minimumBalance: minimumCents,
      })
      setName('')
      setInitialBalance(EMPTY_AMOUNT)
      setMinimumBalance(EMPTY_AMOUNT)
      setWarning(null)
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
    <section
      aria-labelledby="balance-source-form-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4">
        <h2
          id="balance-source-form-title"
          className="text-lg font-semibold text-slate-900"
        >
          Nova Fonte de Saldo
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Onde o dinheiro está. O Saldo Mínimo gera um alerta no Dashboard
          quando o saldo fica abaixo dele.
        </p>
      </div>

      <form className="grid gap-4 md:grid-cols-4" onSubmit={handleSubmit}>
        <div className="md:col-span-2">
          <label
            htmlFor="source-name"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Nome
          </label>
          <input
            id="source-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Banco, Carteira, Ticket"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
          />
        </div>

        <AmountField
          id="source-initial-balance"
          label="Saldo Inicial"
          value={initialBalance}
          onChange={setInitialBalance}
          onFeedback={handleAmountFeedback}
        />

        <AmountField
          id="source-minimum-balance"
          label="Saldo Mínimo"
          value={minimumBalance}
          onChange={setMinimumBalance}
          onFeedback={handleAmountFeedback}
        />

        {warning !== null && (
          <p
            role="status"
            className="md:col-span-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
          >
            {warning}
          </p>
        )}

        {error !== null && (
          <p
            role="alert"
            className="md:col-span-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </p>
        )}

        <div className="md:col-span-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Salvando…' : 'Adicionar Fonte'}
          </button>
        </div>
      </form>
    </section>
  )
}
