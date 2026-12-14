import type { FinancialTransaction } from '../domain/balance-source'
import type { Cents } from '../domain/money'
import type {
  BudgetPlan,
  ExpenseEnvelope,
  IncomeCategory,
  PlannedItem,
} from '../domain/plan'

/**
 * Pure BudgetPlan calculations (ADR-0002 / ADR-0005). No React,
 * no persistence; the application feeds a plan snapshot and the
 * Movimentações of the period in.
 */

export interface PlannedLine<T extends PlannedItem> {
  item: T
  /** Exact fraction in [0, 1] of its own type total (ADR-0003). */
  share: number
  /** Number of Movimentações referencing this item (GLOSSARY: Ocasiões). */
  occasions: number
  /**
   * Active Movimentações referencing this item in any Período
   * (GLOSSARY: Movimentações vinculadas).
   */
  movementCount: number
}

export interface IncomeLine extends PlannedLine<IncomeCategory> {
  /** Realized amount accumulated from INCOME Movimentações. */
  realized: Cents
  /** Realized over planned, or null when the planned amount is zero. */
  realizedShare: number | null
}

export interface EnvelopeLine extends PlannedLine<ExpenseEnvelope> {
  /** Amount spent from EXPENSE Movimentações. */
  spent: Cents
  /** Planned amount minus spent; negative means Estouro. */
  remaining: Cents
  /** Spent over planned, or null when the planned amount is zero. */
  consumedShare: number | null
  /** How much was spent beyond the planned ceiling (never negative). */
  overBudget: Cents
}

export interface BudgetPlanSummary {
  period: string
  incomeCategories: IncomeLine[]
  envelopes: EnvelopeLine[]
  totalPlannedIncome: Cents
  totalPlannedEnvelopes: Cents
  /** Planned income minus planned envelopes (GLOSSARY: Balanço Planejado). */
  plannedBalance: Cents
  totalRealizedIncome: Cents
  totalSpentEnvelopes: Cents
  /** Realized income minus realized spending (GLOSSARY: Balanço Realizado). */
  realizedBalance: Cents
}

interface Realized {
  total: Cents
  occasions: number
}

const NO_REALIZED: Realized = { total: 0, occasions: 0 }

/** Zero-safe participation of an amount in its own total. */
export function plannedShare(amount: Cents, total: Cents): number {
  return total === 0 ? 0 : amount / total
}

/**
 * Checks if a Receita has **Excedente** (realized >= planned with planned > 0).
 * Mirrors the "Estouro" concept for Envelopes but positive.
 * Pure domain predicate — no React, no formatting.
 */
export function isExcedente(planned: Cents, realized: Cents): boolean {
  return planned > 0 && realized >= planned
}

function activeTotal(items: readonly PlannedItem[]): Cents {
  return items.reduce(
    (total, item) => (item.isArchived ? total : total + item.plannedAmount),
    0,
  )
}

function groupByReference(
  transactions: readonly FinancialTransaction[],
  type: FinancialTransaction['type'],
  reference: (transaction: FinancialTransaction) => string | undefined,
): Map<string, Realized> {
  const grouped = new Map<string, Realized>()

  for (const transaction of transactions) {
    const id = reference(transaction)
    if (transaction.type !== type || id === undefined) {
      continue
    }

    const current = grouped.get(id) ?? { total: 0, occasions: 0 }
    grouped.set(id, {
      total: current.total + transaction.amount,
      occasions: current.occasions + 1,
    })
  }

  return grouped
}

function realizedIncome(
  transactions: readonly FinancialTransaction[],
): Map<string, Realized> {
  return groupByReference(
    transactions,
    'INCOME',
    (transaction) => transaction.incomeCategoryId,
  )
}

function realizedExpenses(
  transactions: readonly FinancialTransaction[],
): Map<string, Realized> {
  return groupByReference(
    transactions,
    'EXPENSE',
    (transaction) => transaction.envelopeId,
  )
}

/** Counts Movimentações per reference, without summing amounts. */
function countByReference(
  transactions: readonly FinancialTransaction[],
  type: FinancialTransaction['type'],
  reference: (transaction: FinancialTransaction) => string | undefined,
): Map<string, number> {
  const counts = new Map<string, number>()

  for (const transaction of transactions) {
    const id = reference(transaction)
    if (transaction.type !== type || id === undefined) {
      continue
    }

    counts.set(id, (counts.get(id) ?? 0) + 1)
  }

  return counts
}

function incomeLine(
  item: IncomeCategory,
  totalPlanned: Cents,
  realized: Realized,
  movementCount: number,
): IncomeLine {
  return {
    item,
    share: item.isArchived ? 0 : plannedShare(item.plannedAmount, totalPlanned),
    realized: realized.total,
    occasions: realized.occasions,
    movementCount,
    realizedShare:
      item.plannedAmount === 0 ? null : realized.total / item.plannedAmount,
  }
}

function envelopeLine(
  item: ExpenseEnvelope,
  totalPlanned: Cents,
  spent: Realized,
  movementCount: number,
): EnvelopeLine {
  return {
    item,
    share: item.isArchived ? 0 : plannedShare(item.plannedAmount, totalPlanned),
    occasions: spent.occasions,
    movementCount,
    spent: spent.total,
    remaining: item.plannedAmount - spent.total,
    consumedShare:
      item.plannedAmount === 0 ? null : spent.total / item.plannedAmount,
    overBudget: Math.max(0, spent.total - item.plannedAmount),
  }
}

function activeRealized(
  items: readonly PlannedItem[],
  realized: Map<string, Realized>,
): Cents {
  return items.reduce(
    (total, item) =>
      item.isArchived
        ? total
        : total + (realized.get(item.id) ?? NO_REALIZED).total,
    0,
  )
}

export function summarizeBudgetPlan(
  plan: BudgetPlan,
  transactions: readonly FinancialTransaction[] = [],
  /** All active Movimentações, including other Períodos, for linked counts. */
  linkedTransactions: readonly FinancialTransaction[] = transactions,
): BudgetPlanSummary {
  const totalPlannedIncome = activeTotal(plan.incomeCategories)
  const totalPlannedEnvelopes = activeTotal(plan.envelopes)
  const incomeRealized = realizedIncome(transactions)
  const envelopeSpent = realizedExpenses(transactions)
  const incomeMovementCounts = countByReference(
    linkedTransactions,
    'INCOME',
    (transaction) => transaction.incomeCategoryId,
  )
  const envelopeMovementCounts = countByReference(
    linkedTransactions,
    'EXPENSE',
    (transaction) => transaction.envelopeId,
  )

  const totalRealizedIncome = activeRealized(
    plan.incomeCategories,
    incomeRealized,
  )
  const totalSpentEnvelopes = activeRealized(plan.envelopes, envelopeSpent)

  return {
    period: plan.period,
    incomeCategories: plan.incomeCategories.map((item) =>
      incomeLine(
        item,
        totalPlannedIncome,
        incomeRealized.get(item.id) ?? NO_REALIZED,
        incomeMovementCounts.get(item.id) ?? 0,
      ),
    ),
    envelopes: plan.envelopes.map((item) =>
      envelopeLine(
        item,
        totalPlannedEnvelopes,
        envelopeSpent.get(item.id) ?? NO_REALIZED,
        envelopeMovementCounts.get(item.id) ?? 0,
      ),
    ),
    totalPlannedIncome,
    totalPlannedEnvelopes,
    plannedBalance: totalPlannedIncome - totalPlannedEnvelopes,
    totalRealizedIncome,
    totalSpentEnvelopes,
    realizedBalance: totalRealizedIncome - totalSpentEnvelopes,
  }
}
