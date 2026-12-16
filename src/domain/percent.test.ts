import { describe, expect, it } from 'vitest'

import { formatPercent } from './percent'

describe('percent formatting at the UI edge', () => {
  it.each([
    [0, '0,0%'],
    [0.2, '20,0%'],
    [0.6, '60,0%'],
    [1, '100,0%'],
    [2 / 3, '66,7%'],
    [1.038, '103,8%'],
    [1.13, '113,0%'],
  ])('formats %s as %s', (fraction, expected) => {
    expect(formatPercent(fraction)).toBe(expected)
  })
})
