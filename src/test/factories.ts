import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'

let sequence = 0

export function makeSource(
  overrides: Partial<BalanceSource> = {},
): BalanceSource {
  sequence += 1
  return {
    id: `source-${sequence}`,
    name: `Fonte ${sequence}`,
    initialBalance: 100_000,
    minimumBalance: 20_000,
    isArchived: false,
    ...overrides,
  }
}

export function makeTransaction(
  overrides: Partial<FinancialTransaction> = {},
): FinancialTransaction {
  sequence += 1
  return {
    id: `transaction-${sequence}`,
    date: '2026-01-10',
    description: 'Movimentação de teste',
    type: 'INCOME',
    amount: 10_000,
    sourceId: 'source-1',
    isArchived: false,
    ...overrides,
  }
}

export function makeIncomeCategory(
  overrides: Partial<IncomeCategory> = {},
): IncomeCategory {
  sequence += 1
  return {
    id: `income-${sequence}`,
    name: `Categoria ${sequence}`,
    plannedAmount: 100_000,
    isArchived: false,
    ...overrides,
  }
}

export function makeEnvelope(
  overrides: Partial<ExpenseEnvelope> = {},
): ExpenseEnvelope {
  sequence += 1
  return {
    id: `envelope-${sequence}`,
    name: `Envelope ${sequence}`,
    plannedAmount: 50_000,
    isArchived: false,
    ...overrides,
  }
}
