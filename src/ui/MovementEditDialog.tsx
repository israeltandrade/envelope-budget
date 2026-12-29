import { useState } from 'react'

import {
  draftAmountCents,
  validateMovementDraft,
  type MovementDraft,
  type MovementKindSelection,
} from '../application/movement-draft'
import type { MovementInput } from '../application/movements-service'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { formatBRL } from '../domain/money'
import { AmountField } from './AmountField'
import { Dialog } from './Dialog'
import {
  REFERENCE_FIELD_LABELS,
  REFERENCE_FIELD_PLACEHOLDERS,
} from './movementLabel'
import { useAmountFeedback } from './useAmountFeedback'

interface MovementEditDialogProps {
  id: string
  movement: FinancialTransaction
  sources: readonly BalanceSource[]
  envelopes: readonly ExpenseEnvelope[]
  categories: readonly IncomeCategory[]
  onSubmit: (input: MovementInput) => Promise<void>
  onCancel: () => void
}

/** Converts FinancialTransaction['type'] to MovementKindSelection */
function typeToKind(type: FinancialTransaction['type']): MovementKindSelection {
  if (type === 'INCOME') return 'income'
  if (type === 'EXPENSE') return 'expense'
  return 'transfer'
}

/** Converts MovementKindSelection to FinancialTransaction['type'] */
function kindToType(kind: MovementKindSelection): FinancialTransaction['type'] {
  if (kind === 'income') return 'INCOME'
  if (kind === 'expense') return 'EXPENSE'
  return 'TRANSFER'
}

interface SelectOption {
  value: string
  label: string
  disabled: boolean
  /** True for guidance shown when there are no active items to offer. */
  isGuidance?: boolean
}

/** Guidance shown when a reference selector has no active items to offer. */
const NO_ACTIVE_REFERENCE_MESSAGES: Record<
  'expense' | 'income' | 'transfer',
  string
> = {
  expense: 'Nenhum envelope ativo — cadastre em Fontes e planejamento.',
  income: 'Nenhuma receita ativa — cadastre em Fontes e planejamento.',
  transfer:
    'Nenhuma fonte de destino ativa — cadastre em Fontes e planejamento.',
}

/** Guidance shown when a Fonte selector has no active items to offer. */
const NO_ACTIVE_SOURCES_MESSAGE =
  'Nenhuma fonte ativa — cadastre em Fontes e planejamento.'

export function MovementEditDialog({
  id,
  movement,
  sources,
  envelopes,
  categories,
  onSubmit,
  onCancel,
}: MovementEditDialogProps) {
  const [kind, setKind] = useState<MovementKindSelection>(
    typeToKind(movement.type),
  )
  const [amount, setAmount] = useState(formatBRL(movement.amount))
  const [date, setDate] = useState(movement.date)
  const [description, setDescription] = useState(movement.description)
  const [sourceId, setSourceId] = useState(movement.sourceId)
  const [referenceId, setReferenceId] = useState(
    movement.incomeCategoryId ??
      movement.envelopeId ??
      movement.destinationSourceId ??
      '',
  )
  const { warning, error, handleAmountFeedback, setError } = useAmountFeedback()
  const [isSubmitting, setIsSubmitting] = useState(false)

  // When the type changes, clear the reference
  function handleKindChange(next: MovementKindSelection) {
    setKind(next)
    setReferenceId('')
    setError(null)
  }

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault()

    const draft: MovementDraft = {
      kind,
      amount,
      date,
      description,
      sourceId,
      envelopeId: kind === 'expense' ? referenceId : '',
      incomeCategoryId: kind === 'income' ? referenceId : '',
      destinationSourceId: kind === 'transfer' ? referenceId : '',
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
      await onSubmit(
        buildMovementInput(
          kind,
          cents,
          date,
          description,
          sourceId,
          referenceId,
        ),
      )
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Build reference options: active items + the currently linked item even if
  // it was archived (ADR-0009), each marked as archived; when nothing is left
  // to offer, a single disabled option guides registration.
  const getReferenceOptions = (): SelectOption[] => {
    const kindKey =
      kindToType(kind) === 'EXPENSE'
        ? 'expense'
        : kindToType(kind) === 'INCOME'
          ? 'income'
          : 'transfer'

    let options: SelectOption[]
    if (kindKey === 'expense') {
      options = envelopes
        .filter((e) => !e.isArchived)
        .map((e) => ({ value: e.id, label: e.name, disabled: false }))
      const current = envelopes.find((e) => e.id === movement.envelopeId)
      if (current?.isArchived) {
        options.unshift({
          value: current.id,
          label: `${current.name} (arquivado)`,
          disabled: true,
        })
      }
    } else if (kindKey === 'income') {
      options = categories
        .filter((c) => !c.isArchived)
        .map((c) => ({ value: c.id, label: c.name, disabled: false }))
      const current = categories.find((c) => c.id === movement.incomeCategoryId)
      if (current?.isArchived) {
        options.unshift({
          value: current.id,
          label: `${current.name} (arquivada)`,
          disabled: true,
        })
      }
    } else {
      options = sources
        .filter((s) => s.id !== sourceId && !s.isArchived)
        .map((s) => ({ value: s.id, label: s.name, disabled: false }))
      const currentDest = movement.destinationSourceId
      const archivedDest = currentDest
        ? sources.find((s) => s.id === currentDest && s.isArchived)
        : null
      if (archivedDest) {
        options.unshift({
          value: archivedDest.id,
          label: `${archivedDest.name} (arquivada)`,
          disabled: true,
        })
      }
    }

    if (options.length === 0) {
      return [
        {
          value: 'none',
          label: NO_ACTIVE_REFERENCE_MESSAGES[kindKey],
          disabled: true,
          isGuidance: true,
        },
      ]
    }
    return options
  }

  const referenceOptions = getReferenceOptions()

  // Source (origin) options: active sources; for a Transferência the recorded
  // origin is locked (shown separately in the select). The current source is
  // preserved when it was archived, and empty state guides registration.
  const getSourceOptions = (): SelectOption[] => {
    let options: SelectOption[]
    if (kind === 'transfer') {
      // The current origin is the locked option; list the other active ones.
      options = sources
        .filter((s) => s.id !== movement.sourceId && !s.isArchived)
        .map((s) => ({ value: s.id, label: s.name, disabled: false }))
    } else {
      options = sources
        .filter((s) => !s.isArchived)
        .map((s) => ({ value: s.id, label: s.name, disabled: false }))
      const current = sources.find((s) => s.id === sourceId)
      if (current?.isArchived) {
        options.unshift({
          value: current.id,
          label: `${current.name} (arquivada)`,
          disabled: true,
        })
      }
    }

    if (options.length === 0) {
      return [
        {
          value: 'none',
          label: NO_ACTIVE_SOURCES_MESSAGE,
          disabled: true,
          isGuidance: true,
        },
      ]
    }
    return options
  }

  const sourceOptions = getSourceOptions()
  const isShowingGuidance = (options: SelectOption[]): boolean =>
    options.length === 1 && options[0]?.isGuidance === true

  // The locked origin option of a Transferência, with an archived marker.
  const fixedOrigin = sources.find((s) => s.id === movement.sourceId)
  const fixedOriginLabel = fixedOrigin?.isArchived
    ? `${fixedOrigin.name} (arquivada)`
    : (fixedOrigin?.name ?? movement.sourceId)

  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30'

  // A select shows its "Selecione..." placeholder dimmed until a real option
  // is chosen, then reads as active dark text — the same tone as the
  // Valor/Descrição placeholders. Placeholder/guidance text gets extra right
  // padding so it does not touch the selector edge.
  const selectValueClass = (hasSelection: boolean): string =>
    `w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] py-2 pl-3 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30 ${
      hasSelection
        ? 'pr-3 text-slate-900 dark:text-[#F8FAFC]'
        : 'pr-10 text-slate-400 dark:text-[#94A3B8]'
    }`

  return (
    <Dialog
      id={id}
      title="Editar movimentação"
      onClose={onCancel}
      isSubmitting={isSubmitting}
      skipAutoFocus={true}
    >
      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${id}-date`}
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Data
            </label>
            <input
              id={`${id}-date`}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={`${inputClass} ${
                date === ''
                  ? 'text-slate-400 dark:text-[#94A3B8]'
                  : 'text-slate-900 dark:text-[#F8FAFC]'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor={`${id}-description`}
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0] after:ml-1 after:font-normal after:text-slate-400 after:content-['(opcional)']"
            >
              Descrição
            </label>
            <input
              id={`${id}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ex.: compras da semana"
              className={`${inputClass} placeholder:text-slate-400 dark:placeholder:text-[#94A3B8]`}
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${id}-type`}
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Tipo
            </label>
            <select
              id={`${id}-type`}
              value={kind}
              onChange={(event) =>
                handleKindChange(event.target.value as MovementKindSelection)
              }
              className={selectValueClass(kind !== '')}
            >
              <option value="income">Entrada</option>
              <option value="expense">Saída</option>
              <option value="transfer">Transferência</option>
            </select>
          </div>

          <AmountField
            id={`${id}-amount`}
            label="Valor"
            value={amount}
            onChange={setAmount}
            onFeedback={handleAmountFeedback}
            emptyAsPlaceholder
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${id}-source`}
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              {kind === 'transfer'
                ? 'Fonte de saldo (origem)'
                : 'Fonte de saldo'}
            </label>
            <select
              id={`${id}-source`}
              value={sourceId}
              onChange={(event) => setSourceId(event.target.value)}
              className={selectValueClass(
                sourceId !== '' && !isShowingGuidance(sourceOptions),
              )}
            >
              {kind === 'transfer' && movement.sourceId ? (
                <option value={movement.sourceId} disabled>
                  {fixedOriginLabel}
                </option>
              ) : null}
              <option value="" disabled hidden data-placeholder="true">
                {kind === 'transfer'
                  ? 'Selecione a fonte de saldo (origem)'
                  : 'Selecione a fonte de saldo'}
              </option>
              {sourceOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  data-placeholder={option.isGuidance ? 'true' : undefined}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${id}-reference`}
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              {REFERENCE_FIELD_LABELS[kindToType(kind)]}
            </label>
            <select
              id={`${id}-reference`}
              value={referenceId}
              onChange={(event) => setReferenceId(event.target.value)}
              className={selectValueClass(
                referenceId !== '' && !isShowingGuidance(referenceOptions),
              )}
            >
              <option value="" disabled hidden data-placeholder="true">
                {REFERENCE_FIELD_PLACEHOLDERS[kindToType(kind)]}
              </option>
              {referenceOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  data-placeholder={option.isGuidance ? 'true' : undefined}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {warning !== null && (
          <p
            role="status"
            className="rounded-lg bg-amber-100 dark:bg-amber-400/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
          >
            {warning}
          </p>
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
            {isSubmitting ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function buildMovementInput(
  type: MovementKindSelection,
  amount: number,
  date: string,
  description: string,
  sourceId: string,
  referenceId: string,
): MovementInput {
  const base = { amount, date, description, sourceId }
  if (type === 'income') {
    return { ...base, incomeCategoryId: referenceId }
  }
  if (type === 'expense') {
    return { ...base, envelopeId: referenceId }
  }
  return { ...base, destinationSourceId: referenceId }
}
