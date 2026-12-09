import type {
  BalanceSourceRepository,
  TransactionRepository,
} from '../application/ports'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'

export class InMemoryBalanceSourceRepository
  implements BalanceSourceRepository
{
  private readonly items = new Map<string, BalanceSource>()

  async add(source: BalanceSource): Promise<void> {
    this.items.set(source.id, { ...source })
  }

  async save(source: BalanceSource): Promise<void> {
    this.items.set(source.id, { ...source })
  }

  async findById(id: string): Promise<BalanceSource | undefined> {
    const found = this.items.get(id)
    return found === undefined ? undefined : { ...found }
  }

  async listAll(): Promise<BalanceSource[]> {
    return [...this.items.values()].map((source) => ({ ...source }))
  }

  seed(sources: readonly BalanceSource[]): void {
    for (const source of sources) {
      this.items.set(source.id, { ...source })
    }
  }
}

export class InMemoryTransactionRepository implements TransactionRepository {
  private items: FinancialTransaction[] = []

  async listAll(): Promise<FinancialTransaction[]> {
    return this.items.map((transaction) => ({ ...transaction }))
  }

  seed(transactions: readonly FinancialTransaction[]): void {
    this.items = transactions.map((transaction) => ({ ...transaction }))
  }
}
