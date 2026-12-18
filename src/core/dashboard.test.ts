import { describe, expect, it } from 'vitest'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { summarizeSource } from './balance'
import { summarizeBudgetPlan } from './plan'
import { summarizeDashboard, summarizeDistribution } from './dashboard'

function source(overrides: Partial<BalanceSource> = {}): BalanceSource {
  return {
    id: 'carteira',
    name: 'Carteira',
    initialBalance: 100_000,
    minimumBalance: 20_000,
    isArchived: false,
    ...overrides,
  }
}

function movement(
  overrides: Partial<FinancialTransaction> = {},
): FinancialTransaction {
  return {
    id: 'movement-1',
    date: '2026-12-05',
    description: 'Movimentação de teste',
    type: 'INCOME',
    amount: 50_000,
    sourceId: 'carteira',
    isArchived: false,
    ...overrides,
  }
}

function plan(
  overrides: Partial<{
    incomeCategories: IncomeCategory[]
    envelopes: ExpenseEnvelope[]
  }> = {},
): {
  period: string
  incomeCategories: IncomeCategory[]
  envelopes: ExpenseEnvelope[]
} {
  return {
    period: '2026-12',
    incomeCategories: [],
    envelopes: [],
    ...overrides,
  }
}

function incomeCategory(
  overrides: Partial<IncomeCategory> = {},
): IncomeCategory {
  return {
    id: 'salary',
    name: 'Salário',
    plannedAmount: 500_000,
    isArchived: false,
    ...overrides,
  }
}

function envelope(overrides: Partial<ExpenseEnvelope> = {}): ExpenseEnvelope {
  return {
    id: 'market',
    name: 'Mercado',
    plannedAmount: 300_000,
    isArchived: false,
    ...overrides,
  }
}

describe('dashboard core (Seam B)', () => {
  it('reports an empty dashboard with zero cards and no alerts', () => {
    expect(summarizeDashboard([], summarizeBudgetPlan(plan()))).toEqual({
      period: '2026-12',
      totalCurrentBalance: 0,
      totalFolga: 0,
      totalRealizedIncome: 0,
      totalPlannedIncome: 0,
      totalAvailableEnvelopes: 0,
      totalPlannedEnvelopes: 0,
      plannedBalance: 0,
      totalSpentEnvelopes: 0,
      realizedBalance: 0,
      envelopes: [],
      incomes: [],
      envelopeOverages: [],
      sourceDeficits: [],
      sources: [],
    })
  })

  it('computes the cumulative balance cards and the period plan cards', () => {
    const sources = [
      source(),
      source({
        id: 'banco',
        name: 'Banco',
        initialBalance: 0,
        minimumBalance: 30_000,
      }),
    ]
    const movements = [
      movement({ sourceId: 'carteira' }),
      movement({
        id: 'movement-2',
        sourceId: 'banco',
        amount: 80_000,
      }),
    ]
    const planSummary = summarizeBudgetPlan(
      plan({
        incomeCategories: [incomeCategory()],
        envelopes: [envelope()],
      }),
      [
        movement({ incomeCategoryId: 'salary', amount: 200_000 }),
        movement({
          id: 'movement-3',
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 100_000,
        }),
      ],
    )

    const dashboard = summarizeDashboard(
      sources.map((s) => summarizeSource(s, movements)),
      planSummary,
    )

    // Saldo Atual Total: (100_000 + 50_000) + (0 + 80_000)
    expect(dashboard.totalCurrentBalance).toBe(230_000)
    // Folga: 230_000 − (20_000 + 30_000)
    expect(dashboard.totalFolga).toBe(180_000)
    // Cartões de período
    expect(dashboard.totalRealizedIncome).toBe(200_000)
    expect(dashboard.totalPlannedIncome).toBe(500_000)
    expect(dashboard.totalAvailableEnvelopes).toBe(200_000)
    expect(dashboard.totalPlannedEnvelopes).toBe(300_000)
    expect(dashboard.plannedBalance).toBe(200_000)
    // Novos campos: gastos realizados e balanço realizado
    expect(dashboard.totalSpentEnvelopes).toBe(100_000)
    expect(dashboard.realizedBalance).toBe(100_000) // 200_000 - 100_000
    expect(dashboard.period).toBe('2026-12')
    expect(dashboard.envelopes).toEqual([
      {
        envelopeId: 'market',
        name: 'Mercado',
        planned: 300_000,
        spent: 100_000,
        overBudget: false,
      },
    ])
    expect(dashboard.incomes).toEqual([
      {
        incomeId: 'salary',
        name: 'Salário',
        planned: 500_000,
        realized: 200_000,
        overPlanned: false,
      },
    ])
    expect(dashboard.envelopeOverages).toEqual([])
    expect(dashboard.sourceDeficits).toEqual([])
  })

  it('excludes archived sources from the balance cards and deficit alerts', () => {
    const sources = [
      source(),
      source({
        id: 'pote',
        name: 'Pote',
        initialBalance: 0,
        minimumBalance: 40_000,
        isArchived: true,
      }),
    ]
    const movements = [
      movement({ sourceId: 'carteira', amount: 0 }),
      movement({
        id: 'movement-2',
        sourceId: 'pote',
        amount: 1_000,
      }),
    ]

    const dashboard = summarizeDashboard(
      sources.map((s) => summarizeSource(s, movements)),
      summarizeBudgetPlan(plan()),
    )

    // Only the active source counts: 100_000 (the archived pote's
    // 1_000 movement belongs to it and is excluded together with it).
    expect(dashboard.totalCurrentBalance).toBe(100_000)
    expect(dashboard.totalFolga).toBe(80_000)
    expect(dashboard.sourceDeficits).toEqual([])
  })

  it('lists only active incomes for the chart, with planned and realized', () => {
    const planSummary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({
            id: 'salary',
            name: 'Salário',
            plannedAmount: 500_000,
          }),
          incomeCategory({
            id: 'help',
            name: 'Ajuda',
            plannedAmount: 100_000,
          }),
          incomeCategory({
            id: 'old',
            name: 'Antiga',
            plannedAmount: 50_000,
            isArchived: true,
          }),
        ],
      }),
      [
        movement({ incomeCategoryId: 'salary', amount: 200_000 }),
        movement({
          id: 'movement-2',
          incomeCategoryId: 'help',
          amount: 120_000,
        }),
        movement({
          id: 'movement-3',
          incomeCategoryId: 'old',
          amount: 50_000,
        }),
      ],
    )

    expect(summarizeDashboard([], planSummary).incomes).toEqual([
      {
        incomeId: 'salary',
        name: 'Salário',
        planned: 500_000,
        realized: 200_000,
        overPlanned: false,
      },
      {
        incomeId: 'help',
        name: 'Ajuda',
        planned: 100_000,
        realized: 120_000,
        overPlanned: true,
      },
    ])
  })

  it('alerts on active envelopes that are over their planned ceiling', () => {
    const planSummary = summarizeBudgetPlan(
      plan({
        envelopes: [
          envelope({ id: 'health', name: 'Saúde', plannedAmount: 50_000 }),
          envelope({ id: 'rent', name: 'Aluguel', plannedAmount: 0 }),
          envelope({
            id: 'old',
            name: 'Antigo',
            plannedAmount: 10_000,
            isArchived: true,
          }),
          envelope({ id: 'ok', name: 'Vale', plannedAmount: 100_000 }),
        ],
      }),
      [
        movement({
          type: 'EXPENSE',
          envelopeId: 'health',
          amount: 60_000,
        }),
        movement({
          id: 'movement-2',
          type: 'EXPENSE',
          envelopeId: 'rent',
          amount: 20_000,
        }),
        movement({
          id: 'movement-3',
          type: 'EXPENSE',
          envelopeId: 'old',
          amount: 99_000,
        }),
      ],
    )

    const dashboard = summarizeDashboard([], planSummary)

    // The archived "Antigo" envelope is over its ceiling too, but archived
    // items stay out of the alerts.
    expect(dashboard.envelopeOverages).toEqual([
      {
        envelopeId: 'rent',
        name: 'Aluguel',
        plannedAmount: 0,
        spent: 20_000,
        overBudget: 20_000,
      },
      {
        envelopeId: 'health',
        name: 'Saúde',
        plannedAmount: 50_000,
        spent: 60_000,
        overBudget: 10_000,
      },
    ])
  })

  it('skips envelopes spent up to exactly their ceiling', () => {
    const planSummary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ plannedAmount: 100_000 })] }),
      [movement({ type: 'EXPENSE', envelopeId: 'market', amount: 100_000 })],
    )

    expect(summarizeDashboard([], planSummary).envelopeOverages).toEqual([])
  })

  it('alerts on active sources below their minimum, most severe first', () => {
    const sources = [
      source({ initialBalance: 10_000 }),
      source({
        id: 'banco',
        name: 'Banco',
        initialBalance: 0,
        minimumBalance: 30_000,
      }),
      source({
        id: 'ok',
        name: 'Vale',
        initialBalance: 20_000,
        minimumBalance: 10_000,
      }),
    ]

    const dashboard = summarizeDashboard(
      sources.map((s) => summarizeSource(s, [])),
      summarizeBudgetPlan(plan()),
    )

    expect(dashboard.sourceDeficits).toEqual([
      {
        sourceId: 'banco',
        name: 'Banco',
        currentBalance: 0,
        minimumBalance: 30_000,
        deficit: 30_000,
      },
      {
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: 10_000,
        minimumBalance: 20_000,
        deficit: 10_000,
      },
    ])
  })

  it('reports a negative Saldo Atual with a positive deficit magnitude below the minimum', () => {
    const summary = summarizeSource(
      source({ initialBalance: 0, minimumBalance: 50_000 }),
      [movement({ type: 'EXPENSE', amount: 20_000 })],
    )

    const dashboard = summarizeDashboard([summary], summarizeBudgetPlan(plan()))

    expect(dashboard.sourceDeficits).toEqual([
      {
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: -20_000,
        minimumBalance: 50_000,
        deficit: 70_000,
      },
    ])
  })

  it('reports a total deficit when every source is below its minimum', () => {
    const dashboard = summarizeDashboard(
      [
        source({ initialBalance: 10_000 }),
        source({
          id: 'banco',
          name: 'Banco',
          initialBalance: 0,
          minimumBalance: 30_000,
        }),
      ].map((s) => summarizeSource(s, [])),
      summarizeBudgetPlan(plan()),
    )

    expect(dashboard.totalCurrentBalance).toBe(10_000)
    expect(dashboard.totalFolga).toBe(-40_000)
  })

  it('exposes totalSpentEnvelopes and realizedBalance from BudgetPlanSummary', () => {
    const planSummary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'salary', plannedAmount: 500_000 }),
        ],
        envelopes: [
          envelope({ id: 'market', plannedAmount: 300_000 }),
          envelope({ id: 'health', plannedAmount: 200_000 }),
        ],
      }),
      [
        movement({ incomeCategoryId: 'salary', amount: 600_000 }),
        movement({ type: 'EXPENSE', envelopeId: 'market', amount: 150_000 }),
        movement({ type: 'EXPENSE', envelopeId: 'health', amount: 80_000 }),
      ],
    )

    const dashboard = summarizeDashboard([], planSummary)

    // totalSpentEnvelopes: soma dos gastos dos envelopes (150_000 + 80_000 = 230_000)
    expect(dashboard.totalSpentEnvelopes).toBe(230_000)
    // realizedBalance: renda realizada - gastos realizados (600_000 - 230_000 = 370_000)
    expect(dashboard.realizedBalance).toBe(370_000)
  })

  describe('sources (Fontes de Saldo for Distribuição)', () => {
    it('includes active sources with currentBalance and distanceToMinimum', () => {
      const sources = [
        source({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 20_000,
        }),
        source({
          id: 'banco',
          name: 'Banco',
          initialBalance: 50_000,
          minimumBalance: 10_000,
        }),
      ]
      const movements: FinancialTransaction[] = []
      const planSummary = summarizeBudgetPlan(plan())

      const dashboard = summarizeDashboard(
        sources.map((s) => summarizeSource(s, movements)),
        planSummary,
      )

      expect(dashboard.sources).toHaveLength(2)
      expect(dashboard.sources[0]).toEqual({
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: 100_000,
        distanceToMinimum: 80_000,
      })
      expect(dashboard.sources[1]).toEqual({
        sourceId: 'banco',
        name: 'Banco',
        currentBalance: 50_000,
        distanceToMinimum: 40_000,
      })
    })

    it('orders sources by currentBalance desc then name pt-BR', () => {
      const sources = [
        source({
          id: 'a',
          name: 'Alpha',
          initialBalance: 30_000,
          minimumBalance: 0,
        }),
        source({
          id: 'b',
          name: 'Beta',
          initialBalance: 50_000,
          minimumBalance: 0,
        }),
        source({
          id: 'c',
          name: 'Gamma',
          initialBalance: 50_000,
          minimumBalance: 0,
        }), // tie with Beta
      ]
      const movements: FinancialTransaction[] = []
      const planSummary = summarizeBudgetPlan(plan())

      const dashboard = summarizeDashboard(
        sources.map((s) => summarizeSource(s, movements)),
        planSummary,
      )

      // Order: Beta (50k), Gamma (50k, alphabetical), Alpha (30k)
      expect(dashboard.sources.map((s) => s.name)).toEqual([
        'Beta',
        'Gamma',
        'Alpha',
      ])
    })

    it('includes sources with zero or negative currentBalance', () => {
      const sources = [
        source({
          id: 'pos',
          name: 'Positiva',
          initialBalance: 100_000,
          minimumBalance: 20_000,
        }),
        source({
          id: 'zero',
          name: 'Zerada',
          initialBalance: 0,
          minimumBalance: 0,
        }),
        source({
          id: 'neg',
          name: 'Negativa',
          initialBalance: -50_000,
          minimumBalance: 10_000,
        }),
      ]
      const movements: FinancialTransaction[] = []
      const planSummary = summarizeBudgetPlan(plan())

      const dashboard = summarizeDashboard(
        sources.map((s) => summarizeSource(s, movements)),
        planSummary,
      )

      expect(dashboard.sources).toHaveLength(3)
      expect(dashboard.sources.map((s) => s.name)).toEqual([
        'Positiva',
        'Zerada',
        'Negativa',
      ])
      expect(
        dashboard.sources.find((s) => s.sourceId === 'pos')!.currentBalance,
      ).toBe(100_000)
      expect(
        dashboard.sources.find((s) => s.sourceId === 'zero')!.currentBalance,
      ).toBe(0)
      expect(
        dashboard.sources.find((s) => s.sourceId === 'neg')!.currentBalance,
      ).toBe(-50_000)
      expect(
        dashboard.sources.find((s) => s.sourceId === 'neg')!.distanceToMinimum,
      ).toBe(-60_000)
    })

    it('excludes archived sources', () => {
      const sources = [
        source({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 20_000,
        }),
        source({
          id: 'pote',
          name: 'Pote',
          initialBalance: 500_000,
          minimumBalance: 0,
          isArchived: true,
        }),
      ]
      const movements: FinancialTransaction[] = []
      const planSummary = summarizeBudgetPlan(plan())

      const dashboard = summarizeDashboard(
        sources.map((s) => summarizeSource(s, movements)),
        planSummary,
      )

      expect(dashboard.sources).toHaveLength(1)
      const firstSource = dashboard.sources[0]
      expect(firstSource).toBeDefined()
      expect(firstSource!.sourceId).toBe('carteira')
    })

    it('reflects movements in currentBalance and distanceToMinimum', () => {
      const sources = [
        source({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 20_000,
        }),
        source({
          id: 'banco',
          name: 'Banco',
          initialBalance: 0,
          minimumBalance: 30_000,
        }),
      ]
      const movements = [
        movement({ sourceId: 'carteira', amount: 50_000 }), // income to carteira
        movement({ sourceId: 'banco', amount: 80_000 }), // income to banco
      ]
      const planSummary = summarizeBudgetPlan(plan())

      const dashboard = summarizeDashboard(
        sources.map((s) => summarizeSource(s, movements)),
        planSummary,
      )

      // Carteira: 100_000 + 50_000 = 150_000, distance = 150_000 - 20_000 = 130_000
      // Banco: 0 + 80_000 = 80_000, distance = 80_000 - 30_000 = 50_000
      expect(dashboard.sources).toHaveLength(2)
      expect(dashboard.sources[0]).toEqual({
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: 150_000,
        distanceToMinimum: 130_000,
      })
      expect(dashboard.sources[1]).toEqual({
        sourceId: 'banco',
        name: 'Banco',
        currentBalance: 80_000,
        distanceToMinimum: 50_000,
      })
    })

    it('empty when no active sources', () => {
      const planSummary = summarizeBudgetPlan(plan())
      const dashboard = summarizeDashboard([], planSummary)
      expect(dashboard.sources).toEqual([])
    })
  })
})

describe('summarizeDistribution (Seam B — Distribuição)', () => {
  const baseSources = [
    source({
      id: 'carteira',
      name: 'Carteira',
      initialBalance: 150_000,
      minimumBalance: 20_000,
    }),
    source({
      id: 'banco',
      name: 'Banco',
      initialBalance: 80_000,
      minimumBalance: 30_000,
    }),
    source({ id: 'pote', name: 'Pote', initialBalance: 0, minimumBalance: 0 }),
    source({
      id: 'neg',
      name: 'Negativa',
      initialBalance: -50_000,
      minimumBalance: 10_000,
    }),
  ]
  const basePlan = plan({
    incomeCategories: [
      incomeCategory({ id: 'salary', name: 'Salário', plannedAmount: 500_000 }),
      incomeCategory({ id: 'help', name: 'Ajuda', plannedAmount: 100_000 }),
      incomeCategory({ id: 'zero', name: 'Zerada', plannedAmount: 0 }),
    ],
    envelopes: [
      envelope({ id: 'market', name: 'Mercado', plannedAmount: 300_000 }),
      envelope({ id: 'health', name: 'Saúde', plannedAmount: 200_000 }),
      envelope({ id: 'zero', name: 'Zerado', plannedAmount: 0 }),
    ],
  })
  const movements = [
    movement({ sourceId: 'carteira', amount: 50_000 }),
    movement({ sourceId: 'banco', amount: 20_000 }),
    movement({
      sourceId: 'outra',
      incomeCategoryId: 'salary',
      amount: 450_000,
    }),
    movement({
      sourceId: 'carteira',
      type: 'EXPENSE',
      envelopeId: 'market',
      amount: 50_000,
    }),
    movement({
      sourceId: 'banco',
      type: 'EXPENSE',
      envelopeId: 'health',
      amount: 30_000,
    }), // estouro: health planned=200k, spent=30k -> not over, wait. need spent > planned for over
  ]

  function makeDashboard() {
    const sourceSummaries = baseSources.map((s) =>
      summarizeSource(s, movements),
    )
    const planSummary = summarizeBudgetPlan(basePlan, movements)
    return summarizeDashboard(sourceSummaries, planSummary)
  }

  it('cut=sources — only positive balances in donut; zeros and negatives in list', () => {
    const dash = makeDashboard()
    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'sources',
    )

    // Só saldos positivos entram no donut
    const inDonut = items.filter((i) => i.inDonut)
    const donutNames = inDonut.map((i) => i.name).sort()
    expect(donutNames).toEqual(['Banco', 'Carteira'])
    const carteira = inDonut.find((i) => i.name === 'Carteira')!
    const banco = inDonut.find((i) => i.name === 'Banco')!
    // Carteira: 150k initial + 50k income - 50k expense = 150k
    // Banco: 80k initial + 20k income - 30k expense = 70k
    // Total = 220k
    expect(carteira.value).toBe(150_000)
    expect(banco.value).toBe(70_000)
    expect(carteira.participation).toBeCloseTo(68.2, 1) // 150/220 * 100
    expect(banco.participation).toBeCloseTo(31.8, 1) // 70/220 * 100
    inDonut.forEach((i) => {
      expect(i.marker).toBe('none')
    })

    // Zeros e negativos ficam na lista, com participação 0
    const inList = items.filter((i) => !i.inDonut)
    const listNames = inList.map((i) => i.name).sort()
    expect(listNames).toEqual(['Negativa', 'Pote'])
    inList.forEach((i) => {
      expect(i.participation).toBe(0)
    })
    // Negativa: initialBalance=-50k, min=10k -> distanceToMinimum=-60k -> 'negative'
    expect(inList.find((i) => i.name === 'Negativa')!.marker).toBe('negative')
    // Pote: saldo zero e mínimo zero -> sem marcador
    expect(inList.find((i) => i.name === 'Pote')!.marker).toBe('none')
  })

  it('cut=sources — zero balance below minimum stays in list with below-minimum marker', () => {
    const zeroBelow = source({
      id: 'zero-below',
      name: 'Zerada Abaixo',
      initialBalance: 0,
      minimumBalance: 20_000,
    })
    const dash = summarizeDashboard(
      [summarizeSource(zeroBelow, [])],
      summarizeBudgetPlan(plan(), []),
    )
    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'sources',
    )

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      name: 'Zerada Abaixo',
      value: 0,
      participation: 0,
      marker: 'below-minimum',
      inDonut: false,
    })
  })

  it('cut=sources — "Fora do gráfico" line when any negative balance', () => {
    const dash = makeDashboard()
    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'sources',
    )
    const hasNegative = items.some((i) => i.marker === 'negative')
    expect(hasNegative).toBe(true)
  })

  it('cut=envelopes — only planned>0 in donut, zero hidden, overflow marker', () => {
    // Create a dashboard with health envelope having small planned amount so 30k expense makes it over budget
    const sourceSummaries = baseSources.map((s) =>
      summarizeSource(s, movements),
    )
    const planWithSmallHealth = plan({
      incomeCategories: basePlan.incomeCategories,
      envelopes: [
        envelope({ id: 'market', name: 'Mercado', plannedAmount: 300_000 }),
        envelope({ id: 'health', name: 'Saúde', plannedAmount: 20_000 }), // small so 30k expense = over budget
        envelope({ id: 'zero', name: 'Zerado', plannedAmount: 0 }),
      ],
    })
    const planSummary = summarizeBudgetPlan(planWithSmallHealth, movements)
    const dash = summarizeDashboard(sourceSummaries, planSummary)

    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'envelopes',
    )

    const inDonut = items.filter((i) => i.inDonut)
    expect(inDonut.map((i) => i.name)).toEqual(['Mercado', 'Saúde'])
    expect(inDonut[0]!.value).toBe(300_000)
    expect(inDonut[1]!.value).toBe(20_000)
    expect(inDonut[0]!.participation).toBeCloseTo(93.8, 1) // 300/320 * 100
    expect(inDonut[1]!.participation).toBeCloseTo(6.3, 1) // 20/320 * 100
    expect(inDonut.find((i) => i.name === 'Mercado')!.marker).toBe('none')
    expect(inDonut.find((i) => i.name === 'Saúde')!.marker).toBe('overflow') // 30k > 20k

    // Zero hidden entirely
    const allNames = items.map((i) => i.name)
    expect(allNames).not.toContain('Zerado')
  })

  it('cut=incomes — only planned>0 in donut, zero hidden, no marker', () => {
    const dash = makeDashboard()
    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'incomes',
    )

    const inDonut = items.filter((i) => i.inDonut)
    expect(inDonut.map((i) => i.name)).toEqual(['Salário', 'Ajuda'])
    expect(inDonut[0]!.value).toBe(500_000)
    expect(inDonut[1]!.value).toBe(100_000)
    expect(inDonut[0]!.participation).toBeCloseTo(83.3, 1)
    expect(inDonut[1]!.participation).toBeCloseTo(16.7, 1)
    inDonut.forEach((i) => {
      expect(i.marker).toBe('none')
    })

    // Zero hidden
    const allNames = items.map((i) => i.name)
    expect(allNames).not.toContain('Zerada')
  })

  it('participation sums to ~100 (no artificial adjustment)', () => {
    const dash = makeDashboard()
    const sourcesItems = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'sources',
    )
    const envelopesItems = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'envelopes',
    )
    const incomesItems = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'incomes',
    )

    const sumSources = sourcesItems
      .filter((i) => i.inDonut)
      .reduce((s, i) => s + i.participation, 0)
    const sumEnvelopes = envelopesItems
      .filter((i) => i.inDonut)
      .reduce((s, i) => s + i.participation, 0)
    const sumIncomes = incomesItems
      .filter((i) => i.inDonut)
      .reduce((s, i) => s + i.participation, 0)

    expect(sumSources).toBeCloseTo(100, 1)
    expect(sumEnvelopes).toBeCloseTo(100, 1)
    expect(sumIncomes).toBeCloseTo(100, 1)
  })

  it('ordering by value desc then name pt-BR', () => {
    // Tie on value, alphabetical pt-BR
    const sources = [
      source({
        id: 'a',
        name: 'Alpha',
        initialBalance: 100_000,
        minimumBalance: 0,
      }),
      source({
        id: 'b',
        name: 'Beta',
        initialBalance: 100_000,
        minimumBalance: 0,
      }),
      source({
        id: 'c',
        name: 'Gama',
        initialBalance: 50_000,
        minimumBalance: 0,
      }),
    ]
    const sourceSummaries = sources.map((s) => summarizeSource(s, []))
    const planSummary = summarizeBudgetPlan(plan())
    const dash = summarizeDashboard(sourceSummaries, planSummary)

    const items = summarizeDistribution(
      dash.sources,
      dash.envelopes,
      dash.incomes,
      'sources',
    )
    const inDonut = items.filter((i) => i.inDonut).map((i) => i.name)
    expect(inDonut).toEqual(['Alpha', 'Beta', 'Gama']) // Alpha < Beta pt-BR, both 100k
  })
})
