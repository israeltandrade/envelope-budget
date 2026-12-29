import type { ReactNode } from 'react'
import { useViewportProfile } from './useViewportProfile'

/** Fixed page size of the Fontes e Planejamento tables. */
export const PLAN_PAGE_SIZE = 10

/** Page size options for Movements and other tables that allow user choice. */
export const PAGE_SIZES = [10, 20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]

export type PageItem = number | 'ellipsis'

/**
 * Page buttons for a numbered paginator: first and last always visible,
 * the current page with one neighbour on each side, and ellipses for gaps.
 * Up to seven pages every number fits without ellipses.
 */
export function pageItems(current: number, total: number): PageItem[] {
  if (total <= 0) {
    return []
  }

  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const visible = new Set<number>([1, total, current - 1, current, current + 1])
  const pages = [...visible]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b)

  const items: PageItem[] = []
  let previous = 0

  for (const page of pages) {
    if (page - previous === 2) {
      items.push(previous + 1)
    } else if (page - previous > 2) {
      items.push('ellipsis')
    }
    items.push(page)
    previous = page
  }

  return items
}

interface PaginationProps {
  /** Accessible name of the nav, e.g. "Paginação do Extrato". */
  label: string
  page: number
  totalPages: number
  totalRows: number
  /** Zero-based index of the first row on the current page. */
  pageStart: number
  pageSize: number
  onChange: (page: number) => void
  /** Optional controls rendered before the "Mostrando" summary. */
  leading?: ReactNode
  /** Removes horizontal padding when embedded inside a column. */
  compact?: boolean
}

const arrowClass =
  'rounded-lg border border-slate-300 dark:border-[#334155] px-2 py-1 font-medium transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] disabled:cursor-not-allowed disabled:opacity-40'

/**
 * Numbered page buttons with stable keys: the ellipsis is identified by the
 * gap it represents (the slot right after the previous visible page), which
 * never collides with a rendered page number.
 */
function pageButtons(
  page: number,
  totalPages: number,
  onChange: (page: number) => void,
): ReactNode[] {
  const nodes: ReactNode[] = []
  let previous = 0

  for (const item of pageItems(page, totalPages)) {
    if (item === 'ellipsis') {
      nodes.push(
        <span
          key={`ellipsis-${previous + 1}`}
          aria-hidden="true"
          className="px-1 text-slate-400 dark:text-[#94A3B8]"
        >
          …
        </span>,
      )
    } else {
      nodes.push(
        <button
          key={item}
          type="button"
          aria-label={`Página ${item}`}
          aria-current={item === page ? 'page' : undefined}
          onClick={() => onChange(item)}
          className={`min-w-[1.75rem] rounded-lg border px-2 py-1 font-medium tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] ${
            item === page
              ? 'border-slate-900 bg-slate-900 text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
              : 'border-slate-300 dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
          }`}
        >
          {item}
        </button>,
      )
      previous = item
    }
  }

  return nodes
}

/**
 * Shared pagination strip: "Mostrando X–Y de N" plus numbered pages and
 * first/previous/next/last arrows. The nav appears only when there is more
 * than one page; callers decide whether the strip itself is rendered.
 */
export function Pagination({
  label,
  page,
  totalPages,
  totalRows,
  pageStart,
  pageSize,
  onChange,
  leading,
  compact = false,
}: PaginationProps) {
  const { isShort } = useViewportProfile()

  if (totalRows === 0) {
    return null
  }

  const lastRow = Math.min(pageStart + pageSize, totalRows)

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-[#334155] ${compact ? 'px-0' : 'px-5'} ${isShort ? 'py-2' : 'py-3'} text-xs text-slate-600 dark:text-[#E2E8F0]`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {leading}
        <span className="ml-1 tabular-nums">
          Mostrando {pageStart + 1}–{lastRow} de {totalRows}
        </span>
      </div>

      {totalPages > 1 && (
        <nav aria-label={label} className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label="Primeira página"
            disabled={page === 1}
            onClick={() => onChange(1)}
            className={arrowClass}
          >
            «
          </button>
          <button
            type="button"
            aria-label="Página anterior"
            disabled={page === 1}
            onClick={() => onChange(page - 1)}
            className={arrowClass}
          >
            ‹
          </button>

          {pageButtons(page, totalPages, onChange)}

          <button
            type="button"
            aria-label="Próxima página"
            disabled={page === totalPages}
            onClick={() => onChange(page + 1)}
            className={arrowClass}
          >
            ›
          </button>
          <button
            type="button"
            aria-label="Última página"
            disabled={page === totalPages}
            onClick={() => onChange(totalPages)}
            className={arrowClass}
          >
            »
          </button>
        </nav>
      )}
    </div>
  )
}
