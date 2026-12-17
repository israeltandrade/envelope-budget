import type { ReactNode } from 'react'

import { formatBRL, type Cents } from '../domain/money'
import { formatPercent } from '../domain/percent'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { usePagedRows } from './usePagedRows'

export interface DistributionItem {
  id: string
  name: string
  value: Cents
  /** Optional marker shown after the name (e.g., "Estourou") */
  marker?: ReactNode
  /** Marker color class (e.g., "text-rose-600") */
  markerClass?: string
}

const DISTRIBUTION_COLORS = [
  '#0f172a',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
  '#84cc16',
] as const

interface DistributionSlice {
  id: string
  name: string
  value: Cents
  color: string
}

function donutGradient(
  slices: readonly DistributionSlice[],
  total: Cents,
): string | undefined {
  if (total <= 0) {
    return undefined
  }

  let cursor = 0
  const stops = slices.map((slice) => {
    const start = cursor
    cursor += (slice.value / total) * 100
    return `${slice.color} ${start}% ${cursor}%`
  })
  return `conic-gradient(${stops.join(', ')})`
}

interface DistributionChartProps {
  /** Items displayed in the list (including non-positive values), already sorted by value desc then name pt-BR */
  items: readonly DistributionItem[]
  /** ARIA label for the donut */
  donutAriaLabel: string
  /** Message shown when no items have positive value */
  emptyMessage: ReactNode
}

export function DistributionChart({
  items,
  donutAriaLabel,
  emptyMessage,
}: DistributionChartProps) {
  const positiveTotal = items.reduce(
    (total, item) => total + Math.max(item.value, 0),
    0,
  )
  const negativeTotal = items.reduce(
    (total, item) => total + (item.value < 0 ? Math.abs(item.value) : 0),
    0,
  )

  // Color follows the position in the displayed list, so donut slices and
  // list rows always match even when non-positive items are present.
  const displayedItems = items.map((item, index) => ({
    ...item,
    color: DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length]!,
  }))
  const slices: DistributionSlice[] = displayedItems.filter(
    (item) => item.value > 0,
  )
  const gradient = donutGradient(slices, positiveTotal)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(displayedItems, PLAN_PAGE_SIZE)

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-10">
      {positiveTotal > 0 && slices.length > 0 ? (
        <div
          role="img"
          aria-label={donutAriaLabel}
          className="relative h-56 w-56 shrink-0 rounded-full"
          style={{ background: gradient }}
        >
          <div className="absolute inset-8 flex flex-col items-center justify-center rounded-full bg-white text-center">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Total
            </span>
            <span className="text-base font-bold tabular-nums text-slate-900">
              {formatBRL(positiveTotal)}
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500 whitespace-pre-line">
          {emptyMessage}
        </p>
      )}

      {displayedItems.length > 0 && (
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-[0.625rem_minmax(0,1fr)_auto_4rem] items-center gap-2 border-b border-slate-200 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <span aria-hidden="true" />
            <span>ITEM</span>
            <span className="text-right">VALOR</span>
            <span className="text-right">PARTICIPAÇÃO</span>
          </div>
          <ul className="space-y-2 max-h-[48rem] overflow-y-auto pt-2">
            {pageRows.map((item) => {
              const participation =
                item.value > 0 && positiveTotal > 0
                  ? formatPercent(item.value / positiveTotal)
                  : '—'
              return (
                <li
                  key={item.id}
                  className="grid grid-cols-[0.625rem_minmax(0,1fr)_auto_4rem] items-center gap-2 text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="min-w-0 truncate text-slate-700">
                    {item.name}
                    {item.marker && (
                      <span
                        className={`ml-2 text-xs ${item.markerClass ?? ''}`}
                      >
                        {item.marker}
                      </span>
                    )}
                  </span>
                  <span className="text-right tabular-nums text-slate-600 whitespace-nowrap">
                    {formatBRL(item.value)}
                  </span>
                  <span className="text-right tabular-nums text-slate-500 whitespace-nowrap">
                    {participation}
                  </span>
                </li>
              )
            })}
          </ul>
          {negativeTotal > 0 && (
            <p className="text-sm text-slate-500 mt-2">
              Fora do gráfico: {formatBRL(negativeTotal)} em saldo negativo.
            </p>
          )}
          <Pagination
            compact
            label="Paginação da lista de Distribuição"
            page={currentPage}
            totalPages={totalPages}
            totalRows={displayedItems.length}
            pageStart={pageStart}
            pageSize={PLAN_PAGE_SIZE}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  )
}
