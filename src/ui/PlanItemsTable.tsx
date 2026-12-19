import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import type { PlannedItem } from '../domain/plan'
import { LIST_NATURAL_CLASS } from './listNatural'
import { TABLE_ACTIONS_HEAD_CLASS, TABLE_HEADER_ROW_CLASS } from './tableStyles'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { ProgressBar } from './ProgressBar'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { signToneClass } from './signTone'
import { usePagedRows } from './usePagedRows'

export type PlanVariant = 'income' | 'envelope'

/** Normalized row so the table can render either planned-item kind. */
export interface PlanTableRow {
  item: PlannedItem
  share: number
  realized: Cents
  occasions: number
  /** Envelopes only: planned minus spent. */
  remaining?: Cents
  /** Envelopes only: spent over planned, or null when planned is zero. */
  consumedShare?: number | null
  /** Envelopes only: amount spent beyond the ceiling. */
  overBudget?: Cents
  /** Income only: realized over planned, or null when planned is zero. */
  realizedShare?: number | null
}

interface PlanItemsTableProps {
  rows: readonly PlanTableRow[]
  variant: PlanVariant
  emptyMessage: string
  onEdit?: (item: PlannedItem) => void
  onArchive?: (item: PlannedItem) => void
}

type PlanSortKey =
  'item' | 'planned' | 'share' | 'realized' | 'occasions' | 'progress'

const PLAN_COMPARATORS: Comparators<PlanTableRow, PlanSortKey> = {
  item: (a, b) => a.item.name.localeCompare(b.item.name, 'pt-BR'),
  planned: (a, b) => a.item.plannedAmount - b.item.plannedAmount,
  share: (a, b) => a.share - b.share,
  realized: (a, b) => a.realized - b.realized,
  occasions: (a, b) => a.occasions - b.occasions,
  progress: (a, b) =>
    (a.consumedShare ?? a.realizedShare ?? 0) -
    (b.consumedShare ?? b.realizedShare ?? 0),
}

export function PlanItemsTable({
  rows,
  variant,
  emptyMessage,
  onEdit,
  onArchive,
}: PlanItemsTableProps) {
  const {
    rows: sortedRows,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(rows, PLAN_COMPARATORS, {
    item: 'Item',
    planned: 'Valor Previsto',
    share: 'Participação',
    realized: variant === 'envelope' ? 'Gasto' : 'Realizado',
    occasions: 'Ocasiões',
    progress: variant === 'envelope' ? 'Consumo' : '% do previsto',
  })

  // Fixed pages of ten; a sort change restarts at the first page.
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedRows, PLAN_PAGE_SIZE)

  function handleSort(key: PlanSortKey) {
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
                label="Item"
                sortKey="item"
                sort={sort}
                onToggle={handleSort}
              />
              <SortableHeader
                label="Valor Previsto"
                sortKey="planned"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label="Participação"
                sortKey="share"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Gasto' : 'Realizado'}
                sortKey="realized"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label="Ocasiões"
                sortKey="occasions"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Consumo' : '% do previsto'}
                sortKey="progress"
                sort={sort}
                onToggle={handleSort}
                align="right"
              />
              <th scope="col" className={TABLE_ACTIONS_HEAD_CLASS}>
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => {
              const { item } = row

              return (
                <tr key={item.id}>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-900">
                      {item.name}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(item.plannedAmount)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatPercent(row.share)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(row.realized)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {row.occasions}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    {variant === 'envelope' ? (
                      row.consumedShare === null ||
                      row.consumedShare === undefined ? (
                        row.realized === 0 ? (
                          <span className="text-xs text-slate-500">
                            Sem teto
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <div className="text-sm font-medium text-rose-600">
                              Acima em{' '}
                              {formatBRL(row.overBudget ?? row.realized)}
                            </div>
                            <ProgressBar
                              planned={item.plannedAmount}
                              realized={row.realized}
                              kind="consumption"
                              className="ml-auto w-32"
                            />
                          </div>
                        )
                      ) : (
                        <div className="space-y-1">
                          {row.overBudget !== undefined &&
                          row.overBudget > 0 ? (
                            <div className="text-sm font-medium text-rose-600">
                              Acima em {formatBRL(row.overBudget)}
                            </div>
                          ) : (
                            <div
                              className={`text-sm font-medium ${signToneClass(row.remaining ?? 0)}`}
                            >
                              {formatBRL(row.remaining ?? 0)}
                            </div>
                          )}
                          <ProgressBar
                            planned={item.plannedAmount}
                            realized={row.realized}
                            kind="consumption"
                            className="ml-auto w-32"
                          />
                        </div>
                      )
                    ) : row.realizedShare === null ||
                      row.realizedShare === undefined ? (
                      row.realized === 0 ? (
                        <span className="text-slate-500">—</span>
                      ) : (
                        <ProgressBar
                          planned={item.plannedAmount}
                          realized={row.realized}
                          kind="realized"
                          className="ml-auto w-32"
                        />
                      )
                    ) : (
                      <ProgressBar
                        planned={item.plannedAmount}
                        realized={row.realized}
                        kind="realized"
                        className="ml-auto w-32"
                      />
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(item)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive?.(item)}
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

      <Pagination
        label={`Paginação da lista de ${variant === 'envelope' ? 'Envelopes' : 'Receitas'}`}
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
