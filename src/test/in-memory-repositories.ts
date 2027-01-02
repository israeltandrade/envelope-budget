import type {
  BalanceSourceRepository,
  BackupData,
  BackupRepository,
  PlannedItemRepository,
  PurgeRepository,
  PurgeTarget,
  ResetCounts,
  ResetRepository,
  ResetScope,
  TransactionRepository,
  ToolboxNoteRepository,
} from '../application/ports'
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

export class InMemoryBalanceSourceRepository
  implements BalanceSourceRepository
{
  private readonly items = new Map<string, BalanceSource>()

  async add(source: BalanceSource): Promise<void> {
    this.items.set(source.id, { ...source })
  }

  async save(source: BalanceSource): Promise<void> {
    this.items.set(source.id, { ...source })
  }

  async findById(id: string): Promise<BalanceSource | undefined> {
    const found = this.items.get(id)
    return found === undefined ? undefined : { ...found }
  }

  async listAll(): Promise<BalanceSource[]> {
    return [...this.items.values()].map((source) => ({ ...source }))
  }

  async remove(id: string): Promise<void> {
    this.items.delete(id)
  }

  seed(sources: readonly BalanceSource[]): void {
    for (const source of sources) {
      this.items.set(source.id, { ...source })
    }
  }

  clear(): void {
    this.items.clear()
  }
}

export class InMemoryPlannedItemRepository<T extends PlannedItem>
  implements PlannedItemRepository<T>
{
  private readonly items = new Map<string, T>()

  async add(item: T): Promise<void> {
    this.items.set(item.id, { ...item })
  }

  async save(item: T): Promise<void> {
    this.items.set(item.id, { ...item })
  }

  async findById(id: string): Promise<T | undefined> {
    const found = this.items.get(id)
    return found === undefined ? undefined : { ...found }
  }

  async listAll(): Promise<T[]> {
    return [...this.items.values()].map((item) => ({ ...item }))
  }

  async remove(id: string): Promise<void> {
    this.items.delete(id)
  }

  seed(items: readonly T[]): void {
    for (const item of items) {
      this.items.set(item.id, { ...item })
    }
  }

  clear(): void {
    this.items.clear()
  }
}

export class InMemoryTransactionRepository implements TransactionRepository {
  private items: FinancialTransaction[] = []

  async add(transaction: FinancialTransaction): Promise<void> {
    this.items.push({ ...transaction })
  }

  async save(transaction: FinancialTransaction): Promise<void> {
    const index = this.items.findIndex((entry) => entry.id === transaction.id)
    if (index === -1) {
      this.items.push({ ...transaction })
      return
    }
    this.items[index] = { ...transaction }
  }

  async archive(id: string): Promise<void> {
    const index = this.items.findIndex((entry) => entry.id === id)
    if (index !== -1) {
      const current = this.items[index]!
      this.items[index] = { ...current, isArchived: true }
    }
  }

  async unarchive(id: string): Promise<void> {
    const index = this.items.findIndex((entry) => entry.id === id)
    if (index !== -1) {
      const current = this.items[index]!
      this.items[index] = { ...current, isArchived: false }
    }
  }

  async listAll(): Promise<FinancialTransaction[]> {
    return this.items.map((transaction) => ({ ...transaction }))
  }

  async removeMany(ids: readonly string[]): Promise<void> {
    const doomed = new Set(ids)
    this.items = this.items.filter((transaction) => !doomed.has(transaction.id))
  }

  seed(transactions: readonly FinancialTransaction[]): void {
    this.items = transactions.map((transaction) => ({
      ...transaction,
      isArchived: transaction.isArchived ?? false,
    }))
  }

  clear(): void {
    this.items = []
  }
}

/**
 * In-memory PurgeRepository (ADR-0008). Mirrors the Dexie adapter: remove
 * the target and every cascaded Movimentação together. The service owns
 * the cascade calculation; the adapter only executes it.
 */
export class InMemoryPurgeRepository implements PurgeRepository {
  constructor(
    private readonly sources: InMemoryBalanceSourceRepository,
    private readonly incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>,
    private readonly envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>,
    private readonly transactions: InMemoryTransactionRepository,
  ) {}

  async purge(
    target: PurgeTarget,
    transactionIds: readonly string[],
  ): Promise<void> {
    await this.transactions.removeMany(transactionIds)

    if (target.kind === 'balanceSource') {
      await this.sources.remove(target.id)
    } else if (target.kind === 'incomeCategory') {
      await this.incomeCategories.remove(target.id)
    } else if (target.kind === 'expenseEnvelope') {
      await this.envelopes.remove(target.id)
    }
  }

  async purgeTransactions(transactionIds: readonly string[]): Promise<boolean> {
    const uniqueIds = [...new Set(transactionIds)]
    if (uniqueIds.length === 0) {
      return true
    }
    const existing = new Set(
      (await this.transactions.listAll()).map((transaction) => transaction.id),
    )
    if (uniqueIds.some((id) => !existing.has(id))) {
      return false
    }
    await this.transactions.removeMany(uniqueIds)
    return true
  }
}

/**
 * In-memory BackupRepository (Seam A tests). Holds a full BackupData
 * snapshot; `importAll` replaces it wholesale (wipe+load, Q3/#10).
 * `failOnImport` lets tests exercise the persistence-failure path.
 */
export class InMemoryBackupRepository implements BackupRepository {
  private data: BackupData = {
    balanceSources: [],
    incomeCategories: [],
    expenseEnvelopes: [],
    transactions: [],
    toolboxNotes: [],
  }
  failOnImport = false
  importCalls: BackupData[] = []

  seed(data: BackupData): void {
    this.data = {
      ...JSON.parse(JSON.stringify(data)),
      toolboxNotes: JSON.parse(JSON.stringify(data.toolboxNotes ?? [])),
    }
  }

  async exportAll(): Promise<BackupData> {
    const cloned = JSON.parse(JSON.stringify(this.data)) as BackupData
    return { ...cloned, toolboxNotes: cloned.toolboxNotes ?? [] }
  }

  async importAll(data: BackupData): Promise<void> {
    this.importCalls.push(JSON.parse(JSON.stringify(data)))
    if (this.failOnImport) {
      throw new Error('falha simulada de persistência')
    }
    this.data = {
      ...JSON.parse(JSON.stringify(data)),
      toolboxNotes: JSON.parse(JSON.stringify(data.toolboxNotes ?? [])),
    }
  }
}

/** In-memory Toolbox note repository for Seam A tests (ADR-0013). */
export class InMemoryToolboxNoteRepository implements ToolboxNoteRepository {
  private readonly items = new Map<string, ToolboxNote>()

  async get(key: string): Promise<ToolboxNote | undefined> {
    const found = this.items.get(key)
    return found === undefined ? undefined : { ...found }
  }

  async save(note: ToolboxNote): Promise<void> {
    this.items.set(note.key, { ...note })
  }

  async remove(key: string): Promise<void> {
    this.items.delete(key)
  }

  async listAll(): Promise<ToolboxNote[]> {
    return [...this.items.values()].map((note) => ({ ...note }))
  }

  seed(notes: readonly ToolboxNote[]): void {
    for (const note of notes) {
      this.items.set(note.key, { ...note })
    }
  }

  clear(): void {
    this.items.clear()
  }
}

/**
 * In-memory ResetRepository (Seam A tests). Mirrors the Dexie adapter:
 * countScope returns direct + cascade counts; wipeScope executes the
 * atomic wipe per scope. `failOnWipe` lets tests exercise the
 * persistence-failure path.
 */
export class InMemoryResetRepository implements ResetRepository {
  constructor(
    private readonly sources: InMemoryBalanceSourceRepository,
    private readonly incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>,
    private readonly envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>,
    private readonly transactions: InMemoryTransactionRepository,
    private readonly toolboxNotes: InMemoryToolboxNoteRepository,
  ) {}

  failOnWipe = false
  wipeCalls: ResetScope[] = []

  async countScope(scope: ResetScope): Promise<ResetCounts> {
    const [, incomeCats, envelopes, transactions] = await Promise.all([
      this.sources.listAll(),
      this.incomeCategories.listAll(),
      this.envelopes.listAll(),
      this.transactions.listAll(),
      this.toolboxNotes.listAll(),
    ])

    switch (scope) {
      case 'general': {
        const [allSources, , , allTransactions, allNotes] = await Promise.all([
          this.sources.listAll(),
          this.incomeCategories.listAll(),
          this.envelopes.listAll(),
          this.transactions.listAll(),
          this.toolboxNotes.listAll(),
        ])
        const direct =
          allSources.length +
          incomeCats.length +
          envelopes.length +
          allTransactions.length +
          allNotes.length
        return { direct, cascade: 0 }
      }
      case 'envelopes': {
        const direct = envelopes.length
        const envelopeIds = new Set(envelopes.map((e) => e.id))
        const cascade = transactions.filter((t) =>
          envelopeIds.has(t.envelopeId ?? ''),
        ).length
        return { direct, cascade }
      }
      case 'incomeCategories': {
        const direct = incomeCats.length
        const categoryIds = new Set(incomeCats.map((c) => c.id))
        const cascade = transactions.filter((t) =>
          categoryIds.has(t.incomeCategoryId ?? ''),
        ).length
        return { direct, cascade }
      }
      case 'periodPlanning': {
        // Direct = entities with plannedAmount !== 0 (both income and envelopes)
        const direct =
          incomeCats.filter((c) => c.plannedAmount !== 0).length +
          envelopes.filter((e) => e.plannedAmount !== 0).length
        return { direct, cascade: 0 }
      }
      case 'movements': {
        const direct = transactions.length
        return { direct, cascade: 0 }
      }
    }
  }

  async wipeScope(scope: ResetScope): Promise<void> {
    this.wipeCalls.push(scope)
    if (this.failOnWipe) {
      throw new Error('falha simulada de persistência no wipe')
    }

    const [, incomeCats, envelopes, transactions] = await Promise.all([
      this.sources.listAll(),
      this.incomeCategories.listAll(),
      this.envelopes.listAll(),
      this.transactions.listAll(),
      this.toolboxNotes.listAll(),
    ])

    switch (scope) {
      case 'general': {
        // Clear all 5 tables
        this.sources.clear()
        this.incomeCategories.clear()
        this.envelopes.clear()
        this.transactions.clear()
        this.toolboxNotes.clear()
        break
      }
      case 'envelopes': {
        const envelopeIds = new Set(envelopes.map((e) => e.id))
        // Delete envelopes
        this.envelopes.clear()
        // Cascade delete transactions with envelopeId in envelopeIds
        await this.transactions.removeMany(
          transactions
            .filter((t) => envelopeIds.has(t.envelopeId ?? ''))
            .map((t) => t.id),
        )
        break
      }
      case 'incomeCategories': {
        const categoryIds = new Set(incomeCats.map((c) => c.id))
        // Delete income categories
        this.incomeCategories.clear()
        // Cascade delete transactions with incomeCategoryId in categoryIds
        await this.transactions.removeMany(
          transactions
            .filter((t) => categoryIds.has(t.incomeCategoryId ?? ''))
            .map((t) => t.id),
        )
        break
      }
      case 'periodPlanning': {
        // UPDATE: zero plannedAmount on all incomeCategories and expenseEnvelopes
        for (const cat of incomeCats) {
          if (cat.plannedAmount !== 0) {
            await this.incomeCategories.save({ ...cat, plannedAmount: 0 })
          }
        }
        for (const env of envelopes) {
          if (env.plannedAmount !== 0) {
            await this.envelopes.save({ ...env, plannedAmount: 0 })
          }
        }
        break
      }
      case 'movements': {
        this.transactions.clear()
        break
      }
    }
  }
}
