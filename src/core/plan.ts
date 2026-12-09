import type { Cents } from '../domain/money'
import type {
  BudgetPlan,
  ExpenseEnvelope,
  IncomeCategory,
  PlannedItem,
} from '../domain/plan'

/**
 * Pure BudgetPlan calculations (ADR-0002 / ADR-0005). No React,
 * no persistence; the application feeds a plan snapshot in.
 */

export interface PlannedLine<T extends PlannedItem> {
  item: T
  /** Exact fraction in [0, 1] of its own type total (ADR-0003). */
  share: number
}

export interface BudgetPlanSummary {
  period: string
  incomeCategories: PlannedLine<IncomeCategory>[]
  envelopes: PlannedLine<ExpenseEnvelope>[]
  totalPlannedIncome: Cents
  totalPlannedEnvelopes: Cents
  /** Planned income minus planned envelopes (GLOSSARY: Balanço Planejado). */
  plannedBalance: Cents
}

/** Zero-safe participation of an amount in its own total. */
export function plannedShare(amount: Cents, total: Cents): number {
  return total === 0 ? 0 : amount / total
}

function activeTotal(items: readonly PlannedItem[]): Cents {
  return items.reduce(
    (total, item) => (item.isArchived ? total : total + item.plannedAmount),
    0,
  )
}

function withShares<T extends PlannedItem>(
  items: readonly T[],
  total: Cents,
): PlannedLine<T>[] {
  return items.map((item) => ({
    item,
    share: item.isArchived ? 0 : plannedShare(item.plannedAmount, total),
  }))
}

export function summarizeBudgetPlan(plan: BudgetPlan): BudgetPlanSummary {
  const totalPlannedIncome = activeTotal(plan.incomeCategories)
  const totalPlannedEnvelopes = activeTotal(plan.envelopes)

  return {
    period: plan.period,
    incomeCategories: withShares(plan.incomeCategories, totalPlannedIncome),
    envelopes: withShares(plan.envelopes, totalPlannedEnvelopes),
    totalPlannedIncome,
    totalPlannedEnvelopes,
    plannedBalance: totalPlannedIncome - totalPlannedEnvelopes,
  }
}
