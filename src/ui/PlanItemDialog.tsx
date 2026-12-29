import { type FormEvent, useEffect, useRef, useState } from 'react'

import type { PlannedAmountInput } from '../application/plan-service'
import type { PlannedItem } from '../domain/plan'
import { parseAmountToCents } from '../domain/money'
import { AmountField } from './AmountField'
import { useAmountFeedback } from './useAmountFeedback'
import { Dialog } from './Dialog'

export type PlanItemKind = 'income' | 'envelope'

interface PlanItemDialogProps {
  kind: PlanItemKind
  /** Existing item for edit mode; undefined for create mode */
  item?: PlannedItem
  onCancel: () => void
  onSubmit: (input: PlannedAmountInput) => Promise<void>
}

const DIAG_CONFIG: Record<
  PlanItemKind,
  {
    title: { create: string; edit: string }
    description: { create: string; edit: string }
    submitLabel: { create: string; edit: string }
  }
> = {
  income: {
    title: { create: 'Nova receita', edit: 'Editar receita' },
    description: {
      create: 'Origem prevista de recursos do período.',
      edit: 'Altere o nome e o valor previsto da receita.',
    },
    submitLabel: { create: 'Adicionar receita', edit: 'Salvar alterações' },
  },
  envelope: {
    title: { create: 'Novo envelope', edit: 'Editar envelope' },
    description: {
      create: 'Teto de gasto planejado para o período.',
      edit: 'Altere o nome e o valor previsto do envelope.',
    },
    submitLabel: { create: 'Adicionar envelope', edit: 'Salvar alterações' },
  },
}

const EMPTY_AMOUNT = '0,00'

/**
 * Modal dialog for creating or editing a Plan Item (Income or Envelope).
 */
export function PlanItemDialog({
  kind,
  item,
  onCancel,
  onSubmit,
}: PlanItemDialogProps) {
  const isEditing = item !== undefined
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(item?.name ?? '')
  const [plannedAmount, setPlannedAmount] = useState(
    item !== undefined
      ? String(item.plannedAmount / 100)
          .replace('.', ',')
          .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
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

    const plannedCents = parseAmountToCents(plannedAmount)
    if (plannedCents === null) {
      setError(
        'Informe um Valor Previsto válido, maior ou igual a zero (ex.: 1.234,56).',
      )
      return
    }

    setIsSubmitting(true)
    try {
      await onSubmit({ name, plannedAmount: plannedCents })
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

  const cfg = DIAG_CONFIG[kind]

  return (
    <Dialog
      id={`plan-item-${kind}-${isEditing ? 'edit' : 'create'}`}
      title={isEditing ? cfg.title.edit : cfg.title.create}
      description={isEditing ? cfg.description.edit : cfg.description.create}
      onClose={onCancel}
      isSubmitting={isSubmitting}
    >
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor={`plan-item-${kind}-name`}
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0] text-left"
          >
            Nome
          </label>
          <input
            ref={nameRef}
            id={`plan-item-${kind}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={
              kind === 'income'
                ? 'Ex.: Salário, Freelance'
                : 'Ex.: Mercado, Transporte'
            }
            className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
          />
        </div>

        <AmountField
          id={`plan-item-${kind}-planned-amount`}
          label="Valor previsto"
          value={plannedAmount}
          onChange={setPlannedAmount}
          onFeedback={handleAmountFeedback}
        />

        {warning !== null && (
          <p
            role="status"
            className="rounded-lg bg-amber-50 dark:bg-amber-400/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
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
            {isSubmitting
              ? 'Salvando…'
              : isEditing
                ? cfg.submitLabel.edit
                : cfg.submitLabel.create}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
