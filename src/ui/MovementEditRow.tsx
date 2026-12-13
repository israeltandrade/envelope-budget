import { useState } from 'react'

import {
  draftAmountCents,
  transactionTypeToKind,
  validateMovementDraft,
  type MovementDraft,
} from '../application/movement-draft'
import type { MovementInput } from '../application/movements-service'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { AmountField, type AmountFeedback } from './AmountField'
import { errorMessage } from './errors'
import { useTransientWarning } from './useTransientWarning'

interface MovementEditRowProps {
  movement: FinancialTransaction
  sources: readonly BalanceSource[]
  envelopes: readonly ExpenseEnvelope[]
  categories: readonly IncomeCategory[]
  /** Number of table columns, so the editor spans the whole row. */
  columnCount: number
  onSave: (input: MovementInput) => Promise<void>
  onCancel: () => void
}

const REFERENCE_LABELS: Record<FinancialTransaction['type'], string> = {
  INCOME: 'Receita',
  EXPENSE: 'Envelope',
  TRANSFER: 'Fonte (destino)',
}

const REFERENCE_PLACEHOLDERS: Record<FinancialTransaction['type'], string> = {
  INCOME: 'Selecione a Receita',
  EXPENSE: 'Selecione o Envelope',
  TRANSFER: 'Selecione a Fonte de destino',
}

export function buildMovementInput(
  type: FinancialTransaction['type'],
  amount: number,
  date: string,
  description: string,
  sourceId: string,
  referenceId: string,
): MovementInput {
  const base = { amount, date, description, sourceId }
  if (type === 'INCOME') {
    return { ...base, incomeCategoryId: referenceId }
  }
  if (type === 'EXPENSE') {
    return { ...base, envelopeId: referenceId }
  }
  return { ...base, destinationSourceId: referenceId }
}

/**
 * Inline editor shared by the Extrato and the "Movimentações recentes"
 * list. The type can change; the reference is cleared when it does, so an
 * Envelope never rides along into an Entrada (or vice versa).
 */
export function MovementEditRow({
  movement,
  sources,
  envelopes,
  categories,
  columnCount,
  onSave,
  onCancel,
}: MovementEditRowProps) {
  const [type, setType] = useState<FinancialTransaction['type']>(movement.type)
  const [amount, setAmount] = useState(formatBRL(movement.amount))
  const [date, setDate] = useState(movement.date)
  const [description, setDescription] = useState(movement.description)
  const [referenceId, setReferenceId] = useState(
    movement.incomeCategoryId ??
      movement.envelopeId ??
      movement.destinationSourceId ??
      '',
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

  function handleTypeChange(next: FinancialTransaction['type']) {
    setType(next)
    // The old reference belongs to another type; start from the placeholder.
    setReferenceId('')
    setError(null)
  }

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault()

    // The inline editor edits a Rascunho de Movimentação like the intake
    // form: same invariants, same messages, one interface. The source is
    // fixed to the recorded movement; the reference rides the right slot.
    const draft: MovementDraft = {
      kind: transactionTypeToKind(type),
      amount,
      date,
      description,
      sourceId: movement.sourceId,
      envelopeId: type === 'EXPENSE' ? referenceId : '',
      incomeCategoryId: type === 'INCOME' ? referenceId : '',
      destinationSourceId: type === 'TRANSFER' ? referenceId : '',
    }
    const [firstFailure] = validateMovementDraft(draft)
    if (firstFailure !== undefined) {
      setError(firstFailure.message)
      return
    }

    const cents = draftAmountCents(draft)
    if (cents === null || cents <= 0) {
      return
    }
    setIsSubmitting(true)
    setError(null)

    try {
      await onSave(
        buildMovementInput(
          type,
          cents,
          date,
          description,
          movement.sourceId,
          referenceId,
        ),
      )
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const referenceOptions =
    type === 'EXPENSE'
      ? envelopes.map((envelope) => ({
          value: envelope.id,
          label: envelope.name,
        }))
      : type === 'INCOME'
        ? categories.map((category) => ({
            value: category.id,
            label: category.name,
          }))
        : sources
            .filter((source) => source.id !== movement.sourceId)
            .map((source) => ({ value: source.id, label: source.name }))

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200'

  return (
    <tr className="bg-amber-50/50">
      <td colSpan={columnCount} className="px-5 py-4">
        <form onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div>
              <label
                htmlFor={`movement-type-${movement.id}`}
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Tipo
              </label>
              <select
                id={`movement-type-${movement.id}`}
                value={type}
                onChange={(event) =>
                  handleTypeChange(
                    event.target.value as FinancialTransaction['type'],
                  )
                }
                className={inputClass}
              >
                <option value="INCOME">Entrada</option>
                <option value="EXPENSE">Saída</option>
                <option value="TRANSFER">Transferência</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`movement-date-${movement.id}`}
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Data
              </label>
              <input
                id={`movement-date-${movement.id}`}
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor={`movement-description-${movement.id}`}
                className="mb-1 block text-sm font-medium text-slate-700 after:ml-1 after:font-normal after:text-slate-400 after:content-['(opcional)']"
              >
                Descrição
              </label>
              <input
                id={`movement-description-${movement.id}`}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Ex.: compras da semana"
                className={inputClass}
              />
            </div>

            <AmountField
              id={`movement-amount-${movement.id}`}
              label="Valor"
              value={amount}
              onChange={setAmount}
              onFeedback={handleAmountFeedback}
            />

            <div>
              <label
                htmlFor={`movement-reference-${movement.id}`}
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                {REFERENCE_LABELS[type]}
              </label>
              <select
                id={`movement-reference-${movement.id}`}
                value={referenceId}
                onChange={(event) => setReferenceId(event.target.value)}
                className={inputClass}
              >
                <option value="" disabled hidden>
                  {REFERENCE_PLACEHOLDERS[type]}
                </option>
                {referenceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap justify-end gap-2 sm:col-span-2 lg:col-span-5">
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
