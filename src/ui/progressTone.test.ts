import { describe, expect, it } from 'vitest'

import { progressTone } from './progressTone'

const slate = {
  bar: 'bg-slate-400 dark:bg-[#94A3B8]',
  text: 'text-slate-600 dark:text-[#E2E8F0]',
}
const amber = {
  bar: 'bg-amber-500 dark:bg-amber-400',
  text: 'text-amber-500 dark:text-amber-300',
}
const emerald700 = {
  bar: 'bg-emerald-700 dark:bg-[#34D399]',
  text: 'text-emerald-700 dark:text-[#34D399]',
}
const rose = {
  bar: 'bg-rose-600 dark:bg-[#FB7185]',
  text: 'text-rose-600 dark:text-[#FB7185]',
}

describe('progressTone', () => {
  it.each([0, 49.9, 50, 60, 74.9])(
    'keeps Envelopes neutral (slate) below 75%% (%s%%)',
    (pct) => {
      expect(progressTone(pct, 'envelope')).toEqual(slate)
    },
  )

  it.each([75, 89.9, 90, 99.9, 100])(
    'uses amber for Envelopes from 75%% up to 100%% (%s%%)',
    (pct) => {
      expect(progressTone(pct, 'envelope')).toEqual(amber)
    },
  )

  it('keeps 100% exact in amber for Envelopes (limite atingido, not Estouro)', () => {
    expect(progressTone(100, 'envelope')).toEqual(amber)
  })

  it.each([0, 49.9, 60, 99.9])(
    'keeps Receitas neutral (slate) below 100%% (%s%%)',
    (pct) => {
      expect(progressTone(pct, 'income')).toEqual(slate)
    },
  )

  it.each([100, 100.1, 113])(
    'uses emerald-700 for Receitas at or above 100%% (%s%%)',
    (pct) => {
      expect(progressTone(pct, 'income')).toEqual(emerald700)
    },
  )

  it('uses rose for Envelope Estouro above 100%', () => {
    expect(progressTone(113, 'envelope')).toEqual(rose)
  })

  it('supports the sem-base override at 100%+', () => {
    expect(progressTone(100, 'envelope', true)).toEqual(rose)
    expect(progressTone(100, 'income', true)).toEqual(emerald700)
  })
})
