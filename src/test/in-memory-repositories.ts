import type {
  BalanceSourceRepository,
  BackupData,
  BackupRepository,
  PlannedItemRepository,
  TransactionRepository,
} from '../application/ports'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { PlannedItem } from '../domain/plan'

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

  seed(sources: readonly BalanceSource[]): void {
    for (const source of sources) {
      this.items.set(source.id, { ...source })
    }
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

  seed(items: readonly T[]): void {
    for (const item of items) {
      this.items.set(item.id, { ...item })
    }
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

  seed(transactions: readonly FinancialTransaction[]): void {
    this.items = transactions.map((transaction) => ({ ...transaction, isArchived: transaction.isArchived ?? false }))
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
  }
  failOnImport = false
  importCalls: BackupData[] = []

  seed(data: BackupData): void {
    this.data = JSON.parse(JSON.stringify(data))
  }

  async exportAll(): Promise<BackupData> {
    return JSON.parse(JSON.stringify(this.data))
  }

  async importAll(data: BackupData): Promise<void> {
    this.importCalls.push(JSON.parse(JSON.stringify(data)))
    if (this.failOnImport) {
      throw new Error('falha simulada de persistência')
    }
    this.data = JSON.parse(JSON.stringify(data))
  }
}
