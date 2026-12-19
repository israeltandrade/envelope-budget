import { describe, expect, it } from 'vitest'

import { movementTypeClasses } from './movementTypeColors'

describe('movementTypeClasses', () => {
  it('returns green for INCOME', () => {
    const classes = movementTypeClasses('INCOME')
    expect(classes.rowBg).toBe('bg-emerald-50/60')
    expect(classes.pinnedBg).toBe('bg-emerald-50')
    expect(classes.label).toBe('text-emerald-700')
  })

  it('returns pink (rose) for EXPENSE', () => {
    const classes = movementTypeClasses('EXPENSE')
    expect(classes.rowBg).toBe('bg-rose-50/60')
    expect(classes.pinnedBg).toBe('bg-rose-50')
    expect(classes.label).toBe('text-rose-700')
  })

  it('returns neutral for TRANSFER', () => {
    const classes = movementTypeClasses('TRANSFER')
    expect(classes.rowBg).toBe('bg-slate-100/60')
    expect(classes.pinnedBg).toBe('bg-slate-50')
    expect(classes.label).toBe('text-slate-600')
  })
})
