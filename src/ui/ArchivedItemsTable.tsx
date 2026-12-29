import { LIST_NATURAL_CLASS } from './listNatural'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { ReferencePill } from './ReferencePill'
import { referenceKindRank, type ReferenceKind } from './referenceKind'
import { TABLE_ACTIONS_HEAD_CLASS, TABLE_HEADER_ROW_CLASS } from './tableStyles'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useViewportProfile } from './useViewportProfile'
import { useRowSelection } from './useRowSelection'
import type { PurgeTarget } from '../application/ports'

const SELECTION_CHECKBOX_CLASS =
  'h-4 w-4 block mx-auto cursor-pointer rounded border-slate-300 dark:border-[#94A3B8] accent-slate-900 dark:accent-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'
const SELECTION_CELL_HEAD_CLASS = 'w-10 px-3 py-3 align-middle'
const SELECTION_CELL_CLASS = 'w-10 px-3 py-4 align-middle'

/** One archived item of any kind, ready for the unified list. */
export interface ArchivedItemRow {
  kind: ReferenceKind
  id: string
  name: string
  /**
   * Active Movimentações vinculadas, in any Período — the history at risk
   * if the item is permanently deleted (GLOSSARY: Movimentações vinculadas).
   */
  movementCount: number
  onUnarchive: () => void
  onDelete: () => void
}

/** Re-export for PlanPage to use ArchiveItemRow type. */
export type ArchiveItemRow = ArchivedItemRow

/**
 * The purge target of an archived row, derived from its FNT/REC/ENV kind.
 */
export function rowPurgeTarget(row: ArchivedItemRow): PurgeTarget {
  switch (row.kind) {
    case 'FNT':
      return { kind: 'balanceSource', id: row.id }
    case 'REC':
      return { kind: 'incomeCategory', id: row.id }
    case 'ENV':
      return { kind: 'expenseEnvelope', id: row.id }
  }
}

interface ArchivedItemsTableProps {
  rows: readonly ArchivedItemRow[]
  emptyMessage: string
  /** Batch unarchive of the selected rows on the current page. */
  onUnarchiveSelected?: (rows: readonly ArchivedItemRow[]) => void
  /** Batch deletion of the selected items (page-level targets). */
  onDeleteSelected?: (targets: readonly PurgeTarget[]) => void
  /** Incrementado após ação em lote para limpar a seleção. */
  selectionResetKey?: number
}

type ArchivedSortKey = 'kind' | 'name' | 'movements'

const ARCHIVED_COMPARATORS: Comparators<ArchivedItemRow, ArchivedSortKey> = {
  kind: (a, b) =>
    referenceKindRank(a.kind) - referenceKindRank(b.kind) ||
    a.name.localeCompare(b.name, 'pt-BR'),
  name: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
  movements: (a, b) => a.movementCount - b.movementCount,
}

const ARCHIVED_LABELS: Record<ArchivedSortKey, string> = {
  kind: 'FNT/REC/ENV',
  name: 'Item',
  movements: 'Movimentações',
}

/**
 * The single "Itens arquivados" list: Fontes de Saldo, Receitas and
 * Envelopes together, identified by the FNT/REC/ENV pill, without the
 * per-kind subgroups. Default order is FNT → REC → ENV, then name.
 */
export function ArchivedItemsTable({
  rows,
  emptyMessage,
  onUnarchiveSelected,
  onDeleteSelected,
  selectionResetKey,
}: ArchivedItemsTableProps) {
  const { isShort } = useViewportProfile()
  const cellPadding = isShort ? 'py-2.5' : 'py-4'
  // The default order (no active sort) is the canonical FNT/REC/ENV one.
  const defaultSorted = [...rows].sort(ARCHIVED_COMPARATORS.kind)

  const {
    rows: sortedRows,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(defaultSorted, ARCHIVED_COMPARATORS, ARCHIVED_LABELS)

  const pageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedRows, pageSize)

  function handleSort(key: ArchivedSortKey) {
    toggleSort(key)
    setPage(1)
  }

  function handleResetSort() {
    resetSort()
    setPage(1)
  }

  // Row selection across pages, following the same pattern as MovementList
  // (Extrato). The header checkbox reflects only the current page.
  const rowSelection = useRowSelection({
    rows: sortedRows,
    pageRows,
    getId: (row) => row.id,
    selectionResetKey,
  })

  const selectedIdsSet = rowSelection.selectedIds
  const selectedPageRows = pageRows.filter((row) => selectedIdsSet.has(row.id))
  const selectedPageTargets = selectedPageRows.map(rowPurgeTarget)

  if (rows.length === 0) {
    return (
      <p className="px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
        {emptyMessage}
      </p>
    )
  }

  return (
    <>
      <SortResetBar
        label={activeLabel}
        direction={sort?.direction ?? null}
        onReset={handleResetSort}
      />
      {rowSelection.selectedCount > 0 && (
        <section
          aria-label="Seleção de itens arquivados"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] px-5 py-3"
        >
          <p className="text-sm font-medium text-slate-700 dark:text-[#E2E8F0]">
            {rowSelection.selectedCount}{' '}
            {rowSelection.selectedCount === 1
              ? 'item selecionado'
              : 'itens selecionados'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={onUnarchiveSelected === undefined}
              onClick={() => onUnarchiveSelected?.(selectedPageRows)}
              className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Desarquivar selecionados
            </button>
            <button
              type="button"
              disabled={onDeleteSelected === undefined}
              onClick={() => onDeleteSelected?.(selectedPageTargets)}
              className="rounded-lg border border-rose-200 dark:border-[#FB7185]/40 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Excluir selecionados
            </button>
            <button
              type="button"
              onClick={rowSelection.clearSelection}
              className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
            >
              Limpar seleção
            </button>
          </div>
        </section>
      )}
      <div className={LIST_NATURAL_CLASS}>
        <table className="min-w-full divide-y divide-slate-200 dark:divide-[#334155] text-sm">
          <colgroup>
            <col className="w-10" />
            <col />
            <col />
            <col />
            <col />
          </colgroup>
          <thead className={TABLE_HEADER_ROW_CLASS}>
            <tr>
              <th scope="col" className={SELECTION_CELL_HEAD_CLASS}>
                <input
                  type="checkbox"
                  ref={rowSelection.headerCheckboxRef}
                  checked={rowSelection.allPageSelected}
                  onChange={rowSelection.handleHeaderCheckboxChange}
                  className={SELECTION_CHECKBOX_CLASS}
                  aria-label={
                    rowSelection.allPageSelected
                      ? 'Deselect all on this page'
                      : 'Select all on this page'
                  }
                />
              </th>
              <SortableHeader
                label="FNT/REC/ENV"
                sortKey="kind"
                sort={sort}
                onToggle={handleSort}
              />
              <SortableHeader
                label="Item"
                sortKey="name"
                sort={sort}
                onToggle={handleSort}
              />
              <SortableHeader
                label="Movimentações"
                sortKey="movements"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <th
                scope="col"
                className={`${TABLE_ACTIONS_HEAD_CLASS} border-l border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] sm:sticky sm:right-0 sm:z-20`}
              >
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#334155]">
            {pageRows.map((row) => (
              <tr key={row.id}>
                <td
                  className={
                    isShort
                      ? 'w-10 px-3 py-2.5 align-middle'
                      : SELECTION_CELL_CLASS
                  }
                >
                  <input
                    type="checkbox"
                    checked={selectedIdsSet.has(row.id)}
                    onChange={() => rowSelection.toggleSelection(row.id)}
                    className={SELECTION_CHECKBOX_CLASS}
                    aria-label={`Selecionar ${row.name}`}
                  />
                </td>
                <td className={`px-5 ${cellPadding}`}>
                  <ReferencePill kind={row.kind} />
                </td>
                <td
                  className={`px-5 ${cellPadding} font-medium text-slate-900 dark:text-[#F8FAFC]`}
                >
                  {row.name}
                </td>
                <td
                  className={`px-5 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                >
                  {row.movementCount}
                </td>
                <td
                  className={`w-px min-w-max shrink-0 whitespace-nowrap border-l border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-2 ${cellPadding} sm:sticky sm:right-0 sm:z-10`}
                >
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={row.onUnarchive}
                      aria-label={`Desarquivar ${row.name}`}
                      className="whitespace-nowrap rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                    >
                      Desarquivar
                    </button>
                    <button
                      type="button"
                      onClick={row.onDelete}
                      aria-label={`Excluir ${row.name}`}
                      className="whitespace-nowrap rounded-lg border border-rose-200 dark:border-[#FB7185]/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10"
                    >
                      Excluir
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination
        label="Paginação dos itens arquivados"
        page={currentPage}
        totalPages={totalPages}
        totalRows={sortedRows.length}
        pageStart={pageStart}
        pageSize={pageSize}
        onChange={setPage}
      />
    </>
  )
}
