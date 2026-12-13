import { describe, expect, it } from 'vitest'

import {
  currentPeriod,
  formatDateLabel,
  formatPeriodLabel,
  isoDate,
  lastPeriods,
} from './period'

describe('period (current month)', () => {
  it('formats a date as a year-month period', () => {
    expect(currentPeriod(new Date(2026, 11, 9))).toBe('2026-12')
    expect(currentPeriod(new Date(2026, 0, 1))).toBe('2026-01')
  })

  it('formats a local date as an ISO day', () => {
    expect(isoDate(new Date(2026, 11, 9))).toBe('2026-12-09')
    expect(isoDate(new Date(2026, 0, 1))).toBe('2026-01-01')
  })

  it('labels a period in pt-BR', () => {
    expect(formatPeriodLabel('2026-12')).toBe('dezembro de 2026')
    expect(formatPeriodLabel('2026-01')).toBe('janeiro de 2026')
  })

  it('formats a stored day as DD/MM/YYYY', () => {
    expect(formatDateLabel('2026-12-09')).toBe('09/12/2026')
    expect(formatDateLabel('2026-01-01')).toBe('01/01/2026')
    // Unexpected input is rendered as-is instead of throwing.
    expect(formatDateLabel('sem data')).toBe('sem data')
  })
})

describe('lastPeriods (local arithmetic, no UTC drift)', () => {
  it('returns the last N periods with local arithmetic', () => {
    // Use an explicit now to make the test deterministic and timezone-independent.
    const now = new Date(2026, 11, 1) // 1 Dec 2026
    const periods = lastPeriods(3, now)

    expect(periods).toEqual([
      { value: '2026-12', label: 'dezembro de 2026' },
      { value: '2026-11', label: 'novembro de 2026' },
      { value: '2026-10', label: 'outubro de 2026' },
    ])
  })

  it('does not drift across timezones (the UTC bug: day 1 in positive offsets)', () => {
    // In a positive-offset timezone (e.g., UTC+9), the old code:
    // new Date(y, m, 1).toISOString().slice(0, 7) -> shifts back a month
    // because local midnight of the 1st is previous day UTC.
    // The new local arithmetic never drifts.
    const now = new Date(2026, 11, 1)
    const periods = lastPeriods(1, now)

    expect(periods).toHaveLength(1)
    const first = periods[0]!
    expect(first.value).toBe('2026-12')
    expect(first.label).toBe('dezembro de 2026')
  })
})
