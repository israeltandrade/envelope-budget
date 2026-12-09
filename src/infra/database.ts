import Dexie, { type Table } from 'dexie'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'

export const DEFAULT_DATABASE_NAME = 'envelope-budget'

export class EnvelopeBudgetDatabase extends Dexie {
  balanceSources!: Table<BalanceSource, string>
  transactions!: Table<FinancialTransaction, string>

  constructor(name = DEFAULT_DATABASE_NAME) {
    super(name)

    this.version(1).stores({
      balanceSources: 'id, &name, isArchived',
      transactions:
        'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId',
    })
  }
}
