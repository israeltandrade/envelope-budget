import type { Table } from 'dexie'

import type {
  BalanceSourceRepository,
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
  TransactionRepository,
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
import type { EnvelopeBudgetDatabase } from './database'

/** Seam C: Dexie/IndexedDB adapter for the Balance Source port. */
export class DexieBalanceSourceRepository implements BalanceSourceRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async add(source: BalanceSource): Promise<void> {
    await this.db.balanceSources.add(source)
  }

  async save(source: BalanceSource): Promise<void> {
    await this.db.balanceSources.put(source)
  }

  async findById(id: string): Promise<BalanceSource | undefined> {
    return this.db.balanceSources.get(id)
  }

  async listAll(): Promise<BalanceSource[]> {
    return this.db.balanceSources.toArray()
  }
}

export class DexieTransactionRepository implements TransactionRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async add(transaction: FinancialTransaction): Promise<void> {
    await this.db.transactions.add(transaction)
  }

  async save(transaction: FinancialTransaction): Promise<void> {
    await this.db.transactions.put(transaction)
  }

  async archive(id: string): Promise<void> {
    await this.db.transactions.update(id, { isArchived: true })
  }

  async unarchive(id: string): Promise<void> {
    await this.db.transactions.update(id, { isArchived: false })
  }

  async listAll(): Promise<FinancialTransaction[]> {
    return this.db.transactions.toArray()
  }
}

/** Seam C: shared adapter for the planned items (income and envelopes). */
abstract class DexiePlannedItemRepository<T extends PlannedItem> {
  constructor(private readonly table: Table<T, string>) {}

  async add(item: T): Promise<void> {
    await this.table.add(item)
  }

  async save(item: T): Promise<void> {
    await this.table.put(item)
  }

  async findById(id: string): Promise<T | undefined> {
    return this.table.get(id)
  }

  async listAll(): Promise<T[]> {
    return this.table.toArray()
  }
}

export class DexieIncomeCategoryRepository
  extends DexiePlannedItemRepository<IncomeCategory>
  implements IncomeCategoryRepository
{
  constructor(db: EnvelopeBudgetDatabase) {
    super(db.incomeCategories)
  }
}

export class DexieExpenseEnvelopeRepository
  extends DexiePlannedItemRepository<ExpenseEnvelope>
  implements ExpenseEnvelopeRepository
{
  constructor(db: EnvelopeBudgetDatabase) {
    super(db.expenseEnvelopes)
  }
}
