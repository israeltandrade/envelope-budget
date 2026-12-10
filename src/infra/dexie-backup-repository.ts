import type {
  BackupData,
  BackupRepository,
} from '../application/ports'
import type { EnvelopeBudgetDatabase } from './database'

const TABLES = [
  'balanceSources',
  'incomeCategories',
  'expenseEnvelopes',
  'transactions',
] as const

/**
 * Seam C: Dexie adapter for the BackupRepository port (Q13/#10).
 * `importAll` performs the wipe+load of all four tables inside a single
 * Dexie transaction, so a failure aborts and leaves the previous state
 * intact (all-or-nothing).
 */
export class DexieBackupRepository implements BackupRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async exportAll(): Promise<BackupData> {
    const [balanceSources, incomeCategories, expenseEnvelopes, transactions] =
      await Promise.all([
        this.db.balanceSources.toArray(),
        this.db.incomeCategories.toArray(),
        this.db.expenseEnvelopes.toArray(),
        this.db.transactions.toArray(),
      ])

    return { balanceSources, incomeCategories, expenseEnvelopes, transactions }
  }

  async importAll(data: BackupData): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
      ],
      async () => {
        await Promise.all(
          TABLES.map((table) => this.db.table(table).clear()),
        )
        await Promise.all([
          this.db.balanceSources.bulkPut(data.balanceSources),
          this.db.incomeCategories.bulkPut(data.incomeCategories),
          this.db.expenseEnvelopes.bulkPut(data.expenseEnvelopes),
          this.db.transactions.bulkPut(data.transactions),
        ])
      },
    )
  }
}
