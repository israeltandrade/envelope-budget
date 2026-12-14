import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { Cents } from '../domain/money'

/**
 * Pure calculation core (ADR-0002). No React, no persistence.
 */

export interface BalanceSourceSummary {
  source: BalanceSource
  netMovement: Cents
  currentBalance: Cents
  distanceToMinimum: Cents
  /**
   * Active Movimentações that touch the source — as origin or as a transfer
   * destination — in any Período (GLOSSARY: Movimentações vinculadas).
   */
  movementCount: number
}

export function netMovementForSource(
  sourceId: string,
  transactions: readonly FinancialTransaction[],
): Cents {
  let movement = 0

  for (const transaction of transactions) {
    if (transaction.type === 'INCOME' && transaction.sourceId === sourceId) {
      movement += transaction.amount
    } else if (
      transaction.type === 'EXPENSE' &&
      transaction.sourceId === sourceId
    ) {
      movement -= transaction.amount
    } else if (transaction.type === 'TRANSFER') {
      if (transaction.sourceId === sourceId) {
        movement -= transaction.amount
      }
      if (transaction.destinationSourceId === sourceId) {
        movement += transaction.amount
      }
    }
  }

  return movement
}

export function currentBalance(
  source: BalanceSource,
  transactions: readonly FinancialTransaction[],
): Cents {
  return source.initialBalance + netMovementForSource(source.id, transactions)
}

export function distanceToMinimum(
  source: BalanceSource,
  transactions: readonly FinancialTransaction[],
): Cents {
  return currentBalance(source, transactions) - source.minimumBalance
}

/** Counts the Movimentações touching a source, whether origin or destination. */
export function movementCountForSource(
  sourceId: string,
  transactions: readonly FinancialTransaction[],
): number {
  let count = 0

  for (const transaction of transactions) {
    if (
      transaction.sourceId === sourceId ||
      transaction.destinationSourceId === sourceId
    ) {
      count += 1
    }
  }

  return count
}

export function summarizeSource(
  source: BalanceSource,
  transactions: readonly FinancialTransaction[],
): BalanceSourceSummary {
  const netMovement = netMovementForSource(source.id, transactions)
  const balance = source.initialBalance + netMovement

  return {
    source,
    netMovement,
    currentBalance: balance,
    distanceToMinimum: balance - source.minimumBalance,
    movementCount: movementCountForSource(source.id, transactions),
  }
}
