import { describe, expect, it } from 'vitest'

import { progressTone } from './progressTone'

const slate = { bar: 'bg-slate-400', text: 'text-slate-600' }
const amber = { bar: 'bg-amber-500', text: 'text-amber-500' }
const emerald700 = { bar: 'bg-emerald-700', text: 'text-emerald-700' }
const rose = { bar: 'bg-rose-600', text: 'text-rose-600' }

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
