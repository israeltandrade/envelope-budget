import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import type { PlannedItem } from '../domain/plan'
import { LIST_NATURAL_CLASS } from './listNatural'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { progressTone } from './progressTone'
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

function progressWidth(pct: number): string {
  return `${Math.min(Math.max(pct, 0), 100)}%`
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
          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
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
              <th scope="col" className="px-5 py-3 text-left font-semibold">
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
                      <EnvelopeConsumption row={row} />
                    ) : (
                      <IncomeRealizedShare row={row} />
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

function ProgressMeter({
  pct,
  displayPct,
  tone,
}: {
  pct: number
  displayPct: string
  tone: ReturnType<typeof progressTone>
}) {
  return (
    <div className="ml-auto grid w-32 grid-cols-[1fr_auto] items-center gap-2 text-xs">
      <span className="h-1.5 overflow-hidden rounded-full bg-slate-200">
        <span
          aria-hidden="true"
          className={`block h-full rounded-full ${tone.bar}`}
          style={{ width: progressWidth(pct) }}
        />
      </span>
      <span className={`tabular-nums whitespace-nowrap ${tone.text}`}>
        {displayPct}
      </span>
    </div>
  )
}

function EnvelopeConsumption({ row }: { row: PlanTableRow }) {
  const remaining = row.remaining ?? 0
  const overBudget = row.overBudget ?? 0
  const consumedShare = row.consumedShare

  // No planned ceiling: zero spending is discreet; spending without a ceiling is an Estouro.
  if (consumedShare === null || consumedShare === undefined) {
    if (row.realized === 0) {
      return <span className="text-xs text-slate-500">Sem teto</span>
    }
    return (
      <div className="space-y-1">
        <div className="text-sm font-medium text-rose-600">
          Acima em {formatBRL(overBudget)}
        </div>
        <ProgressMeter
          pct={100}
          displayPct="100,0%+"
          tone={progressTone(100, 'envelope', true)}
        />
      </div>
    )
  }

  const pct = consumedShare * 100
  const isOver = overBudget > 0

  return (
    <div className="space-y-1">
      {isOver ? (
        <div className="text-sm font-medium text-rose-600">
          Acima em {formatBRL(overBudget)}
        </div>
      ) : (
        <div className={`text-sm font-medium ${signToneClass(remaining)}`}>
          {formatBRL(remaining)}
        </div>
      )}
      <ProgressMeter
        pct={pct}
        displayPct={formatPercent(consumedShare)}
        tone={progressTone(pct, 'envelope', isOver)}
      />
    </div>
  )
}

function IncomeRealizedShare({ row }: { row: PlanTableRow }) {
  const realizedShare = row.realizedShare

  if (realizedShare === null || realizedShare === undefined) {
    if (row.realized === 0) {
      return <span className="text-slate-500">—</span>
    }
    return (
      <ProgressMeter
        pct={100}
        displayPct="100,0%+"
        tone={progressTone(100, 'income', true)}
      />
    )
  }

  const pct = realizedShare * 100
  return (
    <ProgressMeter
      pct={pct}
      displayPct={formatPercent(realizedShare)}
      tone={progressTone(pct, 'income')}
    />
  )
}
