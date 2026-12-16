import { describe, expect, it } from 'vitest'

import { progressTone } from './progressTone'

describe('progressTone', () => {
  it.each([
    [0, 'bg-sky-500', 'text-sky-500'],
    [49.9, 'bg-sky-500', 'text-sky-500'],
    [50, 'bg-amber-500', 'text-amber-500'],
    [60, 'bg-amber-500', 'text-amber-500'],
    [75, 'bg-amber-500', 'text-amber-500'],
    [75.1, 'bg-emerald-500', 'text-emerald-500'],
    [89.9, 'bg-emerald-500', 'text-emerald-500'],
    [90, 'bg-emerald-600', 'text-emerald-600'],
    [99.9, 'bg-emerald-600', 'text-emerald-600'],
    [100, 'bg-emerald-700', 'text-emerald-700'],
  ])('grades %s%% as emerald/sky/amber scale', (pct, bar, text) => {
    expect(progressTone(pct, 'envelope')).toEqual({ bar, text })
    expect(progressTone(pct, 'income')).toEqual({ bar, text })
  })

  it('uses rose for Envelope Estouro and emerald-700 for Receita Excedente above 100%', () => {
    expect(progressTone(113, 'envelope')).toEqual({
      bar: 'bg-rose-600',
      text: 'text-rose-600',
    })
    expect(progressTone(113, 'income')).toEqual({
      bar: 'bg-emerald-700',
      text: 'text-emerald-700',
    })
  })

  it('supports the sem-base override at 100%+', () => {
    expect(progressTone(100, 'envelope', true)).toEqual({
      bar: 'bg-rose-600',
      text: 'text-rose-600',
    })
    expect(progressTone(100, 'income', true)).toEqual({
      bar: 'bg-emerald-700',
      text: 'text-emerald-700',
    })
  })
})
