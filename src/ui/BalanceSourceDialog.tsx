import { type FormEvent, useEffect, useRef, useState } from 'react'

import type { BalanceSourceInput } from '../application/balance-sources-service'
import type { BalanceSource } from '../domain/balance-source'
import { formatCentsForInput, parseAmountToCents } from '../domain/money'
import { AmountField } from './AmountField'
import { useAmountFeedback } from './useAmountFeedback'
import { Dialog } from './Dialog'

const EMPTY_AMOUNT = '0,00'

interface BalanceSourceDialogProps {
  /** Existing source for edit mode; undefined for create mode */
  source?: BalanceSource
  onCancel: () => void
  onSubmit: (input: BalanceSourceInput) => Promise<void>
}

export function BalanceSourceDialog({
  source,
  onCancel,
  onSubmit,
}: BalanceSourceDialogProps) {
  const isEditing = source !== undefined
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(source?.name ?? '')
  const [initialBalance, setInitialBalance] = useState(
    source !== undefined
      ? formatCentsForInput(source.initialBalance)
      : EMPTY_AMOUNT,
  )
  const [minimumBalance, setMinimumBalance] = useState(
    source !== undefined
      ? formatCentsForInput(source.minimumBalance)
      : EMPTY_AMOUNT,
  )
  const { warning, error, handleAmountFeedback, setError } = useAmountFeedback()
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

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
    try {
      await onSubmit({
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
    <Dialog
      id={`balance-source-${isEditing ? 'edit' : 'create'}`}
      title={isEditing ? 'Editar fonte de saldo' : 'Nova fonte'}
      description={
        isEditing
          ? 'Altere o nome, saldo inicial e saldo mínimo da fonte.'
          : 'Onde o dinheiro está; o Saldo Mínimo alerta no Dashboard.'
      }
      onClose={onCancel}
      isSubmitting={isSubmitting}
    >
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="balance-source-name"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0] text-left"
          >
            Nome
          </label>
          <input
            ref={nameRef}
            id="balance-source-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Banco, Carteira, Ticket"
            className="w-full rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
          />
        </div>

        <AmountField
          id="balance-source-initial-balance"
          label="Saldo Inicial"
          value={initialBalance}
          onChange={setInitialBalance}
          onFeedback={handleAmountFeedback}
        />

        <AmountField
          id="balance-source-minimum-balance"
          label="Saldo Mínimo"
          value={minimumBalance}
          onChange={setMinimumBalance}
          onFeedback={handleAmountFeedback}
        />

        {warning !== null && (
          <p
            role="status"
            className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
          >
            {warning}
          </p>
        )}

        {error !== null && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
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
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? 'Salvando…'
              : isEditing
                ? 'Salvar alterações'
                : 'Adicionar fonte'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
