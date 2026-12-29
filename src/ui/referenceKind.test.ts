import { describe, expect, it } from 'vitest'

import { REFERENCE_KIND_INFO, referenceKindRank } from './referenceKind'

describe('REFERENCE_KIND_INFO', () => {
  it('has all three kinds defined', () => {
    expect(REFERENCE_KIND_INFO.FNT).toBeDefined()
    expect(REFERENCE_KIND_INFO.REC).toBeDefined()
    expect(REFERENCE_KIND_INFO.ENV).toBeDefined()
  })

  it('provides correct help text for each kind', () => {
    expect(REFERENCE_KIND_INFO.FNT.help).toBe(
      'onde o dinheiro está custodiado — banco, carteira ou reserva.',
    )
    expect(REFERENCE_KIND_INFO.REC.help).toBe(
      'origem prevista de entrada de recursos, como salário ou vendas.',
    )
    expect(REFERENCE_KIND_INFO.ENV.help).toBe(
      'teto de gasto planejado por categoria.',
    )
  })

  it('provides distinct pill classes for each kind (light pastel + dark translucent tokens)', () => {
    // FNT = sky blue (#38BDF8 in dark)
    expect(REFERENCE_KIND_INFO.FNT.pillClassName).toBe(
      'bg-sky-100 text-sky-800 ring-sky-200 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:ring-[#38BDF8]/40',
    )
    // REC = emerald green (#34D399 in dark)
    expect(REFERENCE_KIND_INFO.REC.pillClassName).toBe(
      'bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:ring-[#34D399]/40',
    )
    // ENV = rose pink (#FB7185 in dark)
    expect(REFERENCE_KIND_INFO.ENV.pillClassName).toBe(
      'bg-rose-100 text-rose-800 ring-rose-200 dark:bg-[#FB7185]/10 dark:text-[#FB7185] dark:ring-[#FB7185]/40',
    )
  })
})

describe('referenceKindRank', () => {
  it('returns 0 for FNT, 1 for REC, 2 for ENV', () => {
    expect(referenceKindRank('FNT')).toBe(0)
    expect(referenceKindRank('REC')).toBe(1)
    expect(referenceKindRank('ENV')).toBe(2)
  })
})
