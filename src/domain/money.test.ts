import { describe, expect, it } from 'vitest'

import {
  formatBRL,
  formatCentsForInput,
  parseAmountToCents,
} from './money'

describe('money at the UI edge', () => {
  it.each([
    ['1.234,56', 123_456],
    ['1234,56', 123_456],
    ['1234.56', 123_456],
    ['1.234', 123_400],
    ['0,5', 50],
    ['0', 0],
    ['R$ 10,00', 1_000],
  ])('parses %s into %i cents', (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected)
  })

  it.each(['', ' ', '-1,00', 'abc', '10,001', '1,2,3'])(
    'rejects invalid amount %j',
    (input) => {
      expect(parseAmountToCents(input)).toBeNull()
    },
  )

  it('formats cents as BRL', () => {
    expect(formatBRL(123_456)).toContain('R$')
    expect(formatBRL(123_456)).toContain('1.234,56')
  })

  it('formats cents for an editable input', () => {
    expect(formatCentsForInput(123_456)).toBe('1.234,56')
    expect(formatCentsForInput(50)).toBe('0,50')
    expect(formatCentsForInput(0)).toBe('0,00')
  })
})
