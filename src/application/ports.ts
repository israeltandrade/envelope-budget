import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type {
  ExpenseEnvelope,
  IncomeCategory,
  PlannedItem,
} from '../domain/plan'

/**
 * Repository port. There is deliberately no delete operation:
 * entities with history are archived, never physically removed.
 */
export interface BalanceSourceRepository {
  add(source: BalanceSource): Promise<void>
  save(source: BalanceSource): Promise<void>
  findById(id: string): Promise<BalanceSource | undefined>
  listAll(): Promise<BalanceSource[]>
}

/** Read-only transaction port used to derive balances. */
export interface TransactionRepository {
  listAll(): Promise<FinancialTransaction[]>
}

/** Repository port shared by planned items (income and envelopes). */
export interface PlannedItemRepository<T extends PlannedItem> {
  add(item: T): Promise<void>
  save(item: T): Promise<void>
  findById(id: string): Promise<T | undefined>
  listAll(): Promise<T[]>
}

export type IncomeCategoryRepository = PlannedItemRepository<IncomeCategory>
export type ExpenseEnvelopeRepository = PlannedItemRepository<ExpenseEnvelope>
