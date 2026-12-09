import type { PlannedAmountInput } from '../application/plan-service'
import type { PlannedLine } from '../core/plan'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import type { PlannedItem } from '../domain/plan'
import { PlanItemEditRow } from './PlanItemEditRow'

interface PlanItemsTableProps {
  lines: PlannedLine<PlannedItem>[]
  mode: 'active' | 'archived'
  realizedLabel: string
  emptyMessage: string
  archivedLabel?: string
  editingId?: string | null
  onEdit?: (item: PlannedItem) => void
  onSave?: (itemId: string, input: PlannedAmountInput) => Promise<void>
  onCancelEdit?: () => void
  onArchive?: (item: PlannedItem) => void
  onUnarchive?: (item: PlannedItem) => void
}

export function PlanItemsTable({
  lines,
  mode,
  realizedLabel,
  emptyMessage,
  archivedLabel = 'Arquivado',
  editingId = null,
  onEdit,
  onSave,
  onCancelEdit,
  onArchive,
  onUnarchive,
}: PlanItemsTableProps) {
  if (lines.length === 0) {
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
              {realizedLabel}
            </th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map(({ item, share }) => {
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
                  {mode === 'archived' ? '—' : formatPercent(share)}
                </td>
                <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                  {mode === 'archived' ? '—' : formatBRL(0)}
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
