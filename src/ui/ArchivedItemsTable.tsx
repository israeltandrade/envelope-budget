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
import { usePagedRows } from './usePagedRows'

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

interface ArchivedItemsTableProps {
  rows: readonly ArchivedItemRow[]
  emptyMessage: string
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
}: ArchivedItemsTableProps) {
  // The default order (no active sort) is the canonical FNT/REC/ENV one.
  const defaultSorted = [...rows].sort(ARCHIVED_COMPARATORS.kind)

  const {
    rows: sortedRows,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(defaultSorted, ARCHIVED_COMPARATORS, ARCHIVED_LABELS)

  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedRows, PLAN_PAGE_SIZE)

  function handleSort(key: ArchivedSortKey) {
    toggleSort(key)
    setPage(1)
  }

  function handleResetSort() {
    resetSort()
    setPage(1)
  }

  if (rows.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">{emptyMessage}</p>
  }

  return (
    <>
      <SortResetBar
        label={activeLabel}
        direction={sort?.direction ?? null}
        onReset={handleResetSort}
      />
      <div className={LIST_NATURAL_CLASS}>
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className={TABLE_HEADER_ROW_CLASS}>
            <tr>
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
                className={`${TABLE_ACTIONS_HEAD_CLASS} border-l border-slate-200 bg-slate-50 sm:sticky sm:right-0 sm:z-20`}
              >
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => (
              <tr key={row.id}>
                <td className="px-5 py-4">
                  <ReferencePill kind={row.kind} />
                </td>
                <td className="px-5 py-4 font-medium text-slate-900">
                  {row.name}
                </td>
                <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                  {row.movementCount}
                </td>
                <td className="w-px min-w-max shrink-0 whitespace-nowrap border-l border-slate-200 bg-white px-2 py-4 sm:sticky sm:right-0 sm:z-10">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={row.onUnarchive}
                      aria-label={`Desarquivar ${row.name}`}
                      className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                    >
                      Desarquivar
                    </button>
                    <button
                      type="button"
                      onClick={row.onDelete}
                      aria-label={`Excluir ${row.name}`}
                      className="whitespace-nowrap rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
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
        pageSize={PLAN_PAGE_SIZE}
        onChange={setPage}
      />
    </>
  )
}
