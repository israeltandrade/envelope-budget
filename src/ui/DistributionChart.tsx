import type { ReactNode } from 'react'

import { formatBRL, type Cents } from '../domain/money'
import { formatPercent } from '../domain/percent'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { TABLE_HEADER_LABEL_CLASS } from './tableStyles'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'

export type DistributionMarker = 'negative' | 'below-minimum' | 'overflow'

const MARKERS: Record<
  DistributionMarker,
  { label: string; className: string }
> = {
  negative: {
    label: 'Saldo negativo',
    className: 'text-rose-600 dark:text-[#FB7185]',
  },
  'below-minimum': {
    label: 'Abaixo do mínimo',
    className: 'text-rose-600 dark:text-[#FB7185]',
  },
  overflow: {
    label: 'Estourou',
    className: 'text-rose-600 dark:text-[#FB7185]',
  },
}

export interface DistributionItem {
  id: string
  name: string
  value: Cents
  /** Optional semantic marker shown after the name. */
  marker?: DistributionMarker
}

// Vivid palette that never uses red or pink: those tones are reserved for
// alerts (Estourou, Saldo negativo, Abaixo do mínimo).
const DISTRIBUTION_COLORS = [
  '#10b981', // emerald-500
  '#0ea5e9', // sky-500
  '#f59e0b', // amber-500
  '#8b5cf6', // violet-500
  '#06b6d4', // cyan-500
  '#f97316', // orange-500
  '#84cc16', // lime-500
  '#6366f1', // indigo-500
  '#14b8a6', // teal-500
  '#eab308', // yellow-500
] as const

// Cor neutra para itens além dos dez tons da paleta: evita repetir cores
// (o que tornaria fatias e linhas ambíguas) e mantém o rose reservado ao alerta.
const DISTRIBUTION_OVERFLOW_COLOR = '#64748b' // slate-500

const DISTRIBUTION_GRID_CLASS =
  'grid grid-cols-[0.625rem_minmax(0,1fr)_auto] sm:grid-cols-[0.625rem_minmax(0,1fr)_auto_6rem] items-center gap-x-4 gap-y-0.5'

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
  /** Optional controls (e.g. the cut selector) rendered above the donut, in the same grid. */
  controls?: ReactNode
}

export function DistributionChart({
  items,
  donutAriaLabel,
  emptyMessage,
  controls,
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
    color: DISTRIBUTION_COLORS[index] ?? DISTRIBUTION_OVERFLOW_COLOR,
  }))
  const slices: DistributionSlice[] = displayedItems.filter(
    (item) => item.value > 0,
  )
  const gradient = donutGradient(slices, positiveTotal)
  const pageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(displayedItems, pageSize)

  return (
    <div className="grid grid-cols-1 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start sm:gap-x-10">
      <div className="flex flex-col items-center gap-4 sm:col-start-1 sm:row-start-1">
        {controls && (
          <div className="self-start sm:self-center">{controls}</div>
        )}

        {positiveTotal > 0 && slices.length > 0 ? (
          <div
            role="img"
            aria-label={`${donutAriaLabel} — total ${formatBRL(positiveTotal)}`}
            className="relative h-56 w-56 shrink-0 rounded-full"
            style={{ background: gradient }}
          >
            <div className="absolute inset-8 flex flex-col items-center justify-center rounded-full bg-white dark:bg-[#1E293B] text-center">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
                Total
              </span>
              <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                {formatBRL(positiveTotal)}
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500 dark:text-[#94A3B8] whitespace-pre-line">
            {emptyMessage}
          </p>
        )}
      </div>

      {displayedItems.length > 0 && (
        <div className="min-w-0 sm:col-start-2 sm:row-start-1 sm:pt-1.5">
          <div
            className={`${DISTRIBUTION_GRID_CLASS} border-b border-slate-200 dark:border-[#334155] pb-1.5 ${TABLE_HEADER_LABEL_CLASS}`}
          >
            <span aria-hidden="true" className="col-start-1 row-start-1" />
            <span className="col-span-2 col-start-2 row-start-1 whitespace-nowrap sm:col-span-1">
              Item
            </span>
            <span className="col-start-2 row-start-2 whitespace-nowrap text-right sm:col-start-3 sm:row-start-1">
              Valor
            </span>
            <span className="col-start-3 row-start-2 whitespace-nowrap text-right sm:col-start-4 sm:row-start-1">
              Participação
            </span>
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
                  className={`${DISTRIBUTION_GRID_CLASS} text-sm`}
                >
                  <span
                    aria-hidden="true"
                    className="col-start-1 row-start-1 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="col-span-2 col-start-2 row-start-1 flex min-w-0 items-center gap-2 sm:col-span-1">
                    <span
                      className="truncate font-medium text-slate-900 dark:text-[#F8FAFC]"
                      title={item.name}
                    >
                      {item.name}
                    </span>
                    {item.marker && (
                      <span
                        className={`shrink-0 whitespace-nowrap text-xs ${MARKERS[item.marker].className}`}
                      >
                        {MARKERS[item.marker].label}
                      </span>
                    )}
                  </span>
                  <span className="col-start-2 row-start-2 whitespace-nowrap text-right tabular-nums text-slate-600 dark:text-[#E2E8F0] sm:col-start-3 sm:row-start-1">
                    {formatBRL(item.value)}
                  </span>
                  <span className="col-start-3 row-start-2 whitespace-nowrap text-right tabular-nums text-slate-600 dark:text-[#E2E8F0] sm:col-start-4 sm:row-start-1">
                    {participation}
                  </span>
                </li>
              )
            })}
          </ul>
          {negativeTotal > 0 && (
            <p className="text-sm text-slate-500 dark:text-[#94A3B8] mt-2">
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
            pageSize={pageSize}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  )
}
