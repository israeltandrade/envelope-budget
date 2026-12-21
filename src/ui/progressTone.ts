export type ProgressKind = 'income' | 'envelope'

export interface ProgressTone {
  bar: string
  text: string
}

const TONES: Record<'slate' | 'amber' | 'emerald700' | 'rose', ProgressTone> = {
  slate: { bar: 'bg-slate-400', text: 'text-slate-600' },
  amber: { bar: 'bg-amber-500', text: 'text-amber-500' },
  emerald700: { bar: 'bg-emerald-700', text: 'text-emerald-700' },
  rose: { bar: 'bg-rose-600', text: 'text-rose-600' },
}

/**
 * Unified progress/consumption scale:
 * - Envelopes (`envelope`): neutral (slate) below 75%, amber from 75% up to
 *   100% — including exactly 100% as "limite atingido" (attention, not
 *   Estouro) — and rose above 100% (Estouro).
 * - Receitas (`income`): neutral (slate) below 100%, emerald-700 at or above
 *   100% (meta atingida / Excedente).
 * - The `isOver` override handles "sem base" with realized > 0, which
 *   displays 100,0%+ without a planned denominator (rose for Envelopes,
 *   emerald-700 for Receitas).
 */
export function progressTone(
  pct: number,
  kind: ProgressKind,
  isOver = pct > 100,
): ProgressTone {
  if (isOver) {
    return kind === 'envelope' ? TONES.rose : TONES.emerald700
  }
  if (kind === 'income') {
    return pct >= 100 ? TONES.emerald700 : TONES.slate
  }
  if (pct >= 75) {
    return TONES.amber
  }
  return TONES.slate
}
