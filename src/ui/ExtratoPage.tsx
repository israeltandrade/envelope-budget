import { useEffect, useMemo, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type {
  DeletionImpact,
  DeletionService,
} from '../application/deletion-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { formatDateLabel } from '../domain/period'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { MovementEditRow } from './MovementEditRow'
import { movementDescriptionText } from './movementText'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'

type Filter = 'all' | string

interface ExtratoPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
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

type MovementSortKey =
  | 'date'
  | 'description'
  | 'type'
  | 'source'
  | 'reference'
  | 'amount'
  | 'balance'

const MOVEMENT_SORT_LABELS: Record<MovementSortKey, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  source: 'Fonte',
  reference: 'ENV/REC/FNT',
  amount: 'Valor',
  balance: 'Saldo Atual',
}

function periodOptions(): { value: string; label: string }[] {
  const now = new Date()
  const opts: { value: string; label: string }[] = []
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const value = d.toISOString().slice(0, 7) // YYYY-MM
    const label = d.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    })
    opts.push({ value, label })
  }
  return opts
}

export function ExtratoPage({
  service,
  sourcesService,
  planService,
  deletionService,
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

  const [editingId, setEditingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteImpact, setDeleteImpact] = useState<DeletionImpact | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshToken is a manual refetch trigger, not read by the effect
  useEffect(() => {
    let cancelled = false
    Promise.all([
      // The archived ones are no longer toggled into the active table: they
      // live in their own section below, mirroring Fontes and Envelopes.
      service.list({ includeArchived: true }),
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
  }, [service, sourcesService, planService, refreshToken])

  const sourceName = useMemo(
    () => Object.fromEntries(sources.map((source) => [source.id, source.name])),
    [sources],
  )

  function matchesFilters(movement: FinancialTransaction): boolean {
    if (typeFilter !== 'all' && movement.type !== typeFilter) {
      return false
    }
    if (sourceFilter !== 'all' && movement.sourceId !== sourceFilter) {
      return false
    }
    if (
      categoryFilter !== 'all' &&
      movement.incomeCategoryId !== categoryFilter
    ) {
      return false
    }
    if (envelopeFilter !== 'all' && movement.envelopeId !== envelopeFilter) {
      return false
    }
    if (periodFilter !== 'all' && !movement.date.startsWith(periodFilter)) {
      return false
    }
    return true
  }

  const filteredActive = movements.filter(
    (movement) => !movement.isArchived && matchesFilters(movement),
  )
  const filteredArchived = movements.filter(
    (movement) => movement.isArchived && matchesFilters(movement),
  )
  const archivedTotal = movements.filter(
    (movement) => movement.isArchived,
  ).length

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
      `Arquivar a Movimentação "${movementDescriptionText(movement.description)}"? Ela sairá da lista, mas o histórico será preservado.`,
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
      `Desarquivar a Movimentação "${movementDescriptionText(movement.description)}"? Ela voltará à lista ativa.`,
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

  async function handleRequestDelete(movement: FinancialTransaction) {
    try {
      const impact = await deletionService.preview({
        kind: 'transaction',
        id: movement.id,
      })
      setDeleteError(null)
      setDeleteImpact(impact)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleConfirmDelete() {
    if (deleteImpact === null) {
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    try {
      await deletionService.purge(deleteImpact.target)
      setDeleteImpact(null)
      setRefreshToken((token) => token + 1)
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setIsDeleting(false)
    }
  }

  function sourceLabel(movement: FinancialTransaction): string {
    return sourceName[movement.sourceId] ?? movement.sourceId
  }

  function getReference(movement: FinancialTransaction): {
    label: string
    name: string
  } {
    if (movement.incomeCategoryId !== undefined) {
      return {
        label: 'REC',
        name:
          categories.find(
            (category) => category.id === movement.incomeCategoryId,
          )?.name ?? '',
      }
    }
    if (movement.envelopeId !== undefined) {
      return {
        label: 'ENV',
        name:
          envelopes.find((envelope) => envelope.id === movement.envelopeId)
            ?.name ?? '',
      }
    }
    if (movement.type === 'TRANSFER') {
      const destination =
        sourceName[movement.destinationSourceId ?? ''] ??
        movement.destinationSourceId
      return { label: 'FNT', name: destination ?? '' }
    }
    return { label: '', name: '' }
  }

  const movementComparators: Comparators<
    FinancialTransaction,
    MovementSortKey
  > = {
    date: (a, b) => {
      const comp = a.date.localeCompare(b.date)
      if (comp !== 0) return comp
      return (a.createdAt ?? 0) - (b.createdAt ?? 0)
    },
    description: (a, b) =>
      movementDescriptionText(a.description).localeCompare(
        movementDescriptionText(b.description),
        'pt-BR',
      ),
    type: (a, b) => typeLabel(a.type).localeCompare(typeLabel(b.type), 'pt-BR'),
    source: (a, b) => sourceLabel(a).localeCompare(sourceLabel(b), 'pt-BR'),
    reference: (a, b) =>
      getReference(a).name.localeCompare(getReference(b).name, 'pt-BR'),
    amount: (a, b) => a.amount - b.amount,
    balance: (a, b) =>
      (balances[a.sourceId] ?? 0) - (balances[b.sourceId] ?? 0),
  }

  const activeSort = useTableSort(
    filteredActive,
    movementComparators,
    MOVEMENT_SORT_LABELS,
  )
  const archivedSort = useTableSort(
    filteredArchived,
    movementComparators,
    MOVEMENT_SORT_LABELS,
  )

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
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Extrato
          </h2>
          <InfoHint label="Sobre o Extrato">
            <p>
              Histórico completo das Movimentações, com filtros combináveis.
            </p>
            <p>A coluna Saldo Atual mostra o saldo corrente da Fonte.</p>
            <p>Arquive para tirar dos totais sem apagar o histórico.</p>
          </InfoHint>
        </div>
      </div>

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <section
        aria-labelledby="extrato-filters-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-4">
          <h3
            id="extrato-filters-title"
            className="text-lg font-semibold text-slate-900"
          >
            Filtros
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            Combine os filtros para encontrar Movimentações específicas.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {filterSelect('extrato-type', 'Tipo', typeFilter, setTypeFilter, [
            { value: 'INCOME', label: 'Entrada' },
            { value: 'EXPENSE', label: 'Saída' },
            { value: 'TRANSFER', label: 'Transferência' },
          ])}
          {filterSelect(
            'extrato-source',
            'Fonte',
            sourceFilter,
            setSourceFilter,
            sources.map((source) => ({ value: source.id, label: source.name })),
          )}
          {filterSelect(
            'extrato-category',
            'Receita',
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
      </section>

      <section
        aria-label="Movimentações ativas"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <SortResetBar
          label={activeSort.activeLabel}
          direction={activeSort.sort?.direction ?? null}
          onReset={activeSort.resetSort}
        />

        {filteredActive.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Movimentação ativa para exibir. Registre uma na aba
            Movimentações.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortableHeader
                    label="Data"
                    sortKey="date"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                  />
                  <SortableHeader
                    label="Descrição"
                    sortKey="description"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                  />
                  <SortableHeader
                    label="Tipo"
                    sortKey="type"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                  />
                  <SortableHeader
                    label="Fonte"
                    sortKey="source"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                  />
                  <SortableHeader
                    label="ENV/REC/FNT"
                    sortKey="reference"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                  />
                  <SortableHeader
                    label="Valor"
                    sortKey="amount"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                    align="right"
                  />
                  <SortableHeader
                    label="Saldo Atual"
                    sortKey="balance"
                    sort={activeSort.sort}
                    onToggle={activeSort.toggleSort}
                    align="right"
                  />
                  <th scope="col" className="px-5 py-3 text-left font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSort.rows.map((movement) => {
                  const sourceBalance = balances[movement.sourceId]
                  const ref = getReference(movement)

                  if (editingId === movement.id) {
                    return (
                      <MovementEditRow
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
                        {formatDateLabel(movement.date)}
                      </td>
                      <td className="px-5 py-4 text-slate-800">
                        {movementDescriptionText(movement.description)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {typeLabel(movement.type)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {sourceLabel(movement)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        <span className="font-semibold text-slate-400">
                          {ref.label}
                        </span>
                        <span className="ml-2">{ref.name}</span>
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
                        <div className="flex justify-start gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(movement.id)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleArchive(movement)}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            Arquivar
                          </button>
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

      {archivedTotal > 0 && (
        <section
          aria-label="Movimentações arquivadas"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <details className="group">
            <summary className="cursor-pointer list-none px-5 py-4 transition hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Movimentações arquivadas ({archivedTotal})
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Fora do saldo e dos totais ativos, com histórico preservado.
                    Desarquive para voltar a usá-las.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  <span className="group-open:hidden">Mostrar</span>
                  <span className="hidden group-open:inline">Ocultar</span>
                </span>
              </div>
            </summary>

            <div className="border-t border-slate-200">
              <SortResetBar
                label={archivedSort.activeLabel}
                direction={archivedSort.sort?.direction ?? null}
                onReset={archivedSort.resetSort}
              />

              {filteredArchived.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">
                  Nenhuma Movimentação arquivada corresponde aos filtros.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <SortableHeader
                          label="Data"
                          sortKey="date"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                        />
                        <SortableHeader
                          label="Descrição"
                          sortKey="description"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                        />
                        <SortableHeader
                          label="Tipo"
                          sortKey="type"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                        />
                        <SortableHeader
                          label="Fonte"
                          sortKey="source"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                        />
                        <SortableHeader
                          label="ENV/REC/FNT"
                          sortKey="reference"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                        />
                        <SortableHeader
                          label="Valor"
                          sortKey="amount"
                          sort={archivedSort.sort}
                          onToggle={archivedSort.toggleSort}
                          align="right"
                        />
                        <th
                          scope="col"
                          className="px-5 py-3 text-left font-semibold"
                        >
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {archivedSort.rows.map((movement) => {
                        const ref = getReference(movement)
                        return (
                          <tr key={movement.id} className="bg-slate-50/60">
                            <td className="px-5 py-4 tabular-nums text-slate-600">
                              {formatDateLabel(movement.date)}
                            </td>
                            <td className="px-5 py-4 text-slate-800">
                              {movementDescriptionText(movement.description)}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {typeLabel(movement.type)}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {sourceLabel(movement)}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              <span className="font-semibold text-slate-400">
                                {ref.label}
                              </span>
                              <span className="ml-2">{ref.name}</span>
                            </td>
                            <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                              {formatBRL(movement.amount)}
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleUnarchive(movement)}
                                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                                >
                                  Desarquivar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRequestDelete(movement)
                                  }
                                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                                >
                                  Excluir permanentemente
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </details>
        </section>
      )}

      {deleteImpact !== null && (
        <ConfirmDeleteDialog
          impact={deleteImpact}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  )
}
