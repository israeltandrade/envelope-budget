import { describe, expect, it } from 'vitest'

import { deficitToneClass, overThresholdClass, signToneClass } from './signTone'

describe('signToneClass', () => {
  it('uses luminous rose (#FB7185) in dark for negative values', () => {
    expect(signToneClass(-1)).toBe('text-rose-600 dark:text-[#FB7185]')
  })

  it('uses luminous emerald (#34D399) in dark for positive values', () => {
    expect(signToneClass(1)).toBe('text-emerald-600 dark:text-[#34D399]')
  })

  it('uses off-white in dark for zero', () => {
    expect(signToneClass(0)).toBe('text-slate-600 dark:text-[#E2E8F0]')
  })
})

describe('deficitToneClass', () => {
  it('uses luminous rose (#FB7185) in dark for negative deficit', () => {
    expect(deficitToneClass(-1)).toBe('text-rose-600 dark:text-[#FB7185]')
  })

  it('uses luminous emerald (#34D399) in dark for zero or positive', () => {
    expect(deficitToneClass(0)).toBe('text-emerald-600 dark:text-[#34D399]')
    expect(deficitToneClass(1)).toBe('text-emerald-600 dark:text-[#34D399]')
  })
})

describe('overThresholdClass', () => {
  it('uses bold luminous rose (#FB7185) in dark when over threshold', () => {
    expect(overThresholdClass(2, 1)).toBe(
      'text-rose-600 dark:text-[#FB7185] font-bold',
    )
  })

  it('uses off-white in dark when not over threshold', () => {
    expect(overThresholdClass(1, 1)).toBe('text-slate-600 dark:text-[#E2E8F0]')
  })
})
