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
    item: variant === 'income' ? 'Receita' : 'Envelope',
    planned: 'Valor previsto',
    share: 'Participação',
    realized: variant === 'envelope' ? 'Gasto' : 'Realizado',
    occasions: 'Movimentações',
    progress: '% do previsto',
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
        <table className="min-w-full divide-y divide-slate-200 text-sm sm:w-full">
          <colgroup>
            <col className="sm:w-[22%]" />
            <col className="sm:w-[13%]" />
            <col className="sm:w-[12%]" />
            <col className="sm:w-[15%]" />
            <col className="sm:w-[11%]" />
            <col className="sm:w-[15%]" />
            <col />
          </colgroup>
          <thead className={TABLE_HEADER_ROW_CLASS}>
            <tr>
              <SortableHeader
                label={variant === 'income' ? 'Receita' : 'Envelope'}
                sortKey="item"
                sort={sort}
                onToggle={handleSort}
                cellPadding="px-4"
                headerClassName="min-w-[12rem]"
              />
              <SortableHeader
                label="Valor previsto"
                sortKey="planned"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Participação"
                sortKey="share"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Gasto' : 'Realizado'}
                sortKey="realized"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Movimentações"
                sortKey="occasions"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="% do previsto"
                sortKey="progress"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="pl-4 pr-3"
                headerClassName="whitespace-nowrap"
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
            {pageRows.map((row) => {
              const { item } = row

              return (
                <tr key={item.id}>
                  <td className="min-w-[12rem] px-4 py-4">
                    <span className="font-medium text-slate-900">
                      {item.name}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(item.plannedAmount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-slate-600">
                    {formatPercent(row.share)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(row.realized)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-slate-600">
                    {row.occasions}
                  </td>
                  <td className="whitespace-nowrap py-4 pl-4 pr-3 text-right tabular-nums">
                    {variant === 'envelope' ? (
                      row.consumedShare === null ||
                      row.consumedShare === undefined ? (
                        row.realized === 0 ? (
                          <span className="text-xs text-slate-500">
                            Sem teto
                          </span>
                        ) : (
                          <ProgressBar
                            planned={item.plannedAmount}
                            realized={row.realized}
                            kind="consumption"
                            className="ml-auto w-32"
                          />
                        )
                      ) : (
                        <ProgressBar
                          planned={item.plannedAmount}
                          realized={row.realized}
                          kind="consumption"
                          className="ml-auto w-32"
                        />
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
                  <td className="w-px min-w-max shrink-0 whitespace-nowrap border-l border-slate-200 bg-white px-2 py-4 sm:sticky sm:right-0 sm:z-10">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(item)}
                        className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive?.(item)}
                        className="whitespace-nowrap rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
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
