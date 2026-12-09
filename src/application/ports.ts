import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'

/**
 * Repository port. There is deliberately no delete operation:
 * entities with history are archived, never physically removed.
 */
export interface BalanceSourceRepository {
  add(source: BalanceSource): Promise<void>
  save(source: BalanceSource): Promise<void>
  findById(id: string): Promise<BalanceSource | undefined>
  listAll(): Promise<BalanceSource[]>
}

/** Read-only transaction port used to derive balances. */
export interface TransactionRepository {
  listAll(): Promise<FinancialTransaction[]>
}
