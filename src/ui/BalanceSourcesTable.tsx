import type { BalanceSourceInput } from '../application/balance-sources-service'
import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { BalanceSourceEditRow } from './BalanceSourceEditRow'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'

interface BalanceSourcesTableProps {
  summaries: BalanceSourceSummary[]
  mode: 'active' | 'archived'
  editingId?: string | null
  onEdit?: (source: BalanceSource) => void
  onSave?: (sourceId: string, input: BalanceSourceInput) => Promise<void>
  onCancelEdit?: () => void
  onArchive?: (source: BalanceSource) => void
  onUnarchive?: (source: BalanceSource) => void
  onDelete?: (source: BalanceSource) => void
}

function distanceClass(distance: number): string {
  if (distance < 0) {
    return 'text-rose-600'
  }
  if (distance > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-500'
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
  mode,
  editingId = null,
  onEdit,
  onSave,
  onCancelEdit,
  onArchive,
  onUnarchive,
  onDelete,
}: BalanceSourcesTableProps) {
  const {
    rows: sortedSummaries,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(summaries, SOURCE_COMPARATORS, SOURCE_LABELS)

  return (
    <>
      <SortResetBar
        label={activeLabel}
        direction={sort?.direction ?? null}
        onReset={resetSort}
      />
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortableHeader
                label="Fonte"
                sortKey="name"
                sort={sort}
                onToggle={toggleSort}
              />
              <SortableHeader
                label="Saldo inicial"
                sortKey="initial"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label="Saldo mínimo"
                sortKey="minimum"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label="Saldo atual"
                sortKey="current"
                sort={sort}
                onToggle={toggleSort}
                align="right"
              />
              <SortableHeader
                label="Distância ao mínimo"
                sortKey="distance"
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
            {sortedSummaries.map(
              ({ source, currentBalance, distanceToMinimum }) => {
                if (
                  mode === 'active' &&
                  editingId === source.id &&
                  onSave !== undefined &&
                  onCancelEdit !== undefined
                ) {
                  return (
                    <BalanceSourceEditRow
                      key={source.id}
                      source={source}
                      onSave={(input) => onSave(source.id, input)}
                      onCancel={onCancelEdit}
                    />
                  )
                }

                return (
                  <tr
                    key={source.id}
                    className={
                      mode === 'archived' ? 'bg-slate-50/60' : undefined
                    }
                  >
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900">
                          {source.name}
                        </span>
                        {mode === 'archived' && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                            Arquivada
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                      {formatBRL(source.initialBalance)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                      {formatBRL(source.minimumBalance)}
                    </td>
                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatBRL(currentBalance)}
                    </td>
                    <td
                      className={`px-5 py-4 text-right font-semibold tabular-nums ${distanceClass(distanceToMinimum)}`}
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
                        {mode === 'active' ? (
                          <>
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
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onUnarchive?.(source)}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                            >
                              Desarquivar
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete?.(source)}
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
              },
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
