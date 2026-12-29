import { forwardRef } from 'react'
import type { Cents } from '../domain/money'
import { formatPercent } from '../domain/percent'
import { progressTone } from './progressTone'

export type ProgressBarKind = 'consumption' | 'realized'

export interface ProgressBarProps {
  /** **Valor Previsto** (orçamento/teto). */
  planned: Cents
  /** **Realizado** (gasto ou entrada realizada). */
  realized: Cents
  /** `consumption` (Envelopes) ou `realized` (Receitas). */
  kind: ProgressBarKind
  /** Exibe o percentual ao lado da barra (padrão: `true`). */
  showPercent?: boolean
  className?: string
}

/**
 * Barra única de progresso percentual (realizado vs. previsto), conforme a
 * escala única da spec:
 * - Envelopes: neutro (slate) abaixo de 75%, âmbar de 75% a 100% (incluindo
 *   `100,0%` exato — limite atingido, sem ser estouro) e rosa acima de 100%
 *   (**Estouro**), sempre com a barra limitada a `100%`;
 * - Receitas: neutro (slate) abaixo de 100% e esmeralda escuro ao atingir ou
 *   superar `100%` (**Excedente**);
 * - Previsto `0` com Realizado `> 0`: barra cheia com `100,0%+`;
 * - Previsto `0` e Realizado `0`: barra vazia com `—`.
 */
export const ProgressBar = forwardRef<HTMLDivElement, ProgressBarProps>(
  ({ planned, realized, kind, showPercent = true, className }, ref) => {
    let pct: number
    let displayPct: string
    let isOver = false
    let noPlanned = false
    let noData = false

    if (planned === 0) {
      if (realized <= 0) {
        pct = 0
        displayPct = '—'
        noData = true
      } else {
        pct = 100
        displayPct = '100,0%+'
        isOver = true
        noPlanned = true
      }
    } else {
      pct = Math.max(0, (realized / planned) * 100)
      displayPct = formatPercent(pct / 100)
      isOver = pct > 100
    }

    const tone = progressTone(
      pct,
      kind === 'consumption' ? 'envelope' : 'income',
      isOver,
    )
    const textClass = noData
      ? 'text-slate-500 dark:text-[#94A3B8]'
      : noPlanned
        ? `${tone.text} font-bold`
        : tone.text
    const clamped = Math.min(pct, 100)

    return (
      <div
        ref={ref}
        className={`grid grid-cols-[1fr_auto] items-center gap-2 ${className ?? ''}`}
      >
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped)}
          aria-valuetext={displayPct}
          className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-[#334155]"
        >
          <span
            aria-hidden="true"
            className={`block h-full rounded-full ${tone.bar}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
        {showPercent && (
          <span
            className={`text-xs tabular-nums whitespace-nowrap ${textClass}`}
          >
            {displayPct}
          </span>
        )}
      </div>
    )
  },
)

ProgressBar.displayName = 'ProgressBar'
