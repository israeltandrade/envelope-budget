import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { formatDateLabel } from '../domain/period'
import type { PlannedItem } from '../domain/plan'
import { LIST_NATURAL_CLASS } from './listNatural'
import { Pagination } from './Pagination'
import { ReferencePill } from './ReferencePill'
import { useFocusMode } from './focusMode'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useViewportProfile } from './useViewportProfile'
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
import { TABLE_HEADER_LABEL_CLASS, TABLE_HEADER_ROW_CLASS } from './tableStyles'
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

const REFERENCE_COLUMN_LABEL =
  'Receita / Envelope — Transferência para Fonte de saldo'

/** Compact single-line label shared by the reference header and filter. */
const REFERENCE_COLUMN_TEXT = 'REC / ENV / Transf. → FNT'

/**
 * Renders the reference cell based on movement type.
 * - Income: shows REC pill + receita name
 * - Expense: shows ENV pill + envelope name
 * - Transfer: shows "Transf. →" + FNT pill + ":" with sr-only "para" and
 *   destination source name
 *
 * The pill always sits on its own line; the reference name is truncated on
 * the line below. Keeping the two lines stacked lets the column fit the
 * compact Extrato budget without dropping any identity information.
 */
function renderReferenceCell(
  type: FinancialTransaction['type'],
  ref: { label: string; name: string },
): React.ReactNode {
  if (ref.label === '') return ''

  return (
    <div className="flex flex-col items-start">
      <span className="inline-flex items-center whitespace-nowrap">
        {type === 'TRANSFER' && (
          <>
            <span className="mr-1">Transf.</span>
            <span aria-hidden="true" className="mr-1">
              →
            </span>
            <span className="sr-only">para</span>
          </>
        )}
        <ReferencePill kind={ref.label as 'FNT' | 'REC' | 'ENV'} />
        {type === 'TRANSFER' && <span aria-hidden="true">:</span>}
      </span>
      <span className="mt-1 block max-w-[9rem] truncate" title={ref.name}>
        {ref.name}
      </span>
    </div>
  )
}

const MOVEMENT_SORT_LABELS: Record<MovementSortKey, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  source: 'Fonte de saldo',
  reference: REFERENCE_COLUMN_LABEL,
  amount: 'Valor',
  balance: 'Saldo atual',
}

/**
 * One-line preview with an accessible inline expansion. The full text grows
 * the row in place (natural table height), never a popover and never an
 * internal vertical scroll. The trigger follows the rendered overflow of the
 * preview — never a character count: the same string can clip or fit
 * depending on glyph widths, so the only exact condition is the preview's
 * own measured width.
 */
function ExpandableText({
  id,
  text,
  label,
  collapsedClassName,
  expandedClassName,
}: {
  id: string
  text: string
  label: string
  collapsedClassName: string
  expandedClassName: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const textRef = useRef<HTMLSpanElement | null>(null)

  // Measured while collapsed (truncate applied): scrollWidth is the full
  // content width, clientWidth the visible box, so the comparison is the
  // same condition the CSS ellipsis uses. The cell width is fixed, and
  // text is the only input that changes the overflow, so re-measuring on
  // text change suffices — no ResizeObserver.
  // biome-ignore lint/correctness/useExhaustiveDependencies: text is the trigger to re-measure the rendered overflow; the effect reads the element via ref
  useLayoutEffect(() => {
    const element = textRef.current
    if (element === null) return
    setOverflows(element.scrollWidth > element.clientWidth)
  }, [text])

  return (
    <>
      <span
        id={id}
        ref={textRef}
        className={expanded ? expandedClassName : collapsedClassName}
        title={expanded ? undefined : text}
      >
        {text}
      </span>
      {(overflows || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${label}: ${text}`}
          onClick={() => setExpanded((value) => !value)}
          className="rounded text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
        >
          {expanded ? 'Recolher' : 'Expandir'}
        </button>
      )}
    </>
  )
}

function DescriptionCell({ id, text }: { id: string; text: string }) {
  return (
    <div className="w-[15rem] min-w-[15rem] max-w-none">
      <ExpandableText
        id={`${id}-description-text`}
        text={text}
        label="descrição"
        collapsedClassName="block truncate"
        expandedClassName="block whitespace-normal break-words"
      />
    </div>
  )
}

function SourceCell({ id, text }: { id: string; text: string }) {
  return (
    <div className="w-[9rem] max-w-[9rem] min-w-0">
      <ExpandableText
        id={`${id}-source-text`}
        text={text}
        label="fonte"
        collapsedClassName="block max-w-[9rem] truncate"
        expandedClassName="block max-w-[9rem] whitespace-normal break-words"
      />
    </div>
  )
}

export const PAGE_SIZES = [10, 20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]
export const DEFAULT_PAGE_SIZE: PageSize = 10
const PAGE_SIZE_STORAGE_KEY = 'extrato.page-size'

/** Native checkbox used for row selection and the page-level header toggle. */
const SELECTION_CHECKBOX_CLASS =
  'h-4 w-4 block mx-auto cursor-pointer rounded border-slate-300 dark:border-[#94A3B8] accent-slate-900 dark:accent-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'

/**
 * Discrete textual clear button, one per active filter (same pattern as
 * "Limpar período"): shown only while the filter is active, it zeroes just
 * that filter, drops the selection and returns to the first page.
 */
const FILTER_CLEAR_BUTTON_CLASS =
  'mt-2 rounded text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'
const FILTER_CLEAR_BUTTON_CLASS_SHORT =
  'mt-1 rounded text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'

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
  /** Prefix for the DOM ids. */
  idPrefix: string
  /** Movements to display (all, archived status is irrelevant now). */
  movements: readonly FinancialTransaction[]
  sources: readonly BalanceSource[]
  balances: Readonly<Record<string, number>>
  envelopes: readonly PlannedItem[]
  categories: readonly PlannedItem[]
  /** Page size is a shared preference. */
  pageSize: PageSize
  onPageSizeChange: (size: PageSize) => void
  emptyMessage: string
  onEdit?: (movement: FinancialTransaction) => void
  onDelete?: (movement: FinancialTransaction) => void
  /** Batch deletion request for the explicitly selected Movimentação ids. */
  onDeleteSelected?: (movementIds: readonly string[]) => void
  /** Bumped after a successful batch deletion to clear the selection. */
  selectionResetKey?: number
}

/**
 * The Extrato: the complete Movimentações history with filters and pagination.
 * All movements are shown together; filtering by archived state is not supported
 * since archiving is being removed in favor of permanent deletion.
 */
export function MovementList({
  idPrefix,
  movements,
  sources,
  balances,
  envelopes,
  categories,
  pageSize,
  onPageSizeChange,
  emptyMessage,
  onEdit,
  onDelete,
  onDeleteSelected,
  selectionResetKey = 0,
}: MovementListProps) {
  const { isShort } = useViewportProfile()
  const cellPadding = isShort ? 'py-2.5' : 'py-4'
  const filterLabelClass = isShort
    ? 'mb-1 block text-xs font-medium text-slate-600 dark:text-[#E2E8F0]'
    : 'mb-2 block text-xs font-medium text-slate-600 dark:text-[#E2E8F0]'
  const filterLabelNoWrapClass = isShort
    ? 'mb-1 block whitespace-nowrap text-xs font-medium text-slate-600 dark:text-[#E2E8F0]'
    : 'mb-2 block whitespace-nowrap text-xs font-medium text-slate-600 dark:text-[#E2E8F0]'
  const filterClearButtonClass = isShort
    ? FILTER_CLEAR_BUTTON_CLASS_SHORT
    : FILTER_CLEAR_BUTTON_CLASS
  // Filters
  const [typeFilter, setTypeFilter] = useState<Filter>('all')
  const [sourceFilter, setSourceFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<Filter>('all')
  const [envelopeFilter, setEnvelopeFilter] = useState<Filter>('all')
  const [destinationSourceFilter, setDestinationSourceFilter] =
    useState<Filter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [descriptionFilter, setDescriptionFilter] = useState<string>('')
  const [minValueFilter, setMinValueFilter] = useState<string>('')
  const [maxValueFilter, setMaxValueFilter] = useState<string>('')

  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [anchorId, setAnchorId] = useState<string | null>(null)

  const sourceName = Object.fromEntries(
    sources.map((source) => [source.id, source.name]),
  )

  // Helper to parse Brazilian currency format - lenient for partial input
  // Accepts: "1", "1.", "1,2", "1.000", "1.000,", "1.000,5", "1.000,50", "1000.50"
  // Returns cents (number) or null if not a valid number yet
  function parseAmount(input: string): number | null {
    if (!input.trim()) return null
    // Keep only digits, comma, and period
    const normalized = input.replace(/[^\d,.]/g, '')
    if (!normalized) return null

    // Find the last comma or period (decimal separator)
    const lastComma = normalized.lastIndexOf(',')
    const lastDot = normalized.lastIndexOf('.')

    let value: number
    if (lastComma > lastDot) {
      // Brazilian format: comma is decimal separator
      const integerPart = normalized.slice(0, lastComma).replace(/\./g, '')
      const decimalPart = normalized.slice(lastComma + 1)
      // Pad or truncate decimal part to 2 digits
      const decimalPadded = `${decimalPart}00`.slice(0, 2)
      value = parseFloat(`${integerPart}.${decimalPadded}`)
    } else if (lastDot > lastComma) {
      // International format: period is decimal separator
      const integerPart = normalized.slice(0, lastDot).replace(/,/g, '')
      const decimalPart = normalized.slice(lastDot + 1)
      const decimalPadded = `${decimalPart}00`.slice(0, 2)
      value = parseFloat(`${integerPart}.${decimalPadded}`)
    } else {
      // No decimal separator - treat as whole number
      value = parseFloat(normalized.replace(/[.,]/g, ''))
    }

    return Number.isNaN(value) ? null : Math.round(value * 100)
  }

  const invertedDateRange =
    dateFrom !== '' && dateTo !== '' && dateFrom > dateTo
  const hasDateFilter = dateFrom !== '' || dateTo !== ''

  function matchesFilters(movement: FinancialTransaction): boolean {
    // Description filter (case-insensitive partial match)
    if (
      descriptionFilter !== '' &&
      !movement.description
        .toLowerCase()
        .includes(descriptionFilter.toLowerCase())
    ) {
      return false
    }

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
    if (
      destinationSourceFilter !== 'all' &&
      movement.destinationSourceId !== destinationSourceFilter
    ) {
      return false
    }
    if (invertedDateRange) {
      return false
    }
    if (dateFrom !== '' && movement.date < dateFrom) {
      return false
    }
    if (dateTo !== '' && movement.date > dateTo) {
      return false
    }

    // Value filter (reactive - filters as you type)
    const amountInCents = movement.amount
    if (minValueFilter !== '') {
      const min = parseAmount(minValueFilter)
      if (min !== null && amountInCents < min) {
        return false
      }
    }
    if (maxValueFilter !== '') {
      const max = parseAmount(maxValueFilter)
      if (max !== null && amountInCents > max) {
        return false
      }
    }

    return true
  }

  const filtered = movements.filter(matchesFilters)
  const hasActiveFilters =
    typeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    destinationSourceFilter !== 'all' ||
    hasDateFilter ||
    descriptionFilter !== '' ||
    minValueFilter !== '' ||
    maxValueFilter !== ''

  function scrollToTop() {
    if (scrollerRef.current !== null) {
      scrollerRef.current.scrollTop = 0
    }
  }

  /** Any view change lands on the first page, with the list scrolled up. */
  function resetView() {
    setPage(1)
    setAnchorId(null)
    scrollToTop()
  }

  function changePage(next: number) {
    setPage(next)
    setAnchorId(null)
    scrollToTop()
  }

  /** Drops the whole selection and the Shift+Click anchor. */
  function clearSelection() {
    setSelectedIds((previous) => (previous.size === 0 ? previous : new Set()))
    setAnchorId(null)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: selectionResetKey is a reset signal from the parent after a successful batch deletion
  useEffect(() => {
    setSelectedIds((previous) => (previous.size === 0 ? previous : new Set()))
    setAnchorId(null)
  }, [selectionResetKey])

  // A refetch may remove previously selected ids: keep only live ones. The
  // same pass drops an anchor whose row is gone.
  useEffect(() => {
    const liveIds = new Set(movements.map((movement) => movement.id))
    setSelectedIds((previous) => {
      if (previous.size === 0) {
        return previous
      }
      const next = new Set(
        [...previous].filter((movementId) => liveIds.has(movementId)),
      )
      return next.size === previous.size ? previous : next
    })
    setAnchorId((previous) =>
      previous !== null && !liveIds.has(previous) ? null : previous,
    )
  }, [movements])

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

  // Derived, never stored: filtering can shrink the list below
  // the current page, and an orphan page must show the last valid one.
  const { focusMode } = useFocusMode()
  const [filtersExpanded, setFiltersExpanded] = useState(
    () => !(focusMode && isShort),
  )
  useEffect(() => {
    if (focusMode && isShort) setFiltersExpanded(false)
    else setFiltersExpanded(true)
  }, [focusMode, isShort])
  const effectivePageSize = useFocusPageSize(pageSize)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(rows, effectivePageSize)

  function filterSelect(
    field: string,
    label: string,
    value: Filter,
    onChange: (value: Filter) => void,
    options: readonly { value: string; label: string }[],
    clear?: { active: boolean; onClick: () => void; label: string },
  ) {
    const id = `${idPrefix}-${field}`
    return (
      <div>
        <label htmlFor={id} className={filterLabelClass}>
          {label}
        </label>
        <select
          id={id}
          value={value}
          onChange={(event) => {
            clearSelection()
            onChange(event.target.value)
            resetView()
          }}
          className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
        >
          <option value="all">Todos</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {clear?.active && (
          <button
            type="button"
            onClick={clear.onClick}
            className={filterClearButtonClass}
          >
            {clear.label}
          </button>
        )}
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

  const filtersTitle = 'Filtros'
  const paginationLabel = 'Paginação do Extrato'

  // Check if any filter is active (for showing "Limpar filtros")
  const hasAnyFilterActive =
    typeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    destinationSourceFilter !== 'all' ||
    hasDateFilter ||
    descriptionFilter !== '' ||
    minValueFilter !== '' ||
    maxValueFilter !== ''

  function clearFilters() {
    clearSelection()
    setTypeFilter('all')
    setSourceFilter('all')
    setCategoryFilter('all')
    setEnvelopeFilter('all')
    setDestinationSourceFilter('all')
    setDateFrom('')
    setDateTo('')
    setDescriptionFilter('')
    setMinValueFilter('')
    setMaxValueFilter('')
    resetView()
  }

  function handleDateFromChange(value: string) {
    clearSelection()
    setDateFrom(value)
    resetView()
  }

  function handleDateToChange(value: string) {
    clearSelection()
    setDateTo(value)
    resetView()
  }

  function clearPeriod() {
    clearSelection()
    setDateFrom('')
    setDateTo('')
    resetView()
  }

  function clearDescription() {
    clearSelection()
    setDescriptionFilter('')
    resetView()
  }

  function clearType() {
    clearSelection()
    setTypeFilter('all')
    resetView()
  }

  function clearSource() {
    clearSelection()
    setSourceFilter('all')
    resetView()
  }

  /** Zeroes category, envelope and destination source together. */
  function clearReference() {
    clearSelection()
    setCategoryFilter('all')
    setEnvelopeFilter('all')
    setDestinationSourceFilter('all')
    resetView()
  }

  /** Zeroes the minimum and maximum value bounds together. */
  function clearValueRange() {
    clearSelection()
    setMinValueFilter('')
    setMaxValueFilter('')
    resetView()
  }

  const hasReferenceFilter =
    categoryFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    destinationSourceFilter !== 'all'
  const hasValueRangeFilter = minValueFilter !== '' || maxValueFilter !== ''
  const activeFilterGroups = [
    hasDateFilter ? 'Período' : null,
    descriptionFilter !== '' ? 'Descrição' : null,
    typeFilter !== 'all' ? 'Tipo' : null,
    sourceFilter !== 'all' ? 'Fonte de saldo' : null,
    hasReferenceFilter ? 'Referência' : null,
    hasValueRangeFilter ? 'Faixa de Valor' : null,
  ].filter((group): group is string => group !== null)

  const selectedCount = selectedIds.size
  const selectedOnPage = pageRows.reduce(
    (count, movement) => (selectedIds.has(movement.id) ? count + 1 : count),
    0,
  )
  const allPageSelected =
    pageRows.length > 0 && selectedOnPage === pageRows.length
  const somePageSelected = selectedOnPage > 0 && !allPageSelected

  useEffect(() => {
    if (headerCheckboxRef.current !== null) {
      headerCheckboxRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected])

  function handleHeaderCheckboxChange() {
    const pageIds = pageRows.map((movement) => movement.id)
    setSelectedIds((previous) => {
      const next = new Set(previous)
      const allSelected =
        pageIds.length > 0 && pageIds.every((id) => previous.has(id))
      for (const id of pageIds) {
        if (allSelected) next.delete(id)
        else next.add(id)
      }
      return next
    })
    setAnchorId(null)
  }

  function handleRowCheckboxChange(
    event: React.ChangeEvent<HTMLInputElement>,
    movementId: string,
  ) {
    const shiftKey = (event.nativeEvent as MouseEvent).shiftKey === true
    const targetIndex = pageRows.findIndex(
      (movement) => movement.id === movementId,
    )
    const anchorIndex =
      anchorId === null
        ? -1
        : pageRows.findIndex((movement) => movement.id === anchorId)

    if (shiftKey && targetIndex !== -1 && anchorIndex !== -1) {
      const start = Math.min(anchorIndex, targetIndex)
      const end = Math.max(anchorIndex, targetIndex)
      setSelectedIds((previous) => {
        const next = new Set(previous)
        const markSelected = !previous.has(movementId)
        for (let index = start; index <= end; index += 1) {
          const id = pageRows[index]?.id
          if (id === undefined) continue
          if (markSelected) next.add(id)
          else next.delete(id)
        }
        return next
      })
      return
    }

    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(movementId)) next.delete(movementId)
      else next.add(movementId)
      return next
    })
    setAnchorId(movementId)
  }

  function handleDeleteSelected() {
    if (selectedIds.size === 0) return
    onDeleteSelected?.([...selectedIds])
  }

  const table =
    rows.length === 0 ? (
      <p className="px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
        {resolvedEmptyMessage}
      </p>
    ) : (
      <>
        <div ref={scrollerRef} className={LIST_NATURAL_CLASS}>
          <table className="min-w-full divide-y divide-slate-200 dark:divide-[#334155] text-sm">
            <thead className={TABLE_HEADER_ROW_CLASS}>
              <tr>
                <th scope="col" className="w-10 px-3 py-3 align-middle">
                  <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={handleHeaderCheckboxChange}
                    aria-label="Selecionar todas as Movimentações da página"
                    className={SELECTION_CHECKBOX_CLASS}
                  />
                </th>
                <SortableHeader
                  label="Data"
                  sortKey="date"
                  sort={sort}
                  onToggle={handleSort}
                  cellPadding="px-3"
                />
                <SortableHeader
                  label="Descrição"
                  sortKey="description"
                  sort={sort}
                  onToggle={handleSort}
                  cellPadding="px-3"
                />
                <SortableHeader
                  label="Tipo"
                  sortKey="type"
                  sort={sort}
                  onToggle={handleSort}
                  cellPadding="px-3"
                />
                <SortableHeader
                  label="Fonte de saldo"
                  sortKey="source"
                  sort={sort}
                  onToggle={handleSort}
                  cellPadding="px-2"
                  headerClassName="w-[9rem] max-w-[9rem]"
                />
                <SortableHeader
                  label={REFERENCE_COLUMN_TEXT}
                  accessibleLabel={REFERENCE_COLUMN_LABEL}
                  sortKey="reference"
                  sort={sort}
                  onToggle={handleSort}
                  cellPadding="px-2"
                  headerClassName="w-[9rem] max-w-[9rem]"
                />
                <SortableHeader
                  label="Valor"
                  sortKey="amount"
                  sort={sort}
                  onToggle={handleSort}
                  align="right"
                  cellPadding="px-3"
                />
                <SortableHeader
                  label="Saldo atual"
                  sortKey="balance"
                  sort={sort}
                  onToggle={handleSort}
                  align="right"
                  cellPadding="pl-3 pr-2"
                />
                <th
                  scope="col"
                  className={`${TABLE_HEADER_LABEL_CLASS} w-px whitespace-nowrap px-2 py-3 text-center bg-slate-50 dark:bg-[#1E293B] sm:sticky sm:right-0 sm:z-20 sm:border-l sm:border-slate-200 dark:sm:border-[#334155]`}
                >
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#334155]">
              {pageRows.map((movement) => {
                const sourceBalance = balances[movement.sourceId]
                const ref = reference(movement)
                const typeColors = movementTypeClasses(movement.type)
                const descriptionText = movementDescriptionText(
                  movement.description,
                )
                const dateLabel = formatDateLabel(movement.date)
                const sourceLabelValue = sourceLabel(movement)
                const rowContext = `${descriptionText} (${dateLabel})`

                // All movements are editable - no more archived separation
                return (
                  <tr
                    key={movement.id}
                    className={`group hover:bg-slate-50 dark:hover:bg-[#1E293B] ${typeColors.rowBg}`}
                  >
                    <td className={`w-10 px-3 ${cellPadding} align-middle`}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(movement.id)}
                        onChange={(event) =>
                          handleRowCheckboxChange(event, movement.id)
                        }
                        aria-label={`Selecionar Movimentação: ${rowContext}`}
                        className={`${SELECTION_CHECKBOX_CLASS}`}
                      />
                    </td>
                    <td
                      className={`px-3 ${cellPadding} tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                    >
                      {dateLabel}
                    </td>
                    <td
                      className={`px-3 ${cellPadding} text-slate-800 dark:text-[#E2E8F0]`}
                    >
                      <DescriptionCell
                        id={`${idPrefix}-movement-${movement.id}`}
                        text={descriptionText}
                      />
                    </td>
                    <td className={`px-3 ${cellPadding} ${typeColors.label}`}>
                      {movementTypeLabel(movement.type)}
                    </td>
                    <td
                      className={`px-3 ${cellPadding} text-slate-600 dark:text-[#E2E8F0]`}
                    >
                      <SourceCell
                        id={`${idPrefix}-movement-${movement.id}`}
                        text={sourceLabelValue}
                      />
                    </td>
                    <td
                      className={`px-3 ${cellPadding} text-slate-600 dark:text-[#E2E8F0]`}
                    >
                      {renderReferenceCell(movement.type, ref)}
                    </td>
                    <td
                      className={`min-w-[8rem] shrink-0 whitespace-nowrap px-3 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                    >
                      {formatBRL(movement.amount)}
                    </td>
                    <td
                      className={`pl-3 pr-2 ${cellPadding} whitespace-nowrap text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                    >
                      {sourceBalance !== undefined
                        ? formatBRL(sourceBalance)
                        : '—'}
                    </td>
                    <td
                      className={`w-px min-w-max shrink-0 whitespace-nowrap px-2 ${cellPadding} ${typeColors.pinnedBg} group-hover:bg-slate-50 dark:group-hover:bg-[#1E293B] dark:hover:bg-[#1E293B] sm:sticky sm:right-0 sm:z-10 sm:border-l sm:border-slate-200 dark:sm:border-[#334155]`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEdit?.(movement)}
                          aria-label={`Editar Movimentação: ${rowContext}`}
                          className="whitespace-nowrap rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete?.(movement)}
                          aria-label={`Excluir Movimentação: ${rowContext}`}
                          className="whitespace-nowrap rounded-lg border border-rose-200 dark:border-[#FB7185]/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
                        >
                          Excluir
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
          pageSize={effectivePageSize}
          onChange={changePage}
          leading={
            focusMode ? (
              <span className="font-medium text-slate-600 dark:text-[#E2E8F0]">
                Modo foco: {effectivePageSize} por página
              </span>
            ) : (
              <>
                <label
                  htmlFor={`${idPrefix}-page-size`}
                  className="font-medium text-slate-600 dark:text-[#E2E8F0]"
                >
                  Por página
                </label>
                <select
                  id={`${idPrefix}-page-size`}
                  value={pageSize}
                  onChange={(event) =>
                    changePageSize(Number(event.target.value) as PageSize)
                  }
                  className="rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-2 py-1 text-xs outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </>
            )
          }
        />
      </>
    )

  return (
    <>
      <div
        className={`border-b border-slate-200 dark:border-[#334155] px-5 ${
          isShort ? 'pt-3 pb-4' : 'pt-5 pb-6'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h4
            id={`${idPrefix}-filters-title`}
            className="text-xs font-semibold tracking-wide text-slate-500 dark:text-[#94A3B8]"
          >
            {filtersTitle}
          </h4>
          {focusMode && isShort && (
            <button
              type="button"
              aria-expanded={filtersExpanded}
              aria-controls={`${idPrefix}-filters-panel`}
              onClick={() => setFiltersExpanded((current) => !current)}
              className="rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
            >
              {filtersExpanded ? 'Ocultar filtros' : 'Mostrar filtros'}
            </button>
          )}
        </div>
        {focusMode && isShort && !filtersExpanded && hasAnyFilterActive && (
          <p className="mt-2 text-xs text-slate-600 dark:text-[#E2E8F0]">
            {activeFilterGroups.length} grupos de filtros ativos:{' '}
            {activeFilterGroups.join(', ')}
          </p>
        )}

        {hasAnyFilterActive && (
          <button
            type="button"
            onClick={clearFilters}
            className={`${isShort ? 'mt-2' : 'mt-4'} rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]`}
          >
            Limpar filtros
          </button>
        )}

        <div
          id={`${idPrefix}-filters-panel`}
          hidden={focusMode && isShort && !filtersExpanded}
        >
          <fieldset
            aria-labelledby={`${idPrefix}-filters-title`}
            className={`${isShort ? 'mt-3' : 'mt-4'} grid ${
              isShort ? 'gap-2.5' : 'gap-4'
            }`}
          >
            {/* Linha 1: Período | Descrição | Tipo */}
            <div
              className={`grid items-end ${
                isShort ? 'gap-2.5' : 'gap-4'
              } sm:grid-cols-2 lg:grid-cols-3`}
            >
              <div className="min-w-0">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor={`${idPrefix}-date-from`}
                      className={filterLabelClass}
                    >
                      Data inicial
                    </label>
                    <input
                      id={`${idPrefix}-date-from`}
                      type="date"
                      value={dateFrom}
                      max={dateTo !== '' ? dateTo : undefined}
                      aria-invalid={invertedDateRange || undefined}
                      aria-describedby={
                        invertedDateRange
                          ? `${idPrefix}-date-range-error`
                          : undefined
                      }
                      onChange={(event) =>
                        handleDateFromChange(event.target.value)
                      }
                      className={`w-full rounded-lg border dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-slate-500 dark:focus:ring-[#38BDF8] ${
                        dateFrom === ''
                          ? 'text-slate-400 dark:text-[#94A3B8]'
                          : 'text-slate-900 dark:text-[#F8FAFC]'
                      } ${
                        invertedDateRange
                          ? 'border-rose-400 dark:border-[#FB7185] focus:border-rose-500 dark:focus:border-[#FB7185]'
                          : 'border-slate-300 dark:border-[#334155] focus:border-slate-500 dark:focus:border-[#38BDF8]'
                      }`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-date-to`}
                      className={filterLabelClass}
                    >
                      Data final
                    </label>
                    <input
                      id={`${idPrefix}-date-to`}
                      type="date"
                      value={dateTo}
                      min={dateFrom !== '' ? dateFrom : undefined}
                      aria-invalid={invertedDateRange || undefined}
                      aria-describedby={
                        invertedDateRange
                          ? `${idPrefix}-date-range-error`
                          : undefined
                      }
                      onChange={(event) =>
                        handleDateToChange(event.target.value)
                      }
                      className={`w-full rounded-lg border dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-slate-500 dark:focus:ring-[#38BDF8] ${
                        dateTo === ''
                          ? 'text-slate-400 dark:text-[#94A3B8]'
                          : 'text-slate-900 dark:text-[#F8FAFC]'
                      } ${
                        invertedDateRange
                          ? 'border-rose-400 dark:border-[#FB7185] focus:border-rose-500 dark:focus:border-[#FB7185]'
                          : 'border-slate-300 dark:border-[#334155] focus:border-slate-500 dark:focus:border-[#38BDF8]'
                      }`}
                    />
                  </div>
                </div>
                {invertedDateRange && (
                  <p
                    id={`${idPrefix}-date-range-error`}
                    role="alert"
                    className="mt-2 text-xs font-medium text-rose-700 dark:text-[#FB7185]"
                  >
                    A data inicial deve ser anterior ou igual à data final.
                  </p>
                )}
                {hasDateFilter && (
                  <button
                    type="button"
                    onClick={clearPeriod}
                    className={filterClearButtonClass}
                  >
                    Limpar período
                  </button>
                )}
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-description`}
                  className={filterLabelClass}
                >
                  Descrição
                </label>
                <input
                  id={`${idPrefix}-description`}
                  type="text"
                  value={descriptionFilter}
                  onChange={(event) => {
                    setDescriptionFilter(event.target.value)
                    clearSelection()
                    resetView()
                  }}
                  placeholder="Buscar..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                />
                {descriptionFilter !== '' && (
                  <button
                    type="button"
                    onClick={clearDescription}
                    className={filterClearButtonClass}
                  >
                    Limpar descrição
                  </button>
                )}
              </div>
              {filterSelect(
                'type',
                'Tipo',
                typeFilter,
                setTypeFilter,
                [
                  { value: 'INCOME', label: 'Entrada' },
                  { value: 'EXPENSE', label: 'Saída' },
                  { value: 'TRANSFER', label: 'Transferência' },
                ],
                {
                  active: typeFilter !== 'all',
                  onClick: clearType,
                  label: 'Limpar tipo',
                },
              )}
            </div>

            {/* Linha 2: Fonte de saldo | Referência | Faixa de Valor */}
            <div
              className={`grid items-end ${
                isShort ? 'gap-2.5' : 'gap-4'
              } sm:grid-cols-2 lg:grid-cols-3`}
            >
              {filterSelect(
                'source',
                'Fonte de saldo',
                sourceFilter,
                setSourceFilter,
                sources.map((source) => ({
                  value: source.id,
                  label: source.name,
                })),
                {
                  active: sourceFilter !== 'all',
                  onClick: clearSource,
                  label: 'Limpar fonte de saldo',
                },
              )}
              <div>
                <label
                  htmlFor={`${idPrefix}-reference`}
                  className={filterLabelNoWrapClass}
                >
                  {REFERENCE_COLUMN_TEXT}
                </label>
                <select
                  id={`${idPrefix}-reference`}
                  aria-label={REFERENCE_COLUMN_LABEL}
                  value={
                    categoryFilter !== 'all'
                      ? `income:${categoryFilter}`
                      : envelopeFilter !== 'all'
                        ? `envelope:${envelopeFilter}`
                        : destinationSourceFilter !== 'all'
                          ? destinationSourceFilter
                          : 'all'
                  }
                  onChange={(event) => {
                    const value = event.target.value
                    clearSelection()
                    if (value === 'all') {
                      setCategoryFilter('all')
                      setEnvelopeFilter('all')
                      setDestinationSourceFilter('all')
                    } else if (value.startsWith('income:')) {
                      setCategoryFilter(value.slice(7))
                      setEnvelopeFilter('all')
                      setDestinationSourceFilter('all')
                    } else if (value.startsWith('envelope:')) {
                      setEnvelopeFilter(value.slice(9))
                      setCategoryFilter('all')
                      setDestinationSourceFilter('all')
                    } else {
                      // Destination source (plain ID)
                      setDestinationSourceFilter(value)
                      setCategoryFilter('all')
                      setEnvelopeFilter('all')
                    }
                    resetView()
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                >
                  <option value="all">Todos</option>
                  <optgroup label="Receitas">
                    {categories.map((category) => (
                      <option key={category.id} value={`income:${category.id}`}>
                        {category.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Envelopes">
                    {envelopes.map((envelope) => (
                      <option
                        key={envelope.id}
                        value={`envelope:${envelope.id}`}
                      >
                        {envelope.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Fontes de Destino">
                    {sources
                      .filter((s) => !s.isArchived)
                      .map((source) => (
                        <option key={source.id} value={source.id}>
                          {source.name}
                        </option>
                      ))}
                  </optgroup>
                </select>
                {hasReferenceFilter && (
                  <button
                    type="button"
                    onClick={clearReference}
                    className={filterClearButtonClass}
                  >
                    Limpar referência
                  </button>
                )}
              </div>
              <div className="min-w-0">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor={`${idPrefix}-min-value`}
                      className={filterLabelClass}
                    >
                      Valor mínimo
                    </label>
                    <input
                      id={`${idPrefix}-min-value`}
                      type="text"
                      value={minValueFilter}
                      onChange={(event) => {
                        setMinValueFilter(event.target.value)
                        clearSelection()
                        resetView()
                      }}
                      placeholder="Mín."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-max-value`}
                      className={filterLabelClass}
                    >
                      Valor máximo
                    </label>
                    <input
                      id={`${idPrefix}-max-value`}
                      type="text"
                      value={maxValueFilter}
                      onChange={(event) => {
                        setMaxValueFilter(event.target.value)
                        clearSelection()
                        resetView()
                      }}
                      placeholder="Máx."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-1.5 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                    />
                  </div>
                </div>
                {hasValueRangeFilter && (
                  <button
                    type="button"
                    onClick={clearValueRange}
                    className={filterClearButtonClass}
                  >
                    Limpar faixa de valor
                  </button>
                )}
              </div>
            </div>
          </fieldset>
        </div>
      </div>

      {selectedCount > 0 && (
        <section
          aria-label="Seleção de Movimentações"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] px-5 py-3"
        >
          <p className="text-sm font-medium text-slate-700 dark:text-[#E2E8F0]">
            {selectedCount}{' '}
            {selectedCount === 1 ? 'selecionada' : 'selecionadas'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="rounded-lg border border-rose-200 dark:border-[#FB7185]/40 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
            >
              Excluir selecionadas
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
            >
              Limpar seleção
            </button>
          </div>
        </section>
      )}

      <section aria-label="Movimentações">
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
