import { describe, expect, it } from 'vitest'

import {
  currentPeriod,
  formatDateLabel,
  formatPeriodLabel,
  isoDate,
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
