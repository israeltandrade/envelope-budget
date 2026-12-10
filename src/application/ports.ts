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
  /** All Fontes, archived included; active views filter at the service layer. */
  listAll(): Promise<BalanceSource[]>
}

/** Transaction port used both to derive balances and to record Movimentações. */
export interface TransactionRepository {
  add(transaction: FinancialTransaction): Promise<void>
  save(transaction: FinancialTransaction): Promise<void>
  /**
   * Archive a transaction (soft delete). Movimentações are dated entries
   * that can be archived to preserve history while removing from active view.
   */
  archive(id: string): Promise<void>
  /**
   * Unarchive a previously archived transaction.
   */
  unarchive(id: string): Promise<void>
  /** All Movimentações, archived included; active views filter at the service layer. */
  listAll(): Promise<FinancialTransaction[]>
}

/** Repository port shared by planned items (income and envelopes). */
export interface PlannedItemRepository<T extends PlannedItem> {
  add(item: T): Promise<void>
  save(item: T): Promise<void>
  findById(id: string): Promise<T | undefined>
  /** All items, archived included; active views filter at the service layer. */
  listAll(): Promise<T[]>
}

export type IncomeCategoryRepository = PlannedItemRepository<IncomeCategory>
export type ExpenseEnvelopeRepository = PlannedItemRepository<ExpenseEnvelope>

/** Every entity kind that composes a Backup, mirroring the Dexie tables (Q7/#10). */
export type EntityKind =
  | 'balanceSources'
  | 'incomeCategories'
  | 'expenseEnvelopes'
  | 'transactions'

/** All app records as plain arrays — the payload inside a Backup (Q2/#10: archived included). */
export interface BackupData {
  balanceSources: BalanceSource[]
  incomeCategories: IncomeCategory[]
  expenseEnvelopes: ExpenseEnvelope[]
  transactions: FinancialTransaction[]
}

/**
 * Backup port (Q13/#10): the whole app state as plain data. The adapter
 * (Seam C) makes `importAll` transactional — all-or-nothing wipe+load —
 * while the service (Seam A) owns the file schema validation.
 */
export interface BackupRepository {
  exportAll(): Promise<BackupData>
  importAll(data: BackupData): Promise<void>
}
