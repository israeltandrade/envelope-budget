export type ProgressKind = 'income' | 'envelope'

export interface ProgressTone {
  bar: string
  text: string
}

const TONES: Record<
  'sky' | 'amber' | 'emerald500' | 'emerald600' | 'emerald700' | 'rose',
  ProgressTone
> = {
  sky: { bar: 'bg-sky-500', text: 'text-sky-500' },
  amber: { bar: 'bg-amber-500', text: 'text-amber-500' },
  emerald500: { bar: 'bg-emerald-500', text: 'text-emerald-500' },
  emerald600: { bar: 'bg-emerald-600', text: 'text-emerald-600' },
  emerald700: { bar: 'bg-emerald-700', text: 'text-emerald-700' },
  rose: { bar: 'bg-rose-600', text: 'text-rose-600' },
}

/**
 * Unified progress/consumption scale:
 * < 50% sky, 50–75% amber, > 75–100% emerald (progressively darker),
 * > 100% rose for Envelopes (Estouro) and emerald-700 for Receitas
 * (Excedente). The `isOver` override handles "sem base" with realized > 0,
 * which displays 100,0%+ without a planned denominator.
 */
export function progressTone(
  pct: number,
  kind: ProgressKind,
  isOver = pct > 100,
): ProgressTone {
  if (isOver) {
    return kind === 'envelope' ? TONES.rose : TONES.emerald700
  }
  if (pct >= 100) {
    return TONES.emerald700
  }
  if (pct >= 90) {
    return TONES.emerald600
  }
  if (pct > 75) {
    return TONES.emerald500
  }
  if (pct >= 50) {
    return TONES.amber
  }
  return TONES.sky
}
