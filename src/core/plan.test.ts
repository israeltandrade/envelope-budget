import { describe, expect, it } from 'vitest'

import type {
  BudgetPlan,
  ExpenseEnvelope,
  IncomeCategory,
} from '../domain/plan'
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
