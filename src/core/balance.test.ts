import { describe, expect, it } from 'vitest'

import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import {
  currentBalance,
  distanceToMinimum,
  movementCountForSource,
  netMovementForSource,
  summarizeSource,
} from './balance'

function source(overrides: Partial<BalanceSource> = {}): BalanceSource {
  return {
    id: 'source-1',
    name: 'Carteira',
    initialBalance: 100_000,
    minimumBalance: 20_000,
    isArchived: false,
    ...overrides,
  }
}

function transaction(
  overrides: Partial<FinancialTransaction> = {},
): FinancialTransaction {
  return {
    id: 'transaction-1',
    date: '2026-01-10',
    description: 'Teste',
    type: 'INCOME',
    amount: 10_000,
    sourceId: 'source-1',
    isArchived: false,
    ...overrides,
  }
}

describe('balance core (Seam B)', () => {
  it('has no net movement without transactions', () => {
    expect(netMovementForSource('source-1', [])).toBe(0)
  })

  it('starts current balance at the initial balance', () => {
    const carteira = source()

    expect(currentBalance(carteira, [])).toBe(100_000)
    expect(distanceToMinimum(carteira, [])).toBe(80_000)
  })

  it('credits income to its source', () => {
    const carteira = source()
    const transactions = [transaction({ type: 'INCOME', amount: 25_000 })]

    expect(netMovementForSource(carteira.id, transactions)).toBe(25_000)
    expect(currentBalance(carteira, transactions)).toBe(125_000)
  })

  it('debits expenses from their source', () => {
    const carteira = source()
    const transactions = [transaction({ type: 'EXPENSE', amount: 15_000 })]

    expect(summarizeSource(carteira, transactions)).toMatchObject({
      netMovement: -15_000,
      currentBalance: 85_000,
      distanceToMinimum: 65_000,
    })
  })

  it('debits a transfer from its origin and credits its destination', () => {
    const origin = source({ id: 'origin', initialBalance: 50_000 })
    const destination = source({ id: 'destination', initialBalance: 10_000 })
    const transactions = [
      transaction({
        type: 'TRANSFER',
        amount: 20_000,
        sourceId: 'origin',
        destinationSourceId: 'destination',
      }),
    ]

    expect(currentBalance(origin, transactions)).toBe(30_000)
    expect(currentBalance(destination, transactions)).toBe(30_000)
    expect(
      currentBalance(origin, transactions) +
        currentBalance(destination, transactions),
    ).toBe(60_000)
  })

  it('ignores transactions that belong to other sources', () => {
    const carteira = source()
    const transactions = [
      transaction({ type: 'INCOME', sourceId: 'other', amount: 90_000 }),
      transaction({
        type: 'EXPENSE',
        sourceId: 'other',
        amount: 30_000,
      }),
    ]

    expect(netMovementForSource(carteira.id, transactions)).toBe(0)
    expect(currentBalance(carteira, transactions)).toBe(100_000)
  })

  it('reports a negative distance when the balance is below the minimum', () => {
    const carteira = source({ initialBalance: 5_000, minimumBalance: 20_000 })
    const transactions = [transaction({ type: 'EXPENSE', amount: 10_000 })]

    expect(distanceToMinimum(carteira, transactions)).toBe(-25_000)
  })

  it('summarizes source, movement, balance and distance together', () => {
    const carteira = source()

    expect(
      summarizeSource(carteira, [
        transaction({ type: 'INCOME', amount: 30_000 }),
        transaction({ type: 'EXPENSE', amount: 5_000 }),
      ]),
    ).toEqual({
      source: carteira,
      netMovement: 25_000,
      currentBalance: 125_000,
      distanceToMinimum: 105_000,
      movementCount: 2,
    })
  })

  it('counts movements touching a source as origin or destination', () => {
    const origin = source({ id: 'origin', name: 'Origem' })
    const destination = source({ id: 'destination', name: 'Destino' })

    // INCOME uses sourceId as origin.
    // EXPENSE uses sourceId as the source of funds.
    // TRANSFER uses both sourceId and destinationSourceId.
    const transactions = [
      transaction({ type: 'INCOME', amount: 10_000, sourceId: origin.id }),
      transaction({ type: 'EXPENSE', amount: 5_000, sourceId: origin.id }),
      transaction({
        type: 'TRANSFER',
        amount: 3_000,
        sourceId: origin.id,
        destinationSourceId: destination.id,
      }),
    ]

    // Origem has 3 movements: income, expense, transfer-out.
    expect(movementCountForSource(origin.id, transactions)).toBe(3)
    // Destino has 1 movement: transfer-in.
    expect(movementCountForSource(destination.id, transactions)).toBe(1)
  })

  it('counts a self-transfer (same origin and destination) only once', () => {
    const transactions = [
      transaction({
        type: 'TRANSFER',
        amount: 3_000,
        sourceId: 'source-1',
        destinationSourceId: 'source-1',
      }),
    ]

    // Uma única transação tocando a fonte: sem dupla contagem.
    expect(movementCountForSource('source-1', transactions)).toBe(1)
    expect(summarizeSource(source(), transactions).movementCount).toBe(1)
  })
})
