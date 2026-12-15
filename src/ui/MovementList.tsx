import { useRef, useState } from 'react'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { formatDateLabel, lastPeriods } from '../domain/period'
import type { PlannedItem } from '../domain/plan'
import { LIST_NATURAL_CLASS } from './listNatural'
import { Pagination } from './Pagination'
import { ReferencePill } from './ReferencePill'
import { usePagedRows } from './usePagedRows'
import {
  movementAmountComparator,
  movementDateComparator,
  movementDescriptionComparator,
  movementReferenceComparator,
  movementTypeComparator,
  movementTypeLabel,
  referenceResolver,
} from './movementLabel'
import { movementDescriptionText } from './movementText'
import { movementTypeClasses } from './movementTypeColors'
import {
  SortableHeader,
  SortResetBar,
  type Comparators,
  useTableSort,
} from './tableSort'

type Filter = 'all' | string

type MovementSortKey =
  | 'date'
  | 'description'
  | 'type'
  | 'source'
  | 'reference'
  | 'amount'
  | 'balance'

/**
 * Renders the Vínculo / Destino cell based on movement type.
 * - Income: shows REC pill + receita name
 * - Expense: shows ENV pill + envelope name
 * - Transfer: shows arrow → + FNT pill + destination source name (with sr-only "para")
 */
function renderReferenceCell(
  type: FinancialTransaction['type'],
  ref: { label: string; name: string },
): React.ReactNode {
  if (ref.label === '') return ''

  if (type === 'TRANSFER') {
    return (
      <>
        <span aria-hidden="true">→</span>
        <span className="sr-only">para</span>
        <ReferencePill kind={ref.label as 'FNT'} />
        <span className="ml-2">{ref.name}</span>
      </>
    )
  }

  return (
    <>
      <ReferencePill kind={ref.label as 'REC' | 'ENV'} />
      <span className="ml-2">{ref.name}</span>
    </>
  )
}

const MOVEMENT_SORT_LABELS: Record<MovementSortKey, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  source: 'Fonte / Origem',
  reference: 'Vínculo / Destino',
  amount: 'Valor',
  balance: 'Saldo Atual',
}

export const PAGE_SIZES = [10, 20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]
export const DEFAULT_PAGE_SIZE: PageSize = 10
const PAGE_SIZE_STORAGE_KEY = 'extrato.page-size'

export function readStoredPageSize(): PageSize {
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

export function storePageSize(size: PageSize) {
  try {
    window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size))
  } catch {
    // Storage unavailable: the in-memory choice still works.
  }
}

interface MovementListProps {
  /** Prefix for the DOM ids, so both lists can live on the same page. */
  idPrefix: string
  mode: 'active' | 'archived'
  /** Movements already filtered by archived state. */
  movements: readonly FinancialTransaction[]
  sources: readonly BalanceSource[]
  balances: Readonly<Record<string, number>>
  envelopes: readonly PlannedItem[]
  categories: readonly PlannedItem[]
  /** Page size is a shared preference between the two lists. */
  pageSize: PageSize
  onPageSizeChange: (size: PageSize) => void
  emptyMessage: string
  onEdit?: (movement: FinancialTransaction) => void
  onArchive: (movement: FinancialTransaction) => void
  onUnarchive: (movement: FinancialTransaction) => void
  onRequestDelete: (movement: FinancialTransaction) => void
}

/**
 * One Movements table, mounted twice by the Movimentações tab: the active
 * Extrato and the archived section. Each mount owns its filters, sort and
 * page; the page-size preference is shared through the parent.
 */
export function MovementList({
  idPrefix,
  mode,
  movements,
  sources,
  balances,
  envelopes,
  categories,
  pageSize,
  onPageSizeChange,
  emptyMessage,
  onEdit,
  onArchive,
  onUnarchive,
  onRequestDelete,
}: MovementListProps) {
  const [typeFilter, setTypeFilter] = useState<Filter>('all')
  const [sourceFilter, setSourceFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<Filter>('all')
  const [envelopeFilter, setEnvelopeFilter] = useState<Filter>('all')
  const [periodFilter, setPeriodFilter] = useState<Filter>('all')

  const scrollerRef = useRef<HTMLDivElement | null>(null)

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

  const filtered = movements.filter(matchesFilters)
  const hasActiveFilters =
    typeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    periodFilter !== 'all'

  function scrollToTop() {
    if (scrollerRef.current !== null) {
      scrollerRef.current.scrollTop = 0
    }
  }

  /** Any view change lands on the first page, with the list scrolled up. */
  function resetView() {
    setPage(1)
    scrollToTop()
  }

  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }

  function changePageSize(size: PageSize) {
    onPageSizeChange(size)
    resetView()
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

  const { rows, sort, activeLabel, toggleSort, resetSort } = useTableSort(
    filtered,
    movementComparators,
    MOVEMENT_SORT_LABELS,
  )

  // Derived, never stored: archiving or filtering can shrink the list below
  // the current page, and an orphan page must show the last valid one.
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(rows, pageSize)

  function filterSelect(
    field: string,
    label: string,
    value: Filter,
    onChange: (value: Filter) => void,
    options: readonly { value: string; label: string }[],
  ) {
    const id = `${idPrefix}-${field}`
    return (
      <div>
        <label
          htmlFor={id}
          className="mb-2 block text-xs font-medium text-slate-600"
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

  function handleSort(key: MovementSortKey) {
    toggleSort(key)
    resetView()
  }

  const resolvedEmptyMessage = hasActiveFilters
    ? 'Nenhuma Movimentação corresponde aos filtros.'
    : emptyMessage

  function resetSortAndView() {
    resetSort()
    resetView()
  }

  const isArchived = mode === 'archived'
  const filtersTitle = isArchived ? 'Filtros das arquivadas' : 'Filtros'
  const paginationLabel = isArchived
    ? 'Paginação das Movimentações arquivadas'
    : 'Paginação do Extrato'

  const table =
    rows.length === 0 ? (
      <p className="px-5 py-8 text-sm text-slate-500">{resolvedEmptyMessage}</p>
    ) : (
      <>
        <div ref={scrollerRef} className={LIST_NATURAL_CLASS}>
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <SortableHeader
                  label="Data"
                  sortKey="date"
                  sort={sort}
                  onToggle={handleSort}
                />
                <SortableHeader
                  label="Tipo"
                  sortKey="type"
                  sort={sort}
                  onToggle={handleSort}
                />
                <SortableHeader
                  label="Descrição"
                  sortKey="description"
                  sort={sort}
                  onToggle={handleSort}
                />
                <SortableHeader
                  label="Fonte / Origem"
                  sortKey="source"
                  sort={sort}
                  onToggle={handleSort}
                />
                <SortableHeader
                  label="Vínculo / Destino"
                  sortKey="reference"
                  sort={sort}
                  onToggle={handleSort}
                />
                <SortableHeader
                  label="Valor"
                  sortKey="amount"
                  sort={sort}
                  onToggle={handleSort}
                  align="right"
                />
                <SortableHeader
                  label="Saldo Atual"
                  sortKey="balance"
                  sort={sort}
                  onToggle={handleSort}
                  align="right"
                />
                <th scope="col" className="px-5 py-3 text-left font-semibold">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.map((movement) => {
                const sourceBalance = balances[movement.sourceId]
                const ref = reference(movement)
                const typeColors = movementTypeClasses(movement.type)

                // Active movements only - archived ones don't have edit
                if (!isArchived) {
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
                        {renderReferenceCell(movement.type, ref)}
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
                            onClick={() => onEdit?.(movement)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onArchive(movement)}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            Arquivar
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                }

                // Archived movements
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
                      {renderReferenceCell(movement.type, ref)}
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
                          onClick={() => onUnarchive(movement)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                        >
                          Desarquivar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(movement)}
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

        <Pagination
          label={paginationLabel}
          page={currentPage}
          totalPages={totalPages}
          totalRows={rows.length}
          pageStart={pageStart}
          pageSize={pageSize}
          onChange={changePage}
          leading={
            <>
              <label
                htmlFor={`${idPrefix}-page-size`}
                className="font-medium text-slate-600"
              >
                Por página
              </label>
              <select
                id={`${idPrefix}-page-size`}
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
            </>
          }
        />
      </>
    )

  return (
    <>
      <div className="border-b border-slate-200 px-5 pt-5 pb-4">
        <div>
          <h4
            id={`${idPrefix}-filters-title`}
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            {filtersTitle}
          </h4>
          <fieldset
            aria-labelledby={`${idPrefix}-filters-title`}
            className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            {filterSelect('type', 'Tipo', typeFilter, setTypeFilter, [
              { value: 'INCOME', label: 'Entrada' },
              { value: 'EXPENSE', label: 'Saída' },
              { value: 'TRANSFER', label: 'Transferência' },
            ])}
            {filterSelect(
              'source',
              'Fonte',
              sourceFilter,
              setSourceFilter,
              sources.map((source) => ({
                value: source.id,
                label: source.name,
              })),
            )}
            {filterSelect(
              'category',
              'Receita',
              categoryFilter,
              setCategoryFilter,
              categories.map((category) => ({
                value: category.id,
                label: category.name,
              })),
            )}
            {filterSelect(
              'envelope',
              'Envelope',
              envelopeFilter,
              setEnvelopeFilter,
              envelopes.map((envelope) => ({
                value: envelope.id,
                label: envelope.name,
              })),
            )}
            {filterSelect(
              'period',
              'Período',
              periodFilter,
              setPeriodFilter,
              lastPeriods(12),
            )}
          </fieldset>
        </div>
      </div>

      <section
        aria-label={
          isArchived
            ? 'Movimentações arquivadas (lista)'
            : 'Movimentações ativas'
        }
      >
        <SortResetBar
          label={activeLabel}
          direction={sort?.direction ?? null}
          onReset={resetSortAndView}
        />
        {table}
      </section>
    </>
  )
}
