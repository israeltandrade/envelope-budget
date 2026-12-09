import { describe, expect, it } from 'vitest'

import { formatPercent } from './percent'

describe('percent formatting at the UI edge', () => {
  it.each([
    [0, '0%'],
    [0.6, '60%'],
    [1, '100%'],
    [2 / 3, '66,7%'],
  ])('formats %s as %s', (fraction, expected) => {
    expect(formatPercent(fraction)).toBe(expected)
  })
})
