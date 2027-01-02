import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type {
  ExpenseEnvelope,
  IncomeCategory,
  PlannedItem,
} from '../domain/plan'
import type { ToolboxNote } from '../domain/toolbox-note'

/**
 * Repository port. Archiving is the default removal operation; permanent
 * deletion is a separate, archived-only operation (ADR-0008) exposed by
 * `PurgeRepository`.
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

/**
 * Toolbox note repository port (ADR-0013, Decisão #37). `key` is the
 * canonical note key; `save` is an upsert (last-write-wins).
 */
export interface ToolboxNoteRepository {
  get(key: string): Promise<ToolboxNote | undefined>
  save(note: ToolboxNote): Promise<void>
  remove(key: string): Promise<void>
  /** All notes (there is no archive flag for notes). */
  listAll(): Promise<ToolboxNote[]>
}

/** Kinds that can be permanently deleted once archived (ADR-0008). */
export type PurgeTargetKind =
  'balanceSource' | 'incomeCategory' | 'expenseEnvelope' | 'transaction'

export interface PurgeTarget {
  kind: PurgeTargetKind
  id: string
}

/**
 * Permanent-deletion port. The service computes the cascade; the adapter
 * must remove the target and every listed Movimentação atomically —
 * all-or-nothing (ADR-0008).
 */
export interface PurgeRepository {
  purge(target: PurgeTarget, transactionIds: readonly string[]): Promise<void>
  /**
   * Permanently removes exactly the listed Movimentações in one atomic
   * transaction. The adapter revalidates every id inside the transaction;
   * if any is missing it deletes nothing and resolves `false`.
   */
  purgeTransactions(transactionIds: readonly string[]): Promise<boolean>
}

/** Every entity kind that composes a Backup, mirroring the Dexie tables (Q7/#10). */
export type EntityKind =
  'balanceSources' | 'incomeCategories' | 'expenseEnvelopes' | 'transactions'

/** All app records as plain arrays — the payload inside a Backup (Q2/#10: archived included). */
export interface BackupData {
  balanceSources: BalanceSource[]
  incomeCategories: IncomeCategory[]
  expenseEnvelopes: ExpenseEnvelope[]
  transactions: FinancialTransaction[]
  /** Optional root collection (v2-compatible); absent reads as `[]` (ADR-0013). */
  toolboxNotes?: ToolboxNote[]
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

/**
 * Reset scope — which group of entities to zero.
 * - `general`: all 5 tables (balanceSources, incomeCategories, expenseEnvelopes, transactions, toolboxNotes)
 * - `envelopes`: expenseEnvelopes + cascaded transactions
 * - `incomeCategories`: incomeCategories + cascaded transactions
 * - `periodPlanning`: UPDATE plannedAmount=0 on incomeCategories + expenseEnvelopes (no entity deletion)
 * - `movements`: transactions
 * Fontes de Saldo only in `general`. Dashboard never. toolboxNotes only in `general`.
 * (ADR-0022)
 */
export type ResetScope =
  'general' | 'envelopes' | 'incomeCategories' | 'periodPlanning' | 'movements'

/** Direct + cascade counts for a given scope. */
export interface ResetCounts {
  /** Direct count of the target entity/entities for this scope. */
  direct: number
  /** Cascade count (dependent transactions). Zero for periodPlanning and movements. */
  cascade: number
}

/** Um trecho do aviso de Reset, com ou sem ênfase. */
export interface ResetWarningSegment {
  text: string
  emphasis: boolean
}

/** Impact preview returned by ResetService.preview(). */
export interface ResetImpact {
  scope: ResetScope
  counts: ResetCounts
  /** Human-readable warning (plain text) for the confirmation modal. */
  warning: string
  /** Structured warning segments for rich JSX rendering in the modal. */
  warningSegments: ResetWarningSegment[]
}

/**
 * Reset port. The service (Seam A) owns scope logic and counts; the adapter
 * (Seam C) executes the wipe atomically — all-or-nothing per scope
 * (precedent: DexieBackupRepository.importAll).
 */
export interface ResetRepository {
  /**
   * Returns direct + cascade counts for the given scope.
   * Read transaction only.
   */
  countScope(scope: ResetScope): Promise<ResetCounts>

  /**
   * Atomically wipes the given scope.
   * Single 'rw' transaction — either everything is removed or nothing.
   */
  wipeScope(scope: ResetScope): Promise<void>
}
