import { useState } from 'react'
import { formatBRL, type Cents } from '../domain/money'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { ProgressBar } from './ProgressBar'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useViewportProfile } from './useViewportProfile'

export interface ProgressListItem {
  id: string
  name: string
  planned: number // Cents
  realized: number // Cents
}

export interface ProgressListTotals {
  planned: Cents
  realized: Cents
}

interface ProgressListSectionProps {
  title: string
  subtitle: string
  /**
   * Total set of the column — drives only the header totalizer. It is
   * invariant to filters and pagination (the pagination strip reflects the
   * page; the totalizer, the total).
   */
  totals: ProgressListTotals
  /** Label of the second total of the totalizer ("Realizado" or "Gasto"). */
  realizedLabel: string
  /** Items displayed in the list (filtered and sorted by the caller). */
  items: readonly ProgressListItem[]
  emptyMessage: string
}

function getKind(title: string): 'consumption' | 'realized' {
  return title === 'Envelopes' ? 'consumption' : 'realized'
}

export function ProgressListSection({
  title,
  subtitle,
  totals,
  realizedLabel,
  items,
  emptyMessage,
}: ProgressListSectionProps) {
  const { isShort } = useViewportProfile()
  // Per-column collapse state (same discreet pattern as the Alertas
  // sub-sections): starts expanded, independent per column, and the body
  // stays mounted behind `hidden`, so the page is preserved on reopen.
  const [open, setOpen] = useState(true)
  const sorted = [...items].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR'),
  )

  const pageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sorted, pageSize)

  const kind = getKind(title)

  if (sorted.length === 0) {
    return (
      <div
        className="text-center py-8 text-slate-600 dark:text-[#E2E8F0]"
        role="status"
      >
        {emptyMessage}
      </div>
    )
  }

  // One column per title per page (Receitas/Envelopes), so the id is
  // derived from the title.
  const listId = `progress-${title.trim().toLowerCase().replace(/\s+/g, '-')}-list`

  return (
    <div>
      <div>
        <h4 className="text-sm font-semibold tracking-wide text-slate-900 dark:text-[#F8FAFC]">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((value) => !value)}
            className="inline-flex items-center gap-1.5 rounded text-left transition hover:text-slate-700 dark:hover:text-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
          >
            {title}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </h4>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
          {subtitle}
        </p>
        <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#94A3B8]">
          Previsto {formatBRL(totals.planned)} · {realizedLabel}{' '}
          {formatBRL(totals.realized)}
        </p>
      </div>

      <div id={listId} hidden={!open}>
        <ul
          aria-label={title}
          className={`mt-3 ${isShort ? 'space-y-2.5' : 'space-y-5'}`}
        >
          {pageRows.map((item) => {
            const isOver =
              kind === 'consumption'
                ? item.realized > item.planned
                : item.planned > 0 && item.realized >= item.planned
            const overClass =
              kind === 'consumption'
                ? 'text-rose-600 dark:text-[#FB7185]'
                : 'text-emerald-700 dark:text-[#34D399]'
            const markerLabel =
              kind === 'consumption' ? 'Estourou' : 'Excedente'

            return (
              <li key={item.id} className="space-y-1">
                <div className="flex flex-wrap items-baseline gap-2 text-sm">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span
                      title={item.name}
                      className={`min-w-0 truncate font-medium ${
                        isOver
                          ? `${overClass} font-bold`
                          : 'text-slate-900 dark:text-[#F8FAFC]'
                      }`}
                    >
                      {item.name}
                    </span>
                    {isOver && (
                      <span
                        className={`shrink-0 whitespace-nowrap text-xs font-bold ${overClass}`}
                      >
                        {markerLabel}
                      </span>
                    )}
                  </div>
                  <span
                    className={`ml-auto whitespace-nowrap tabular-nums ${
                      isOver
                        ? `${overClass} font-bold`
                        : 'text-slate-500 dark:text-[#94A3B8]'
                    }`}
                  >
                    {formatBRL(item.realized)} de {formatBRL(item.planned)}
                  </span>
                </div>
                <ProgressBar
                  planned={item.planned}
                  realized={item.realized}
                  kind={kind}
                />
              </li>
            )
          })}
        </ul>

        <Pagination
          compact
          label={`Paginação da lista de ${title}`}
          page={currentPage}
          totalPages={totalPages}
          totalRows={sorted.length}
          pageStart={pageStart}
          pageSize={pageSize}
          onChange={setPage}
        />
      </div>
    </div>
  )
}
