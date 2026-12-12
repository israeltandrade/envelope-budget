import { useState } from 'react'

import { formatBRL, type Cents } from '../domain/money'

export interface AllocationItem {
  id: string
  name: string
  planned: Cents
  realized: Cents
}

type AllocationMode = 'planned' | 'realized'

interface AllocationChartProps {
  titleId: string
  title: string
  description: string
  items: readonly AllocationItem[]
  labels: { planned: string; realized: string }
  empty: { planned: string; realized: string }
  noun: string
  plural: string
  /** e.g. "gasta" or "realizada", used in the donut label when realized. */
  realizedAriaNoun: string
  /** IDs of items where realized exceeds planned. */ overItems: Set<string>
  /** Label shown for items that exceed planned, e.g. "Estourou". */ overLabel: string
}

const ALLOCATION_COLORS = [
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

interface AllocationSlice {
  id: string
  name: string
  value: Cents
  color: string
}

function donutGradient(
  slices: readonly AllocationSlice[],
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

function allocationPercent(value: Cents, total: Cents): number {
  return total > 0 ? Math.round((value / total) * 100) : 0
}

export function AllocationChart({
  titleId,
  title,
  description,
  items,
  labels,
  empty,
  noun,
  plural,
  realizedAriaNoun,
  overItems,
  overLabel,
}: AllocationChartProps) {
  const [mode, setMode] = useState<AllocationMode>('planned')

  const slices: AllocationSlice[] = items
    .map((item, index) => ({
      id: item.id,
      name: item.name,
      value: mode === 'planned' ? item.planned : item.realized,
      color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length]!,
    }))
    .sort((a, b) => b.value - a.value)

  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const gradient = donutGradient(slices, total)

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id={titleId} className="text-lg font-semibold text-slate-900">
            {title}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">{description}</p>
        </div>

        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would alter the segmented-control styling; role="group" already conveys the grouping */}
        <div
          role="group"
          aria-label={`Base da alocação ${plural}`}
          className="inline-flex rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            aria-pressed={mode === 'planned'}
            onClick={() => setMode('planned')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'planned'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {labels.planned}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'realized'}
            onClick={() => setMode('realized')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'realized'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {labels.realized}
          </button>
        </div>
      </div>

      {slices.length === 0 || total <= 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          {mode === 'planned' ? empty.planned : empty.realized}
        </p>
      ) : (
        <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <div
            role="img"
            aria-label={`Alocação ${
              mode === 'planned' ? 'prevista' : realizedAriaNoun
            } por ${noun}`}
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

          <ul className="space-y-2">
            {slices.map((slice) => {
              const item = items.find((i) => i.id === slice.id)!
              const isOver = overItems.has(slice.id)
              const displayValue =
                mode === 'planned' ? item.planned : item.realized
              return (
                <li key={slice.id} className="flex items-center gap-2 text-sm">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="min-w-0 flex-1 truncate text-slate-700">
                    {slice.name}
                  </span>
                  <span
                    className={`tabular-nums ${isOver ? 'text-rose-600 font-bold' : 'text-slate-600'}`}
                  >
                    {formatBRL(displayValue)}
                  </span>
                  <span className="w-10 text-right tabular-nums text-slate-500">
                    {allocationPercent(displayValue, total)}%
                  </span>
                  {isOver && (
                    <span className="ml-2 text-xs text-rose-600 font-bold">
                      {overLabel}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
