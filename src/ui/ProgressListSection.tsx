import { formatBRL, type Cents } from '../domain/money'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { ProgressBar } from './ProgressBar'
import { usePagedRows } from './usePagedRows'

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
  const sorted = [...items].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR'),
  )

  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sorted, PLAN_PAGE_SIZE)

  const kind = getKind(title)

  if (sorted.length === 0) {
    return (
      <div className="text-center py-8 text-slate-600" role="status">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div>
      <div>
        <h4 className="text-sm font-semibold tracking-wide text-slate-900">
          {title}
        </h4>
        <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
          Previsto {formatBRL(totals.planned)} · {realizedLabel}{' '}
          {formatBRL(totals.realized)}
        </p>
      </div>

      <ul aria-label={title} className="mt-3 space-y-5">
        {pageRows.map((item) => {
          const isOver =
            kind === 'consumption'
              ? item.realized > item.planned
              : item.planned > 0 && item.realized >= item.planned
          const overClass =
            kind === 'consumption' ? 'text-rose-600' : 'text-emerald-700'
          const markerLabel = kind === 'consumption' ? 'Estourou' : 'Excedente'

          return (
            <li key={item.id} className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2 text-sm">
                <div className="flex min-w-0 items-baseline gap-2">
                  <span
                    title={item.name}
                    className={`min-w-0 truncate font-medium ${
                      isOver ? `${overClass} font-bold` : 'text-slate-900'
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
                    isOver ? `${overClass} font-bold` : 'text-slate-500'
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
        pageSize={PLAN_PAGE_SIZE}
        onChange={setPage}
      />
    </div>
  )
}
