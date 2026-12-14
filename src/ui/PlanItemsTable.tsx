import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import { isExcedente } from '../core/plan'
import type { PlannedItem } from '../domain/plan'
import { listHeightClass } from './listHeight'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { signToneClass } from './signTone'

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
  mode: 'active' | 'archived'
  emptyMessage: string
  archivedLabel?: string
  onEdit?: (item: PlannedItem) => void
  onArchive?: (item: PlannedItem) => void
  onUnarchive?: (item: PlannedItem) => void
  onDelete?: (item: PlannedItem) => void
}

function progressWidth(share: number | null | undefined): string {
  return `${Math.min(Math.max(share ?? 0, 0), 1) * 100}%`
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
  mode,
  emptyMessage,
  archivedLabel = 'Arquivado',
  onEdit,
  onArchive,
  onUnarchive,
  onDelete,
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

  if (rows.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">{emptyMessage}</p>
  }

  return (
    <>
      <SortResetBar
        label={activeLabel}
        direction={sort?.direction ?? null}
        onReset={resetSort}
      />
      <div
        className={`${listHeightClass(sortedRows.length)} overflow-y-auto overflow-x-auto`}
      >
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortableHeader
                label="Item"
                sortKey="item"
                sort={sort}
                onToggle={toggleSort}
              />
              <SortableHeader
                label="Valor Previsto"
                sortKey="planned"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label="Participação"
                sortKey="share"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Gasto' : 'Realizado'}
                sortKey="realized"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label="Ocasiões"
                sortKey="occasions"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Consumo' : '% do previsto'}
                sortKey="progress"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <th scope="col" className="px-5 py-3 text-left font-semibold">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedRows.map((row) => {
              const { item } = row

              return (
                <tr
                  key={item.id}
                  className={mode === 'archived' ? 'bg-slate-50/60' : undefined}
                >
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900">
                        {item.name}
                      </span>
                      {mode === 'archived' && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {archivedLabel}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {formatBRL(item.plannedAmount)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                    {mode === 'archived' ? '—' : formatPercent(row.share)}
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
                      {mode === 'active' ? (
                        <>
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
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onUnarchive?.(item)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Desarquivar
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete?.(item)}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            Excluir permanentemente
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function EnvelopeConsumption({ row }: { row: PlanTableRow }) {
  const remaining = row.remaining ?? 0
  const overBudget = row.overBudget ?? 0
  const isUntouched = overBudget === 0 && row.realized === 0 && remaining === 0
  const isEstouro = overBudget > 0

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <span className={`font-medium ${signToneClass(remaining)}`}>
          {formatBRL(remaining)}
        </span>
        {isEstouro && (
          <span className="inline-flex items-center rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-700">
            Estouro
          </span>
        )}
      </div>
      <div
        className="ml-auto h-1.5 w-24 overflow-hidden rounded-full bg-slate-200"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full ${
            overBudget > 0 ? 'bg-rose-500' : 'bg-emerald-500'
          }`}
          style={{ width: progressWidth(row.consumedShare) }}
        />
      </div>
      <p
        className={`text-xs ${
          overBudget > 0
            ? 'font-medium text-rose-600'
            : isUntouched
              ? 'text-slate-500'
              : 'text-emerald-600'
        }`}
      >
        {row.consumedShare === null || row.consumedShare === undefined
          ? 'Sem teto'
          : `${formatPercent(row.consumedShare)} consumido`}
        {overBudget > 0 ? ` · Estouro de ${formatBRL(overBudget)}` : ''}
      </p>
    </div>
  )
}

function IncomeRealizedShare({ row }: { row: PlanTableRow }) {
  const realizedShare = row.realizedShare

  if (realizedShare === null || realizedShare === undefined) {
    return <span className="text-slate-500">—</span>
  }

  const centsRealized = row.realized
  const centsPlanned = row.item.plannedAmount
  const isExcedenteRow = isExcedente(centsPlanned, centsRealized)
  const abaixoThreshold =
    realizedShare !== null && realizedShare !== undefined && realizedShare < 1

  return (
    <span
      className={`font-medium ${
        isExcedenteRow
          ? 'text-emerald-600'
          : abaixoThreshold
            ? 'text-rose-600'
            : 'text-slate-600'
      }`}
    >
      {formatPercent(realizedShare)}
      {isExcedenteRow && <span className="ml-1 text-xs">(Excedente)</span>}
      {abaixoThreshold && <span className="ml-1 text-xs">(Abaixo)</span>}
    </span>
  )
}
