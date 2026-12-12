import { describe, expect, it } from 'vitest'

import type {
  BudgetPlan,
  ExpenseEnvelope,
  IncomeCategory,
} from '../domain/plan'
import { makeTransaction } from '../test/factories'
import { plannedShare, summarizeBudgetPlan } from './plan'

function incomeCategory(
  overrides: Partial<IncomeCategory> = {},
): IncomeCategory {
  return {
    id: 'income-1',
    name: 'Salário',
    plannedAmount: 300_000,
    isArchived: false,
    ...overrides,
  }
}

function envelope(overrides: Partial<ExpenseEnvelope> = {}): ExpenseEnvelope {
  return {
    id: 'envelope-1',
    name: 'Mercado',
    plannedAmount: 100_000,
    isArchived: false,
    ...overrides,
  }
}

function plan(overrides: Partial<BudgetPlan> = {}): BudgetPlan {
  return {
    period: '2026-12',
    incomeCategories: [],
    envelopes: [],
    ...overrides,
  }
}

describe('plan core (Seam B)', () => {
  it('reports an empty plan with zero totals and balance', () => {
    expect(summarizeBudgetPlan(plan())).toEqual({
      period: '2026-12',
      incomeCategories: [],
      envelopes: [],
      totalPlannedIncome: 0,
      totalPlannedEnvelopes: 0,
      plannedBalance: 0,
      totalRealizedIncome: 0,
      totalSpentEnvelopes: 0,
      realizedBalance: 0,
    })
  })

  it('sums planned income, planned envelopes and the planned balance', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'salary', plannedAmount: 500_000 }),
          incomeCategory({ id: 'sales', plannedAmount: 100_000 }),
        ],
        envelopes: [
          envelope({ id: 'market', plannedAmount: 200_000 }),
          envelope({ id: 'rent', plannedAmount: 150_000 }),
        ],
      }),
    )

    expect(summary.totalPlannedIncome).toBe(600_000)
    expect(summary.totalPlannedEnvelopes).toBe(350_000)
    expect(summary.plannedBalance).toBe(250_000)
  })

  it('reports a negative planned balance when envelopes exceed income', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [incomeCategory({ plannedAmount: 100_000 })],
        envelopes: [envelope({ plannedAmount: 150_000 })],
      }),
    )

    expect(summary.plannedBalance).toBe(-50_000)
  })

  it('computes each item share of its own total as an exact fraction', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'salary', plannedAmount: 300_000 }),
          incomeCategory({ id: 'sales', plannedAmount: 200_000 }),
        ],
        envelopes: [
          envelope({ id: 'market', plannedAmount: 100_000 }),
          envelope({ id: 'rent', plannedAmount: 50_000 }),
        ],
      }),
    )

    expect(summary.incomeCategories).toMatchObject([
      { item: { id: 'salary' }, share: 0.6 },
      { item: { id: 'sales' }, share: 0.4 },
    ])
    expect(summary.envelopes).toMatchObject([
      { item: { id: 'market' }, share: 2 / 3 },
      { item: { id: 'rent' }, share: 1 / 3 },
    ])
  })

  it('is zero-safe when a total is zero', () => {
    expect(plannedShare(0, 0)).toBe(0)

    const summary = summarizeBudgetPlan(
      plan({ incomeCategories: [incomeCategory({ plannedAmount: 0 })] }),
    )

    expect(summary.incomeCategories[0]?.share).toBe(0)
  })

  it('starts each envelope with zero spent and a full remaining balance', () => {
    const summary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ plannedAmount: 100_000 })] }),
    )

    expect(summary.envelopes[0]).toMatchObject({
      spent: 0,
      remaining: 100_000,
      consumedShare: 0,
      overBudget: 0,
    })
  })

  it('sums expenses into each envelope spent and remaining amounts', () => {
    const summary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ id: 'market', plannedAmount: 100_000 })] }),
      [
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 40_000,
        }),
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 10_000,
        }),
      ],
    )

    expect(summary.envelopes[0]).toMatchObject({
      spent: 50_000,
      remaining: 50_000,
      consumedShare: 0.5,
      overBudget: 0,
    })
  })

  it('reports the over-budget amount and a negative remaining balance', () => {
    const summary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ plannedAmount: 100_000 })] }),
      [
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'envelope-1',
          amount: 120_000,
        }),
      ],
    )

    expect(summary.envelopes[0]).toMatchObject({
      spent: 120_000,
      remaining: -20_000,
      consumedShare: 1.2,
      overBudget: 20_000,
    })
  })

  it('returns a null consumed share when the envelope has no planned amount', () => {
    const summary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ plannedAmount: 0 })] }),
      [
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'envelope-1',
          amount: 5_000,
        }),
      ],
    )

    expect(summary.envelopes[0]).toMatchObject({
      spent: 5_000,
      remaining: -5_000,
      consumedShare: null,
      overBudget: 5_000,
    })
  })

  it('ignores transfers, income and expenses of other envelopes in the spent total', () => {
    const summary = summarizeBudgetPlan(
      plan({ envelopes: [envelope({ id: 'market', plannedAmount: 100_000 })] }),
      [
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 10_000,
        }),
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'other',
          amount: 90_000,
        }),
        makeTransaction({
          type: 'INCOME',
          envelopeId: 'market',
          amount: 70_000,
        }),
        makeTransaction({
          type: 'TRANSFER',
          envelopeId: 'market',
          sourceId: 'wallet',
          destinationSourceId: 'bank',
          amount: 40_000,
        }),
        makeTransaction({ type: 'EXPENSE', amount: 30_000 }),
      ],
    )

    expect(summary.envelopes[0]).toMatchObject({ spent: 10_000 })
  })

  it('sums income into each category realized and occasions', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'salary', plannedAmount: 300_000 }),
        ],
      }),
      [
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'salary',
          amount: 200_000,
        }),
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'salary',
          amount: 100_000,
        }),
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'other',
          amount: 90_000,
        }),
        makeTransaction({
          type: 'EXPENSE',
          incomeCategoryId: 'salary',
          amount: 50_000,
        }),
      ],
    )

    expect(summary.incomeCategories[0]).toMatchObject({
      realized: 300_000,
      occasions: 2,
      realizedShare: 1,
    })
  })

  it('returns a null realized share when the category has no planned amount', () => {
    const summary = summarizeBudgetPlan(
      plan({ incomeCategories: [incomeCategory({ plannedAmount: 0 })] }),
      [
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'income-1',
          amount: 5_000,
        }),
      ],
    )

    expect(summary.incomeCategories[0]).toMatchObject({
      realized: 5_000,
      occasions: 1,
      realizedShare: null,
    })
  })

  it('reports realized totals and per-item realized values', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'salary', plannedAmount: 300_000 }),
        ],
        envelopes: [envelope({ id: 'market', plannedAmount: 100_000 })],
      }),
      [
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'salary',
          amount: 250_000,
        }),
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 40_000,
        }),
      ],
    )

    expect(summary.totalRealizedIncome).toBe(250_000)
    expect(summary.totalSpentEnvelopes).toBe(40_000)
    expect(summary.realizedBalance).toBe(210_000)
    expect(summary.incomeCategories[0]).toMatchObject({ realized: 250_000 })
    expect(summary.envelopes[0]).toMatchObject({ spent: 40_000 })
  })

  it('reports a negative realized balance when spending exceeds income', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [incomeCategory({ id: 'salary' })],
        envelopes: [envelope({ id: 'market' })],
      }),
      [
        makeTransaction({
          type: 'INCOME',
          incomeCategoryId: 'salary',
          amount: 100_000,
        }),
        makeTransaction({
          type: 'EXPENSE',
          envelopeId: 'market',
          amount: 140_000,
        }),
      ],
    )

    expect(summary.realizedBalance).toBe(-40_000)
  })

  it('keeps archived items out of the totals and gives them no share', () => {
    const summary = summarizeBudgetPlan(
      plan({
        incomeCategories: [
          incomeCategory({ id: 'active', plannedAmount: 100_000 }),
          incomeCategory({
            id: 'archived',
            plannedAmount: 900_000,
            isArchived: true,
          }),
        ],
        envelopes: [
          envelope({ id: 'active-envelope', plannedAmount: 40_000 }),
          envelope({
            id: 'archived-envelope',
            plannedAmount: 500_000,
            isArchived: true,
          }),
        ],
      }),
    )

    expect(summary.totalPlannedIncome).toBe(100_000)
    expect(summary.totalPlannedEnvelopes).toBe(40_000)
    expect(summary.incomeCategories).toMatchObject([
      { item: { id: 'active' }, share: 1 },
      { item: { id: 'archived' }, share: 0 },
    ])
    expect(summary.envelopes).toMatchObject([
      { item: { id: 'active-envelope' }, share: 1 },
      { item: { id: 'archived-envelope' }, share: 0 },
    ])
  })
})
