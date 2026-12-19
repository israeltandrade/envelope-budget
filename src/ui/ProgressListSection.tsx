import { formatBRL } from '../domain/money'
import { ProgressBar } from './ProgressBar'

export interface ProgressListItem {
  id: string
  name: string
  planned: number // Cents
  realized: number // Cents
}

interface ProgressListSectionProps {
  title: string
  items: readonly ProgressListItem[]
  hideZeroPlanned: boolean
  emptyMessage: string
}

function getKind(title: string): 'consumption' | 'realized' {
  return title === 'Envelopes' ? 'consumption' : 'realized'
}

export function ProgressListSection({
  title,
  items,
  hideZeroPlanned,
  emptyMessage,
}: ProgressListSectionProps) {
  const filtered = hideZeroPlanned
    ? items.filter((item) => item.planned > 0)
    : items

  const sorted = [...filtered].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR'),
  )

  const kind = getKind(title)

  if (sorted.length === 0) {
    return (
      <div className="text-center py-8 text-slate-600" role="status">
        {emptyMessage}
      </div>
    )
  }

  return (
    <ul
      aria-label={title}
      className="mt-3 space-y-5 max-h-[48rem] overflow-y-auto pr-1"
    >
      {sorted.map((item) => {
        const isOver =
          kind === 'consumption'
            ? item.realized > item.planned
            : item.planned > 0 && item.realized > item.planned
        const overClass =
          kind === 'consumption' ? 'text-rose-600' : 'text-emerald-700'
        const overLabel =
          kind === 'consumption'
            ? '(acima do orçamento)'
            : '(acima do previsto)'

        return (
          <li key={item.id} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span
                title={item.name}
                className={`min-w-0 truncate font-medium ${
                  isOver ? `${overClass} font-bold` : 'text-slate-900'
                }`}
              >
                {item.name}
                {isOver && (
                  <span
                    className={`ml-2 text-xs whitespace-nowrap ${overClass}`}
                  >
                    {overLabel}
                  </span>
                )}
              </span>
              <span
                className={`tabular-nums whitespace-nowrap ${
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
  )
}
