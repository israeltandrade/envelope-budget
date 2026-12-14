import { useRef, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { FinancialTransaction } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { formatDateLabel, lastPeriods } from '../domain/period'
import { Disclosure } from './Disclosure'
import { errorMessage } from './errors'
import { MovementEditRow } from './MovementEditRow'
import { movementDescriptionText } from './movementText'
import { listHeightClass } from './listHeight'
import {
  movementAmountComparator,
  movementDateComparator,
  movementDescriptionComparator,
  movementReferenceComparator,
  movementTypeComparator,
  movementTypeLabel,
  referenceResolver,
} from './movementLabel'
import { movementTypeClasses } from './movementTypeColors'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { useCascadeDelete } from './useCascadeDelete'
import { useEntityList } from './useEntityList'

type Filter = 'all' | string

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

const PAGE_SIZES = [10, 20, 50, 100] as const
type PageSize = (typeof PAGE_SIZES)[number]
const DEFAULT_PAGE_SIZE: PageSize = 10
const PAGE_SIZE_STORAGE_KEY = 'extrato.page-size'

function readStoredPageSize(): PageSize {
  try {
    const stored = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY))
    return (PAGE_SIZES as readonly number[]).includes(stored)
      ? (stored as PageSize)
      : DEFAULT_PAGE_SIZE
  } catch {
    // Storage unavailable: fall back to the default for this session.
    return DEFAULT_PAGE_SIZE
  }
}

function storePageSize(size: PageSize) {
  try {
    window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size))
  } catch {
    // Storage unavailable: the in-memory choice still works.
  }
}

interface MovementHistoryProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
  /** Bumped by the page after a creation, to reload the list. */
  reloadKey?: number
}

/**
 * The Extrato: every Movimentação, active and archived, behind one card.
 * Owns the filters, the sort, the page window (size in localStorage) and
 * the archived section. The intake lives in the page above; it reloads the
 * list through reloadKey instead of reaching into this component.
 */
export function MovementHistory({
  service,
  sourcesService,
  planService,
  deletionService,
  reloadKey = 0,
}: MovementHistoryProps) {
  const [typeFilter, setTypeFilter] = useState<Filter>('all')
  const [sourceFilter, setSourceFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<Filter>('all')
  const [envelopeFilter, setEnvelopeFilter] = useState<Filter>('all')
  const [periodFilter, setPeriodFilter] = useState<Filter>('all')

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<PageSize>(readStoredPageSize)
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { data, loadError, refetch } = useEntityList(async () => {
    const [rows, sourceSummaries, plan] = await Promise.all([
      // The archived ones live in their own section below, mirroring
      // Fontes and Envelopes.
      service.list({ includeArchived: true }),
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
    ])
    return {
      movements: rows,
      sources: sourceSummaries.map((summary) => summary.source),
      balances: Object.fromEntries(
        sourceSummaries.map((summary) => [
          summary.source.id,
          summary.currentBalance,
        ]),
      ),
      envelopes: plan.envelopes.map((line) => line.item),
      categories: plan.incomeCategories.map((line) => line.item),
    }
  }, [service, sourcesService, planService, reloadKey])
  const {
    movements = [],
    sources = [],
    balances = {},
    envelopes = [],
    categories = [],
  } = data ?? {}

  const deletion = useCascadeDelete(deletionService, refetch)

  const sourceName = Object.fromEntries(
    sources.map((source) => [source.id, source.name]),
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
  const hasActiveFilters =
    typeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    periodFilter !== 'all'

  /** Any view change lands on the first page, with the list scrolled up. */
  function resetView() {
    setPage(1)
    if (scrollerRef.current !== null) {
      scrollerRef.current.scrollTop = 0
    }
  }

  function changePage(next: number) {
    setPage(next)
    if (scrollerRef.current !== null) {
      scrollerRef.current.scrollTop = 0
    }
  }

  function changePageSize(size: PageSize) {
    setPageSize(size)
    storePageSize(size)
    resetView()
  }

  async function handleSaveEdit(
    id: string,
    input: MovementInput,
  ): Promise<void> {
    await service.update(id, input)
    setEditingId(null)
    setActionError(null)
    refetch()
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
      if (editingId === movement.id) {
        setEditingId(null)
      }
      refetch()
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
      refetch()
    } catch (unarchiveError) {
      setActionError(errorMessage(unarchiveError))
    }
  }

  async function handleRequestDelete(movement: FinancialTransaction) {
    try {
      await deletion.requestDelete({ kind: 'transaction', id: movement.id })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  function sourceLabel(movement: FinancialTransaction): string {
    return sourceName[movement.sourceId] ?? movement.sourceId
  }

  // Full lists, archived included: a reference archived after the fact
  // still names the Movimentação, in every table.
  const reference = referenceResolver({ sources, envelopes, categories })

  const movementComparators: Comparators<
    FinancialTransaction,
    MovementSortKey
  > = {
    date: movementDateComparator,
    description: movementDescriptionComparator,
    type: movementTypeComparator,
    source: (a, b) => sourceLabel(a).localeCompare(sourceLabel(b), 'pt-BR'),
    reference: movementReferenceComparator(reference),
    amount: movementAmountComparator,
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

  // Derived, never stored: archiving or filtering can shrink the list below
  // the current page, and an orphan page must show the last valid one.
  const totalPages = Math.max(1, Math.ceil(activeSort.rows.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * pageSize
  const pageRows = activeSort.rows.slice(pageStart, pageStart + pageSize)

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
          className="mb-1 block text-xs font-medium text-slate-600"
        >
          {label}
        </label>
        <select
          id={id}
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            resetView()
          }}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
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

  function handleActiveSort(key: MovementSortKey) {
    activeSort.toggleSort(key)
    resetView()
  }

  const emptyMessage = hasActiveFilters
    ? 'Nenhuma Movimentação corresponde aos filtros.'
    : 'Nenhuma Movimentação registrada ainda.'

  return (
    <Disclosure
      title="Extrato"
      hint="Histórico completo das Movimentações, com filtros combináveis."
      id="extrato"
    >
      <div className="border-b border-slate-200 px-5 pt-4 pb-3">
        <div>
          <h4
            id="extrato-filters-title"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Filtros
          </h4>
          <fieldset
            aria-labelledby="extrato-filters-title"
            className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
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
              sources.map((source) => ({
                value: source.id,
                label: source.name,
              })),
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
              lastPeriods(12),
            )}
          </fieldset>
        </div>
      </div>

      {loadError !== null && (
        <p
          role="alert"
          className="border-b border-slate-100 bg-rose-50 px-5 py-3 text-sm text-rose-700"
        >
          {loadError}
        </p>
      )}

      {actionError !== null && (
        <p
          role="alert"
          className="border-b border-slate-100 bg-rose-50 px-5 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <section aria-label="Movimentações ativas">
        <SortResetBar
          label={activeSort.activeLabel}
          direction={activeSort.sort?.direction ?? null}
          onReset={() => {
            activeSort.resetSort()
            resetView()
          }}
        />

        {activeSort.rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">{emptyMessage}</p>
        ) : (
          <>
            <div
              ref={scrollerRef}
              className={listHeightClass(activeSort.rows.length)}
            >
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <SortableHeader
                      label="Data"
                      sortKey="date"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                    />
                    <SortableHeader
                      label="Descrição"
                      sortKey="description"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                    />
                    <SortableHeader
                      label="Tipo"
                      sortKey="type"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                    />
                    <SortableHeader
                      label="Fonte"
                      sortKey="source"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                    />
                    <SortableHeader
                      label="ENV/REC/FNT"
                      sortKey="reference"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                    />
                    <SortableHeader
                      label="Valor"
                      sortKey="amount"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
                      align="right"
                    />
                    <SortableHeader
                      label="Saldo Atual"
                      sortKey="balance"
                      sort={activeSort.sort}
                      onToggle={handleActiveSort}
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
                  {pageRows.map((movement) => {
                    const sourceBalance = balances[movement.sourceId]
                    const ref = reference(movement)
                    const typeColors = movementTypeClasses(movement.type)

                    if (editingId === movement.id) {
                      return (
                        <MovementEditRow
                          key={movement.id}
                          movement={movement}
                          sources={sources}
                          envelopes={envelopes}
                          categories={categories}
                          columnCount={8}
                          onSave={(input) => handleSaveEdit(movement.id, input)}
                          onCancel={() => setEditingId(null)}
                        />
                      )
                    }

                    return (
                      <tr
                        key={movement.id}
                        className={`hover:bg-slate-50 ${typeColors.rowBg}`}
                      >
                        <td className="px-5 py-4 tabular-nums text-slate-600">
                          {formatDateLabel(movement.date)}
                        </td>
                        <td className="px-5 py-4 text-slate-800">
                          {movementDescriptionText(movement.description)}
                        </td>
                        <td className={`px-5 py-4 ${typeColors.label}`}>
                          {movementTypeLabel(movement.type)}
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

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="extrato-page-size"
                  className="font-medium text-slate-600"
                >
                  Por página
                </label>
                <select
                  id="extrato-page-size"
                  value={pageSize}
                  onChange={(event) =>
                    changePageSize(Number(event.target.value) as PageSize)
                  }
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <span className="ml-1 tabular-nums">
                  Mostrando {pageStart + 1}–
                  {Math.min(pageStart + pageSize, activeSort.rows.length)} de{' '}
                  {activeSort.rows.length}
                </span>
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Paginação do Extrato"
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    aria-label="Primeira página"
                    disabled={currentPage === 1}
                    onClick={() => changePage(1)}
                    className="rounded-lg border border-slate-300 px-2 py-1 font-medium transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    «
                  </button>
                  <button
                    type="button"
                    aria-label="Página anterior"
                    disabled={currentPage === 1}
                    onClick={() => changePage(currentPage - 1)}
                    className="rounded-lg border border-slate-300 px-2 py-1 font-medium transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ‹
                  </button>
                  <span className="px-2 tabular-nums">
                    Página {currentPage} de {totalPages}
                  </span>
                  <button
                    type="button"
                    aria-label="Próxima página"
                    disabled={currentPage === totalPages}
                    onClick={() => changePage(currentPage + 1)}
                    className="rounded-lg border border-slate-300 px-2 py-1 font-medium transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ›
                  </button>
                  <button
                    type="button"
                    aria-label="Última página"
                    disabled={currentPage === totalPages}
                    onClick={() => changePage(totalPages)}
                    className="rounded-lg border border-slate-300 px-2 py-1 font-medium transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    »
                  </button>
                </nav>
              )}
            </div>
          </>
        )}
      </section>

      {archivedTotal > 0 && (
        <Disclosure
          id="archived-movements"
          title="Movimentações arquivadas"
          count={archivedTotal}
          hint="Fora do saldo e dos totais ativos, com histórico preservado. Desarquive para voltar a usá-las."
          ariaLabel="Movimentações arquivadas"
          defaultOpen={false}
        >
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
            <div
              className={listHeightClass(filteredArchived.length)}
            >
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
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
                    <SortableHeader
                      label="Saldo Atual"
                      sortKey="balance"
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
                    const ref = reference(movement)
                    const typeColors = movementTypeClasses(movement.type)

                    return (
                      <tr
                        key={movement.id}
                        className={typeColors.rowBg}
                      >
                        <td className="px-5 py-4 tabular-nums text-slate-600">
                          {formatDateLabel(movement.date)}
                        </td>
                        <td className="px-5 py-4 text-slate-800">
                          {movementDescriptionText(movement.description)}
                        </td>
                        <td className={typeColors.label}>
                          {movementTypeLabel(movement.type)}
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
        </Disclosure>
      )}

      {deletion.dialog}
    </Disclosure>
  )
}
