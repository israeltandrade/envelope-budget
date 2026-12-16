const percentFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** Formats an exact fraction in [0, 1] for display (ADR-0003). */
export function formatPercent(fraction: number): string {
  return percentFormatter.format(fraction)
}
