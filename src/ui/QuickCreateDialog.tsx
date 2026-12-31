import { type FormEvent, useEffect, useRef, useState } from 'react'

import type { BalanceSourceInput } from '../application/balance-sources-service'
import type { PlannedAmountInput } from '../application/plan-service'
import {
  formatCentsForInput,
  parseAmountToCents,
  type Cents,
} from '../domain/money'
import { AmountField, type AmountFeedback } from './AmountField'
import { errorMessage } from './errors'

export type QuickCreateKind = 'source' | 'income' | 'envelope'

const EMPTY_AMOUNT = formatCentsForInput(0)

export type QuickCreatePayload =
  | ({ kind: 'source' } & BalanceSourceInput)
  | ({ kind: 'income' | 'envelope' } & PlannedAmountInput)

const TITLES: Record<QuickCreateKind, string> = {
  source: 'Nova fonte de saldo',
  income: 'Nova receita',
  envelope: 'Novo envelope',
}

const NOUNS: Record<QuickCreateKind, string> = {
  source: 'fonte',
  income: 'receita',
  envelope: 'envelope',
}

const DESCRIPTIONS: Record<QuickCreateKind, string> = {
  source:
    'Cadastre onde o dinheiro está. A nova Fonte já será selecionada no registro.',
  income:
    'Receita prevista para o período. A nova Receita já será selecionada no registro.',
  envelope:
    'Teto de gasto para o período. O novo Envelope já será selecionado no registro.',
}

interface QuickCreateDialogProps {
  kind: QuickCreateKind
  /** Valor já digitado no registro, usado para sugerir o Valor Previsto. */
  suggestedPlannedAmount?: Cents
  onCancel: () => void
  onCreate: (payload: QuickCreatePayload) => Promise<void>
}

/**
 * Small in-context creation dialog used by the Movimentações form. Creating
 * a missing Fonte, Receita or Envelope here keeps everything already typed
 * in the form, so the user does not have to leave the screen and start over.
 */
export function QuickCreateDialog({
  kind,
  suggestedPlannedAmount,
  onCancel,
  onCreate,
}: QuickCreateDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [initialBalance, setInitialBalance] = useState(EMPTY_AMOUNT)
  const [minimumBalance, setMinimumBalance] = useState(EMPTY_AMOUNT)
  const [plannedAmount, setPlannedAmount] = useState(
    suggestedPlannedAmount !== undefined && suggestedPlannedAmount > 0
      ? formatCentsForInput(suggestedPlannedAmount)
      : EMPTY_AMOUNT,
  )
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onCancel])

  function handleAmountFeedback(feedback: AmountFeedback | null) {
    setError(feedback?.kind === 'error' ? feedback.message : null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (name.trim() === '') {
      setError('Nome é obrigatório.')
      return
    }

    const payload: QuickCreatePayload =
      kind === 'source'
        ? {
            kind: 'source',
            name,
            initialBalance: parseAmountToCents(initialBalance) ?? -1,
            minimumBalance: parseAmountToCents(minimumBalance) ?? -1,
          }
        : {
            kind,
            name,
            plannedAmount: parseAmountToCents(plannedAmount) ?? -1,
          }

    if (
      (payload.kind === 'source' &&
        (payload.initialBalance < 0 || payload.minimumBalance < 0)) ||
      (payload.kind !== 'source' && payload.plannedAmount < 0)
    ) {
      setError(
        'Informe valores válidos, maiores ou iguais a zero (ex.: 1.234,56).',
      )
      return
    }

    setIsSubmitting(true)
    try {
      await onCreate(payload)
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-create-title"
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <h2
          id="quick-create-title"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
        >
          {TITLES[kind]}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-[#94A3B8]">
          {DESCRIPTIONS[kind]}
        </p>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="quick-create-name"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Nome
            </label>
            <input
              ref={nameRef}
              id="quick-create-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={
                kind === 'source'
                  ? 'Ex.: Banco, Carteira, Ticket'
                  : kind === 'income'
                    ? 'Ex.: Salário, Freelance'
                    : 'Ex.: Mercado, Transporte'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
            />
          </div>

          {kind === 'source' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField
                id="quick-create-initial-balance"
                label="Saldo Inicial"
                value={initialBalance}
                onChange={setInitialBalance}
                onFeedback={handleAmountFeedback}
              />
              <AmountField
                id="quick-create-minimum-balance"
                label="Saldo Mínimo"
                value={minimumBalance}
                onChange={setMinimumBalance}
                onFeedback={handleAmountFeedback}
              />
            </div>
          ) : (
            <AmountField
              id="quick-create-planned-amount"
              label="Valor previsto"
              value={plannedAmount}
              onChange={setPlannedAmount}
              onFeedback={handleAmountFeedback}
            />
          )}

          {error !== null && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-3 py-2 text-sm text-rose-700 dark:text-[#FB7185]"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 dark:border-[#334155] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Criando…' : `Criar ${NOUNS[kind]}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
