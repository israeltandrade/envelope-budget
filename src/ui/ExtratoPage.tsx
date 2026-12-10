import { useEffect, useMemo, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL, parseAmountToCents } from '../domain/money'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { AmountField, type AmountFeedback } from './AmountField'
import { errorMessage } from './errors'
import { useTransientWarning } from './useTransientWarning'

type Filter = 'all' | string

interface ExtratoPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
}

function typeLabel(type: FinancialTransaction['type']): string {
  if (type === 'INCOME') {
    return 'Entrada'
  }
  if (type === 'EXPENSE') {
    return 'Saída'
  }
  return 'Transferência'
}

function periodOptions(): { value: string; label: string }[] {
  const now = new Date()
  const opts: { value: string; label: string }[] = []
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const value = d.toISOString().slice(0, 7) // YYYY-MM
    const label = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    opts.push({ value, label })
  }
  return opts
}

export function ExtratoPage({
  service,
  sourcesService,
  planService,
}: ExtratoPageProps) {
  const [movements, setMovements] = useState<FinancialTransaction[]>([])
  const [sources, setSources] = useState<BalanceSource[]>([])
  const [balances, setBalances] = useState<Record<string, number>>({})
  const [envelopes, setEnvelopes] = useState<ExpenseEnvelope[]>([])
  const [categories, setCategories] = useState<IncomeCategory[]>([])

  const [typeFilter, setTypeFilter] = useState<Filter>('all')
  const [sourceFilter, setSourceFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<Filter>('all')
  const [envelopeFilter, setEnvelopeFilter] = useState<Filter>('all')
  const [periodFilter, setPeriodFilter] = useState<Filter>('all')
  const [includeArchived, setIncludeArchived] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      service.list({ includeArchived }),
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
    ])
      .then(([rows, sourceSummaries, plan]) => {
        if (cancelled) {
          return
        }
        setMovements(rows)
        setSources(sourceSummaries.map((summary) => summary.source))
        setBalances(
          Object.fromEntries(
            sourceSummaries.map((summary) => [
              summary.source.id,
              summary.currentBalance,
            ]),
          ),
        )
        setEnvelopes(plan.envelopes.map((line) => line.item))
        setCategories(plan.incomeCategories.map((line) => line.item))
      })
      .catch(() => {
        /* load errors are surfaced as an empty extrato */
      })

    return () => {
      cancelled = true
    }
  }, [service, sourcesService, planService, refreshToken, includeArchived])

  const sourceName = useMemo(
    () => Object.fromEntries(sources.map((source) => [source.id, source.name])),
    [sources],
  )

  const filtered = movements.filter((movement) => {
    if (typeFilter !== 'all' && movement.type !== typeFilter) {
      return false
    }
    if (sourceFilter !== 'all' && movement.sourceId !== sourceFilter) {
      return false
    }
    if (categoryFilter !== 'all' && movement.incomeCategoryId !== categoryFilter) {
      return false
    }
    if (envelopeFilter !== 'all' && movement.envelopeId !== envelopeFilter) {
      return false
    }
    if (periodFilter !== 'all' && !movement.date.startsWith(periodFilter)) {
      return false
    }
    return true
  })

  async function handleSaveEdit(
    id: string,
    input: MovementInput,
  ): Promise<void> {
    await service.update(id, input)
    setEditingId(null)
    setActionError(null)
    setRefreshToken((token) => token + 1)
  }

  async function handleArchive(movement: FinancialTransaction) {
    const confirmed = window.confirm(
      `Arquivar a Movimentação "${movement.description}"? Ela sairá da lista, mas o histórico será preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.archive(movement.id)
      setActionError(null)
      setRefreshToken((token) => token + 1)
    } catch (archiveError) {
      setActionError(errorMessage(archiveError))
    }
  }

  async function handleUnarchive(movement: FinancialTransaction) {
    const confirmed = window.confirm(
      `Desarquivar a Movimentação "${movement.description}"? Ela voltará à lista ativa.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.unarchive(movement.id)
      setActionError(null)
      setRefreshToken((token) => token + 1)
    } catch (unarchiveError) {
      setActionError(errorMessage(unarchiveError))
    }
  }

  function sourceLabel(movement: FinancialTransaction): string {
    const origin = sourceName[movement.sourceId] ?? movement.sourceId
    if (movement.type === 'TRANSFER') {
      const destination =
        sourceName[movement.destinationSourceId ?? ''] ??
        movement.destinationSourceId
      return `${origin} → ${destination}`
    }
    return origin
  }

  function referenceName(movement: FinancialTransaction): string {
    if (movement.incomeCategoryId !== undefined) {
      return (
        categories.find((category) => category.id === movement.incomeCategoryId)
          ?.name ?? ''
      )
    }
    if (movement.envelopeId !== undefined) {
      return (
        envelopes.find((envelope) => envelope.id === movement.envelopeId)?.name ??
        ''
      )
    }
    return ''
  }

  function filterSelect(
    id: string,
    label: string,
    value: Filter,
    onChange: (value: Filter) => void,
    options: readonly { value: string; label: string }[],
  ) {
    return (
      <div>
        <label
          htmlFor={id}
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          {label}
        </label>
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
        >
          <option value="all">Todos</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Extrato
        </h2>
        <p className="text-sm text-slate-500">
          Histórico de Movimentações com filtros combináveis, saldos correntes,
          edição e remoção.
        </p>
      </div>

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {filterSelect(
            'extrato-type',
            'Tipo',
            typeFilter,
            setTypeFilter,
            [
              { value: 'INCOME', label: 'Entrada' },
              { value: 'EXPENSE', label: 'Saída' },
              { value: 'TRANSFER', label: 'Transferência' },
            ],
          )}
          {filterSelect(
            'extrato-source',
            'Fonte',
            sourceFilter,
            setSourceFilter,
            sources.map((source) => ({ value: source.id, label: source.name })),
          )}
          {filterSelect(
            'extrato-category',
            'Categoria',
            categoryFilter,
            setCategoryFilter,
            categories.map((category) => ({
              value: category.id,
              label: category.name,
            })),
          )}
          {filterSelect(
            'extrato-envelope',
            'Envelope',
            envelopeFilter,
            setEnvelopeFilter,
            envelopes.map((envelope) => ({
              value: envelope.id,
              label: envelope.name,
            })),
          )}
          {filterSelect(
            'extrato-period',
            'Período',
            periodFilter,
            setPeriodFilter,
            periodOptions(),
          )}
        </div>
        <div className="mt-4 flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300 text-slate-600 focus:ring-slate-500"
            />
            Incluir arquivadas
          </label>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {filtered.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Movimentação para exibir. Registre uma na aba Movimentações.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Data
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Descrição
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Tipo
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Fonte
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Valor
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Saldo Atual
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((movement) => {
                  const sourceBalance = balances[movement.sourceId]

                  if (editingId === movement.id) {
                    return (
                      <ExtratoEditRow
                        key={movement.id}
                        movement={movement}
                        sources={sources}
                        envelopes={envelopes}
                        categories={categories}
                        onSave={(input) => handleSaveEdit(movement.id, input)}
                        onCancel={() => setEditingId(null)}
                      />
                    )
                  }

                  return (
                    <tr key={movement.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 tabular-nums text-slate-600">
                        {movement.date}
                      </td>
                      <td className="px-5 py-4 text-slate-800">
                        {movement.description}
                        {referenceName(movement) !== '' && (
                          <span className="ml-2 text-xs text-slate-500">
                            ({referenceName(movement)})
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {typeLabel(movement.type)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {sourceLabel(movement)}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                        {formatBRL(movement.amount)}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                        {sourceBalance !== undefined
                          ? formatBRL(sourceBalance)
                          : '—'}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(movement.id)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Editar
                          </button>
                          {movement.isArchived ? (
                            <button
                              type="button"
                              onClick={() => void handleUnarchive(movement)}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                            >
                              Desarquivar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleArchive(movement)}
                              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                            >
                              Arquivar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function buildInput(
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

function ExtratoEditRow({
  movement,
  sources,
  envelopes,
  categories,
  onSave,
  onCancel,
}: {
  movement: FinancialTransaction
  sources: readonly BalanceSource[]
  envelopes: readonly ExpenseEnvelope[]
  categories: readonly IncomeCategory[]
  onSave: (input: MovementInput) => Promise<void>
  onCancel: () => void
}) {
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

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault()

    const cents = parseAmountToCents(amount)
    if (cents === null || cents <= 0) {
      setError('Informe um valor maior que zero.')
      return
    }
    if (description.trim() === '') {
      setError('Descrição é obrigatória.')
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      await onSave(
        buildInput(
          movement.type,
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
    movement.type === 'EXPENSE'
      ? envelopes.map((envelope) => ({
          value: envelope.id,
          label: envelope.name,
        }))
      : movement.type === 'INCOME'
        ? categories.map((category) => ({ value: category.id, label: category.name }))
        : sources.map((source) => ({ value: source.id, label: source.name }))

  return (
    <tr className="bg-amber-50/50">
      <td colSpan={7} className="px-5 py-4">
        <form onSubmit={handleSubmit}>
          <div className="grid gap-3 lg:grid-cols-4 lg:items-end">
            <div>
              <label
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Data
              </label>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Descrição
              </label>
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <AmountField
              id={`extrato-amount-${movement.id}`}
              label="Valor"
              value={amount}
              onChange={setAmount}
              onFeedback={handleAmountFeedback}
            />

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {referenceOptions.length === sources.length &&
                movement.type === 'TRANSFER'
                  ? 'Fonte (destino)'
                  : movement.type === 'EXPENSE'
                    ? 'Envelope'
                    : 'Categoria de Receita'}
              </label>
              <select
                value={referenceId}
                onChange={(event) => setReferenceId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              >
                {referenceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap justify-end gap-2 lg:col-span-4">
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
