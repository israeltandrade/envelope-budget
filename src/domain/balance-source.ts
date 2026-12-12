import type { Cents } from './money'

/** A place where money is kept (GLOSSARY: Fonte de Saldo). */
export interface BalanceSource {
  id: string
  name: string
  initialBalance: Cents
  minimumBalance: Cents
  isArchived: boolean
}

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER'

/**
 * A dated operation that affects a Balance Source. Amounts are always
 * positive; the transaction type determines the accounting sign (ADR-0006).
 */
export interface FinancialTransaction {
  id: string
  date: string
  description: string
  type: TransactionType
  amount: Cents
  sourceId: string
  destinationSourceId?: string
  incomeCategoryId?: string
  envelopeId?: string
  isArchived: boolean
  createdAt?: number
}
