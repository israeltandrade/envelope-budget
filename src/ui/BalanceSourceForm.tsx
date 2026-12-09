import { type FormEvent, useEffect, useState } from 'react'

import type { BalanceSourceInput } from '../application/balance-sources-service'
import type { BalanceSource } from '../domain/balance-source'
import {
  formatCentsForInput,
  parseAmountToCents,
  truncateExtraAmountDecimals,
} from '../domain/money'

interface BalanceSourceFormProps {
  editing: BalanceSource | null
  onSubmit: (input: BalanceSourceInput) => Promise<void>
  onCancel: () => void
}

const EMPTY_AMOUNT = '0,00'

export function BalanceSourceForm({
  editing,
  onSubmit,
  onCancel,
}: BalanceSourceFormProps) {
  const [name, setName] = useState('')
  const [initialBalance, setInitialBalance] = useState(EMPTY_AMOUNT)
  const [minimumBalance, setMinimumBalance] = useState(EMPTY_AMOUNT)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (editing === null) {
      setName('')
      setInitialBalance(EMPTY_AMOUNT)
      setMinimumBalance(EMPTY_AMOUNT)
    } else {
      setName(editing.name)
      setInitialBalance(formatCentsForInput(editing.initialBalance))
      setMinimumBalance(formatCentsForInput(editing.minimumBalance))
    }
    setError(null)
    setWarning(null)
  }, [editing])

  useEffect(() => {
    if (warning === null) {
      return
    }

    const timeout = window.setTimeout(() => setWarning(null), 4000)
    return () => window.clearTimeout(timeout)
  }, [warning])

  function handleAmountBlur(
    raw: string,
    setValue: (value: string) => void,
  ) {
    if (raw.trim() === '') {
      setValue(EMPTY_AMOUNT)
      setError(null)
      setWarning(null)
      return
    }

    const normalized = truncateExtraAmountDecimals(raw)
    const cents = parseAmountToCents(normalized.text)

    if (cents === null) {
      setWarning(null)
      setError(
        'Valor inválido. Use apenas números, com no máximo 2 casas decimais (ex.: 1.234,56).',
      )
      return
    }

    setValue(formatCentsForInput(cents))
    setError(null)
    setWarning(
      normalized.truncated
        ? 'Valor ajustado para no máximo 2 casas decimais.'
        : null,
    )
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
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2
            id="balance-source-form-title"
            className="text-lg font-semibold text-slate-900"
          >
            {editing === null ? 'Nova Fonte de Saldo' : 'Editar Fonte de Saldo'}
          </h2>
          <p className="text-sm text-slate-500">
            Nome único, valores em reais. O saldo atual é sempre calculado.
          </p>
        </div>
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

        <div>
          <label
            htmlFor="source-initial-balance"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Saldo Inicial
          </label>
          <input
            id="source-initial-balance"
            value={initialBalance}
            onChange={(event) => setInitialBalance(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={(event) =>
              handleAmountBlur(event.target.value, setInitialBalance)
            }
            inputMode="decimal"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
          />
        </div>

        <div>
          <label
            htmlFor="source-minimum-balance"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Saldo Mínimo
          </label>
          <input
            id="source-minimum-balance"
            value={minimumBalance}
            onChange={(event) => setMinimumBalance(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={(event) =>
              handleAmountBlur(event.target.value, setMinimumBalance)
            }
            inputMode="decimal"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
          />
        </div>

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

        <div className="flex flex-wrap gap-2 md:col-span-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? 'Salvando…'
              : editing === null
                ? 'Adicionar Fonte'
                : 'Salvar alterações'}
          </button>
          {editing !== null && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
