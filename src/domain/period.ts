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
