import type { ReactNode } from 'react'
import { useState } from 'react'

import { TABLE_HEADER_LABEL_CLASS } from './tableStyles'

export type SortDirection = 'asc' | 'desc'

export interface SortState<K extends string> {
  key: K
  direction: SortDirection
}

export type Comparators<T, K extends string> = Record<K, (a: T, b: T) => number>

/**
 * Toggle between asc and desc for the active column. Switching columns starts
 * at asc. The "Voltar à ordem padrão" reset bar is the only way to clear
 * the custom sort.
 */
export function nextSortState<K extends string>(
  current: SortState<K> | null,
  key: K,
): SortState<K> {
  if (current === null || current.key !== key) {
    return { key, direction: 'asc' }
  }
  return {
    key,
    direction: current.direction === 'asc' ? 'desc' : 'asc',
  }
}

export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: SortState<K> | null,
  comparators: Comparators<T, K>,
): readonly T[] {
  if (sort === null) {
    return rows
  }

  const factor = sort.direction === 'asc' ? 1 : -1
  const compare = comparators[sort.key]
  return [...rows].sort((a, b) => factor * compare(a, b))
}

/** Sorting state for one table, including the label shown in the reset bar. */
export function useTableSort<T, K extends string>(
  rows: readonly T[],
  comparators: Comparators<T, K>,
  labels: Record<K, string>,
) {
  const [sort, setSort] = useState<SortState<K> | null>(null)

  return {
    rows: sortRows(rows, sort, comparators),
    sort,
    activeLabel: sort === null ? null : labels[sort.key],
    toggleSort: (key: K) => {
      setSort((current) => nextSortState(current, key))
    },
    resetSort: () => {
      setSort(null)
    },
  }
}

interface SortableHeaderProps<K extends string> {
  label: ReactNode
  /** Plain-text name for the sort title and accessible name when `label` is visual only. */
  accessibleLabel?: string
  sortKey: K
  sort: SortState<K> | null
  onToggle: (key: K) => void
  align?: 'left' | 'right'
  /** Horizontal cell padding; defaults to the global table rhythm. */
  cellPadding?: string
  /** Extra classes for the `<th>` (e.g. a fixed column width). */
  headerClassName?: string
}

function SortIcon({ direction }: { direction: SortDirection | null }) {
  return (
    <svg
      viewBox="0 0 10 14"
      aria-hidden="true"
      className={`h-2.5 w-2.5 shrink-0 ${
        direction === null
          ? 'text-slate-500 dark:text-[#94A3B8]'
          : 'text-slate-700 dark:text-[#E2E8F0]'
      }`}
    >
      <path
        d="M5 1 8 5H2l3-4Z"
        fill="currentColor"
        opacity={direction === 'desc' ? 0.25 : 1}
      />
      <path
        d="M5 13 2 9h6l-3 4Z"
        fill="currentColor"
        opacity={direction === 'asc' ? 0.25 : 1}
      />
    </svg>
  )
}

/** Clickable column header: click cycles asc → desc → default. */
export function SortableHeader<K extends string>({
  label,
  accessibleLabel,
  sortKey,
  sort,
  onToggle,
  align = 'left',
  cellPadding = 'px-5',
  headerClassName = '',
}: SortableHeaderProps<K>) {
  const direction = sort?.key === sortKey ? sort.direction : null
  const ariaSort =
    direction === null
      ? 'none'
      : direction === 'asc'
        ? 'ascending'
        : 'descending'
  const labelText = accessibleLabel ?? (typeof label === 'string' ? label : '')

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`${TABLE_HEADER_LABEL_CLASS} ${headerClassName} whitespace-nowrap ${cellPadding} py-3 ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggle(sortKey)}
        title={`Ordenar por ${labelText}`}
        aria-label={accessibleLabel}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded transition hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] ${
          direction === null
            ? 'text-slate-500 dark:text-[#94A3B8]'
            : 'text-slate-900 dark:text-[#F8FAFC]'
        } ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {label}
        <SortIcon direction={direction} />
      </button>
    </th>
  )
}

interface SortResetBarProps {
  label: string | null
  direction: SortDirection | null
  onReset: () => void
}

/** Appears only while a custom sort is active, offering the default order. */
export function SortResetBar({ label, direction, onReset }: SortResetBarProps) {
  if (label === null) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B]/70 px-5 py-2 text-xs text-slate-600 dark:text-[#E2E8F0]">
      <span>
        Ordenado por{' '}
        <strong className="font-semibold text-slate-800 dark:text-[#E2E8F0]">
          {label}
        </strong>{' '}
        ({direction === 'asc' ? 'crescente' : 'decrescente'})
      </span>
      <button
        type="button"
        onClick={onReset}
        className="font-medium text-slate-700 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC]"
      >
        Voltar à ordem padrão
      </button>
    </div>
  )
}
