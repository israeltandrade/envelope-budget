import type { ReactNode } from 'react'

import { formatBRL, type Cents } from '../domain/money'
import { formatPercent } from '../domain/percent'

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
  marker?: ReactNode
  markerClass?: string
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
  /** Items already filtered (value > 0), sorted by value desc then name pt-BR */
  items: readonly DistributionItem[]
  /** Total of displayed items (sum of value) */
  total: Cents
  /** ARIA label for the donut */
  donutAriaLabel: string
  /** Message shown when no items have positive value */
  emptyMessage: ReactNode
  /** Maximum height for the list */
  listMaxHeight?: string
  /** Hide the list (only render the donut). Used for Fontes de Saldo cut where a custom list is rendered. */
  hideList?: boolean
}

export function DistributionChart({
  items,
  total,
  donutAriaLabel,
  emptyMessage,
  listMaxHeight = 'max-h-[48rem]',
  hideList = false,
}: DistributionChartProps) {
  const slices: DistributionSlice[] = items.map((item, index) => ({
    id: item.id,
    name: item.name,
    value: item.value,
    color: DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length]!,
    marker: item.marker,
    markerClass: item.markerClass,
  }))

  const gradient = donutGradient(slices, total)

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
      {total > 0 && slices.length > 0 ? (
        <>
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
                {formatBRL(total)}
              </span>
            </div>
          </div>
          {!hideList && (
            <ul className={`space-y-2 ${listMaxHeight} overflow-y-auto`}>
              {slices.map((slice) => (
                <li key={slice.id} className="flex items-center gap-2 text-sm">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="min-w-0 flex-1 truncate text-slate-700">
                    {slice.name}
                    {slice.marker && (
                      <span
                        className={`ml-2 text-xs ${slice.markerClass ?? ''}`}
                      >
                        {slice.marker}
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums text-slate-600 whitespace-nowrap">
                    {formatBRL(slice.value)}
                  </span>
                  <span className="w-16 text-right tabular-nums text-slate-500 whitespace-nowrap">
                    {total > 0
                      ? formatPercent(slice.value / total)
                      : formatPercent(0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-slate-500 whitespace-pre-line">
          {emptyMessage}
        </p>
      )}
    </div>
  )
}
