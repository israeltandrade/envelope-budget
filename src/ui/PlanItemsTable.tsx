import type { PlannedAmountInput } from '../application/plan-service'
import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import type { PlannedItem } from '../domain/plan'
import { PlanItemEditRow } from './PlanItemEditRow'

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
  editingId?: string | null
  onEdit?: (item: PlannedItem) => void
  onSave?: (itemId: string, input: PlannedAmountInput) => Promise<void>
  onCancelEdit?: () => void
  onArchive?: (item: PlannedItem) => void
  onUnarchive?: (item: PlannedItem) => void
}

function remainingClass(remaining: Cents): string {
  if (remaining < 0) {
    return 'text-rose-600'
  }
  if (remaining > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-600'
}

function progressWidth(share: number | null | undefined): string {
  return `${Math.min(Math.max(share ?? 0, 0), 1) * 100}%`
}

export function PlanItemsTable({
  rows,
  variant,
  mode,
  emptyMessage,
  archivedLabel = 'Arquivado',
  editingId = null,
  onEdit,
  onSave,
  onCancelEdit,
  onArchive,
  onUnarchive,
}: PlanItemsTableProps) {
  if (rows.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">{emptyMessage}</p>
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-5 py-3 font-semibold">
              Item
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              Valor Previsto
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              Participação
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              {variant === 'envelope' ? 'Gasto' : 'Realizado'}
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              Ocasiões
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              {variant === 'envelope' ? 'Consumo' : '% do previsto'}
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => {
            const { item } = row

            if (
              mode === 'active' &&
              editingId === item.id &&
              onSave !== undefined &&
              onCancelEdit !== undefined
            ) {
              return (
                <PlanItemEditRow
                  key={item.id}
                  item={item}
                  onSave={(input) => onSave(item.id, input)}
                  onCancel={onCancelEdit}
                />
              )
            }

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
                    <span className="text-slate-600">
                      {row.realizedShare === null ||
                      row.realizedShare === undefined
                        ? '—'
                        : formatPercent(row.realizedShare)}
                    </span>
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
                      <button
                        type="button"
                        onClick={() => onUnarchive?.(item)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        Desarquivar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function EnvelopeConsumption({ row }: { row: PlanTableRow }) {
  const remaining = row.remaining ?? 0
  const overBudget = row.overBudget ?? 0
  const isUntouched = overBudget === 0 && row.realized === 0 && remaining === 0

  return (
    <div className="space-y-1">
      <span className={`font-medium ${remainingClass(remaining)}`}>
        {formatBRL(remaining)}
      </span>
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
