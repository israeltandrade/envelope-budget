import type { Cents } from './money'

/**
 * A planned line of the current Período. Envelopes and Income Categories
 * share the same shape: a unique name and a planned amount (GLOSSARY).
 */
export interface PlannedItem {
  id: string
  name: string
  plannedAmount: Cents
  isArchived: boolean
}

/** Planned income source (GLOSSARY: Categoria de Receita). */
export interface IncomeCategory extends PlannedItem {}

/** Planned spending ceiling (GLOSSARY: Envelope). */
export interface ExpenseEnvelope extends PlannedItem {}

/**
 * Conceptual BudgetPlan seam (ADR-0005): the plan is a set of targets for
 * one Período. The MVP keeps a single current-period snapshot.
 */
export interface BudgetPlan {
  period: string
  incomeCategories: readonly IncomeCategory[]
  envelopes: readonly ExpenseEnvelope[]
}
