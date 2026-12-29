import { describe, expect, it } from 'vitest'

import { movementTypeClasses } from './movementTypeColors'

describe('movementTypeClasses', () => {
  it('returns green for INCOME (light pastel + dark translucent #34D399)', () => {
    const classes = movementTypeClasses('INCOME')
    expect(classes.rowBg).toBe('bg-emerald-50/60 dark:bg-[#34D399]/10')
    expect(classes.pinnedBg).toBe('bg-emerald-50 dark:bg-[#111827]')
    expect(classes.label).toBe('text-emerald-700 dark:text-[#34D399]')
  })

  it('returns pink (rose) for EXPENSE (light pastel + dark translucent #FB7185)', () => {
    const classes = movementTypeClasses('EXPENSE')
    expect(classes.rowBg).toBe('bg-rose-50/60 dark:bg-[#FB7185]/10')
    expect(classes.pinnedBg).toBe('bg-rose-50 dark:bg-[#111827]')
    expect(classes.label).toBe('text-rose-700 dark:text-[#FB7185]')
  })

  it('returns neutral for TRANSFER (light neutral + dark sky #38BDF8)', () => {
    const classes = movementTypeClasses('TRANSFER')
    expect(classes.rowBg).toBe('bg-slate-100/60 dark:bg-[#38BDF8]/10')
    expect(classes.pinnedBg).toBe('bg-slate-50 dark:bg-[#111827]')
    expect(classes.label).toBe('text-slate-600 dark:text-[#38BDF8]')
  })
})
