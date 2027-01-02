import type { Table } from 'dexie'

import type {
  BackupData,
  BackupRepository,
  BalanceSourceRepository,
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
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
import type { EnvelopeBudgetDatabase } from './database'

const TABLES = [
  'balanceSources',
  'incomeCategories',
  'expenseEnvelopes',
  'transactions',
  'toolboxNotes',
] as const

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

/** Seam C: Dexie/IndexedDB adapter for the Toolbox note port (ADR-0013). */
export class DexieToolboxNoteRepository implements ToolboxNoteRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async get(key: string): Promise<ToolboxNote | undefined> {
    return this.db.toolboxNotes.get(key)
  }

  async save(note: ToolboxNote): Promise<void> {
    await this.db.toolboxNotes.put(note)
  }

  async remove(key: string): Promise<void> {
    await this.db.toolboxNotes.delete(key)
  }

  async listAll(): Promise<ToolboxNote[]> {
    return this.db.toolboxNotes.toArray()
  }
}

/**
 * Seam C: permanent deletion (ADR-0008). The service passes the exact
 * cascade; the Dexie transaction makes target + Movimentações all-or-nothing.
 */
export class DexiePurgeRepository implements PurgeRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async purge(
    target: PurgeTarget,
    transactionIds: readonly string[],
  ): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
      ],
      async () => {
        if (transactionIds.length > 0) {
          await this.db.transactions.bulkDelete([...transactionIds])
        }

        if (target.kind === 'balanceSource') {
          await this.db.balanceSources.delete(target.id)
        } else if (target.kind === 'incomeCategory') {
          await this.db.incomeCategories.delete(target.id)
        } else if (target.kind === 'expenseEnvelope') {
          await this.db.expenseEnvelopes.delete(target.id)
        }
      },
    )
  }

  async purgeTransactions(transactionIds: readonly string[]): Promise<boolean> {
    const uniqueIds = [...new Set(transactionIds)]
    if (uniqueIds.length === 0) {
      return true
    }

    return this.db.transaction('rw', this.db.transactions, async () => {
      const existing = await this.db.transactions.bulkGet(uniqueIds)
      if (existing.some((transaction) => transaction === undefined)) {
        return false
      }
      await this.db.transactions.bulkDelete(uniqueIds)
      return true
    })
  }
}

/** Seam C: Dexie adapter for the BackupRepository port (Q13/#10). */
export class DexieBackupRepository implements BackupRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async exportAll(): Promise<BackupData> {
    // Transação de leitura ('r') para snapshot consistente —
    // escrita concorrente não rasga o backup (Fase 2, #199).
    return this.db.transaction(
      'r',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
        this.db.toolboxNotes,
      ],
      async () => {
        const [
          balanceSources,
          incomeCategories,
          expenseEnvelopes,
          transactions,
          toolboxNotes,
        ] = await Promise.all([
          this.db.balanceSources.toArray(),
          this.db.incomeCategories.toArray(),
          this.db.expenseEnvelopes.toArray(),
          this.db.transactions.toArray(),
          this.db.toolboxNotes.toArray(),
        ])

        return {
          balanceSources,
          incomeCategories,
          expenseEnvelopes,
          transactions,
          toolboxNotes,
        }
      },
    )
  }

  async importAll(data: BackupData): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
        this.db.toolboxNotes,
      ],
      async () => {
        await Promise.all(TABLES.map((table) => this.db.table(table).clear()))
        await Promise.all([
          this.db.balanceSources.bulkPut(data.balanceSources),
          this.db.incomeCategories.bulkPut(data.incomeCategories),
          this.db.expenseEnvelopes.bulkPut(data.expenseEnvelopes),
          this.db.transactions.bulkPut(data.transactions),
          this.db.toolboxNotes.bulkPut(data.toolboxNotes ?? []),
        ])
      },
    )
  }
}

/**
 * Seam C: Dexie adapter for the ResetRepository port (ADR-0022).
 * countScope is a read transaction for direct + cascade counts;
 * wipeScope is a single 'rw' transaction — all-or-nothing per scope
 * (precedent: DexieBackupRepository.importAll).
 */
export class DexieResetRepository implements ResetRepository {
  constructor(private readonly db: EnvelopeBudgetDatabase) {}

  async countScope(scope: ResetScope): Promise<ResetCounts> {
    return this.db.transaction(
      'r',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
        this.db.toolboxNotes,
      ],
      async () => {
        switch (scope) {
          case 'general': {
            const [
              sourcesCount,
              incomeCatsCount,
              envelopesCount,
              transactionsCount,
              notesCount,
            ] = await Promise.all([
              this.db.balanceSources.count(),
              this.db.incomeCategories.count(),
              this.db.expenseEnvelopes.count(),
              this.db.transactions.count(),
              this.db.toolboxNotes.count(),
            ])
            return {
              direct:
                sourcesCount +
                incomeCatsCount +
                envelopesCount +
                transactionsCount +
                notesCount,
              cascade: 0,
            }
          }
          case 'envelopes': {
            const direct = await this.db.expenseEnvelopes.count()
            const envelopes = await this.db.expenseEnvelopes.toArray()
            const envelopeIds = new Set(envelopes.map((e) => e.id))
            const allTransactions = await this.db.transactions.toArray()
            const cascade = allTransactions.filter((t) =>
              envelopeIds.has(t.envelopeId ?? ''),
            ).length
            return { direct, cascade }
          }
          case 'incomeCategories': {
            const direct = await this.db.incomeCategories.count()
            const categories = await this.db.incomeCategories.toArray()
            const categoryIds = new Set(categories.map((c) => c.id))
            const allTransactions = await this.db.transactions.toArray()
            const cascade = allTransactions.filter((t) =>
              categoryIds.has(t.incomeCategoryId ?? ''),
            ).length
            return { direct, cascade }
          }
          case 'periodPlanning': {
            const [categories, envelopes] = await Promise.all([
              this.db.incomeCategories.toArray(),
              this.db.expenseEnvelopes.toArray(),
            ])
            const direct =
              categories.filter((c) => c.plannedAmount !== 0).length +
              envelopes.filter((e) => e.plannedAmount !== 0).length
            return { direct, cascade: 0 }
          }
          case 'movements': {
            const direct = await this.db.transactions.count()
            return { direct, cascade: 0 }
          }
        }
      },
    )
  }

  async wipeScope(scope: ResetScope): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.balanceSources,
        this.db.incomeCategories,
        this.db.expenseEnvelopes,
        this.db.transactions,
        this.db.toolboxNotes,
      ],
      async () => {
        switch (scope) {
          case 'general': {
            await Promise.all(
              TABLES.map((table) => this.db.table(table).clear()),
            )
            break
          }
          case 'envelopes': {
            const envelopes = await this.db.expenseEnvelopes.toArray()
            const envelopeIds = new Set(envelopes.map((e) => e.id))
            const allTransactions = await this.db.transactions.toArray()
            const doomedIds = allTransactions
              .filter((t) => envelopeIds.has(t.envelopeId ?? ''))
              .map((t) => t.id)
            if (doomedIds.length > 0) {
              await this.db.transactions.bulkDelete(doomedIds)
            }
            await this.db.expenseEnvelopes.clear()
            break
          }
          case 'incomeCategories': {
            const categories = await this.db.incomeCategories.toArray()
            const categoryIds = new Set(categories.map((c) => c.id))
            const allTransactions = await this.db.transactions.toArray()
            const doomedIds = allTransactions
              .filter((t) => categoryIds.has(t.incomeCategoryId ?? ''))
              .map((t) => t.id)
            if (doomedIds.length > 0) {
              await this.db.transactions.bulkDelete(doomedIds)
            }
            await this.db.incomeCategories.clear()
            break
          }
          case 'periodPlanning': {
            const [categories, envelopes] = await Promise.all([
              this.db.incomeCategories.toArray(),
              this.db.expenseEnvelopes.toArray(),
            ])
            const zeroedCategories = categories
              .filter((c) => c.plannedAmount !== 0)
              .map((c) => ({ ...c, plannedAmount: 0 }))
            const zeroedEnvelopes = envelopes
              .filter((e) => e.plannedAmount !== 0)
              .map((e) => ({ ...e, plannedAmount: 0 }))
            if (zeroedCategories.length > 0) {
              await this.db.incomeCategories.bulkPut(zeroedCategories)
            }
            if (zeroedEnvelopes.length > 0) {
              await this.db.expenseEnvelopes.bulkPut(zeroedEnvelopes)
            }
            break
          }
          case 'movements': {
            await this.db.transactions.clear()
            break
          }
        }
      },
    )
  }
}
