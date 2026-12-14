import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { LIST_NATURAL_CLASS } from './listNatural'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { usePagedRows } from './usePagedRows'

interface BalanceSourcesTableProps {
  summaries: BalanceSourceSummary[]
  onEdit?: (source: BalanceSource) => void
  onArchive?: (source: BalanceSource) => void
}

type SourceSortKey = 'name' | 'initial' | 'minimum' | 'current' | 'distance'

const SOURCE_COMPARATORS: Comparators<BalanceSourceSummary, SourceSortKey> = {
  name: (a, b) => a.source.name.localeCompare(b.source.name, 'pt-BR'),
  initial: (a, b) => a.source.initialBalance - b.source.initialBalance,
  minimum: (a, b) => a.source.minimumBalance - b.source.minimumBalance,
  current: (a, b) => a.currentBalance - b.currentBalance,
  distance: (a, b) => a.distanceToMinimum - b.distanceToMinimum,
}

const SOURCE_LABELS: Record<SourceSortKey, string> = {
  name: 'Fonte',
  initial: 'Saldo inicial',
  minimum: 'Saldo mínimo',
  current: 'Saldo atual',
  distance: 'Distância ao mínimo',
}

export function BalanceSourcesTable({
  summaries,
  onEdit,
  onArchive,
}: BalanceSourcesTableProps) {
  const {
    rows: sortedSummaries,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(summaries, SOURCE_COMPARATORS, SOURCE_LABELS)

  // Fixed pages of ten; a sort change restarts at the first page.
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedSummaries, PLAN_PAGE_SIZE)

  function handleSort(key: SourceSortKey) {
    toggleSort(key)
    setPage(1)
  }

  function handleResetSort() {
    resetSort()
    setPage(1)
  }

  if (summaries.length === 0) {
    return null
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
          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortableHeader
                label="Fonte"
                sortKey="name"
                sort={sort}
                onToggle={handleSort}
              />
              <SortableHeader
                label="Saldo inicial"
                sortKey="initial"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label="Saldo mínimo"
                sortKey="minimum"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label="Saldo atual"
                sortKey="current"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label="Distância ao mínimo"
                sortKey="distance"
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
            {pageRows.map(
              ({ source, currentBalance, distanceToMinimum }) => (
                <tr key={source.id}>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-900">
                      {source.name}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(source.initialBalance)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(source.minimumBalance)}
                  </td>
                  <td
                    className={`px-5 py-4 text-right tabular-nums ${
                      currentBalance < 0
                        ? 'font-semibold text-rose-600'
                        : 'text-slate-600'
                    }`}
                  >
                    {formatBRL(currentBalance)}
                    {currentBalance < 0 && (
                      <span className="ml-2 text-xs font-medium text-rose-600">
                        negativo
                      </span>
                    )}
                  </td>
                  <td
                    className={`px-5 py-4 text-right tabular-nums ${
                      distanceToMinimum < 0
                        ? 'font-semibold text-rose-600'
                        : 'text-slate-600'
                    }`}
                  >
                    {formatBRL(distanceToMinimum)}
                    {distanceToMinimum < 0 && (
                      <span className="ml-2 text-xs font-medium text-rose-600">
                        abaixo do mínimo
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(source)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive?.(source)}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                      >
                        Arquivar
                      </button>
                    </div>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        label="Paginação da lista de Fontes de Saldo"
        page={currentPage}
        totalPages={totalPages}
        totalRows={sortedSummaries.length}
        pageStart={pageStart}
        pageSize={PLAN_PAGE_SIZE}
        onChange={setPage}
      />
    </>
  )
}
