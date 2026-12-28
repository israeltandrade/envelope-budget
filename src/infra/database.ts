import Dexie, { type Table } from 'dexie'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import type { ToolboxNote } from '../domain/toolbox-note'

export const DEFAULT_DATABASE_NAME = 'envelope-budget'

export class EnvelopeBudgetDatabase extends Dexie {
  balanceSources!: Table<BalanceSource, string>
  transactions!: Table<FinancialTransaction, string>
  incomeCategories!: Table<IncomeCategory, string>
  expenseEnvelopes!: Table<ExpenseEnvelope, string>
  toolboxNotes!: Table<ToolboxNote, string>

  constructor(name = DEFAULT_DATABASE_NAME) {
    super(name)

    this.version(1).stores({
      balanceSources: 'id, &name, isArchived',
      transactions:
        'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId',
    })

    this.version(2).stores({
      incomeCategories: 'id, &name, isArchived',
      expenseEnvelopes: 'id, &name, isArchived',
    })

    this.version(3).stores({
      transactions:
        'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId, isArchived',
    })

    this.version(4).stores({
      toolboxNotes: 'key',
    })
  }
}
