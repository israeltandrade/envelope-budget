const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
})

/**
 * The current Período is a calendar month. ADR-0005 keeps the MVP to a
 * single current-period snapshot while isolating the seam for later
 * month navigation.
 */
export function currentPeriod(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}`
}

/** Renders a local date as `YYYY-MM-DD`, the stored Movimentação format. */
export function isoDate(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Renders a stored `YYYY-MM-DD` day as `DD/MM/YYYY` for the pt-BR screens. */
export function formatDateLabel(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (match === null) {
    return date
  }

  return `${match[3]}/${match[2]}/${match[1]}`
}

/** Renders a `YYYY-MM` period as a pt-BR label, e.g. "dezembro de 2026". */
export function formatPeriodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period)
  if (match === null) {
    return period
  }

  const year = Number(match[1])
  const month = Number(match[2]) - 1
  return monthFormatter.format(new Date(year, month, 1))
}

/**
 * The last `count` calendar periods (this month first), derived with
 * local arithmetic so the `YYYY-MM` value never drifts across timezones.
 * (The old `toISOString().slice(0, 7)` shifted the month in positive
 * offsets on day 1.)
 */
export function lastPeriods(
  count: number,
  now: Date = new Date(),
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = []
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    options.push({ value: currentPeriod(d), label: monthFormatter.format(d) })
  }
  return options
}
