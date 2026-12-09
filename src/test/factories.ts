import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'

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
    ...overrides,
  }
}
