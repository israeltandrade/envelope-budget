import type {
  BalanceSourceRepository,
  TransactionRepository,
} from '../application/ports'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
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

  async listAll(): Promise<FinancialTransaction[]> {
    return this.db.transactions.toArray()
  }
}
