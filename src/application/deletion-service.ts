import type { FinancialTransaction } from '../domain/balance-source'
import type { Cents } from '../domain/money'
import { NotFoundError, ValidationError } from './errors'
import type {
  BalanceSourceRepository,
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
  PurgeRepository,
  PurgeTarget,
  PurgeTargetKind,
  TransactionRepository,
} from './ports'

/** Human labels shared by the confirmation dialog and its tests. */
export const PURGE_TARGET_LABELS: Record<PurgeTargetKind, string> = {
  balanceSource: 'Fonte de Saldo',
  incomeCategory: 'Receita',
  expenseEnvelope: 'Envelope',
  transaction: 'Movimentação',
}

/**
 * Everything the confirmation dialog needs to explain a permanent deletion
 * before the user commits to it (ADR-0008).
 */
export interface DeletionImpact {
  target: PurgeTarget
  /** Name of the item (or description, for a Movimentação). */
  name: string
  /** Movimentações that will be deleted together with the target. */
  transactions: FinancialTransaction[]
  /** Sum of the affected amount values, for orientation only. */
  totalAmount: Cents
}

function newestFirst(
  transactions: readonly FinancialTransaction[],
): FinancialTransaction[] {
  return [...transactions].sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * Seam A: permanent deletion of already-archived items. Archiving stays the
 * normal removal path; this service is the deliberate second step that also
 * removes dependent Movimentações in cascade (ADR-0008).
 */
export class DeletionService {
  constructor(
    private readonly sources: BalanceSourceRepository,
    private readonly incomeCategories: IncomeCategoryRepository,
    private readonly envelopes: ExpenseEnvelopeRepository,
    private readonly transactions: TransactionRepository,
    private readonly purgeRepository: PurgeRepository,
  ) {}

  async preview(target: PurgeTarget): Promise<DeletionImpact> {
    const [sources, incomeCategories, envelopes, transactions] =
      await Promise.all([
        this.sources.listAll(),
        this.incomeCategories.listAll(),
        this.envelopes.listAll(),
        this.transactions.listAll(),
      ])

    let name: string
    let affected: FinancialTransaction[]

    switch (target.kind) {
      case 'balanceSource': {
        const source = sources.find((item) => item.id === target.id)
        if (source === undefined) {
          throw new NotFoundError('Fonte de Saldo não encontrada.')
        }
        this.requireArchived(
          source.isArchived,
          'Arquive a Fonte de Saldo antes de excluí-la permanentemente.',
        )
        name = source.name
        affected = transactions.filter(
          (transaction) =>
            transaction.sourceId === target.id ||
            transaction.destinationSourceId === target.id,
        )
        break
      }
      case 'incomeCategory': {
        const category = incomeCategories.find((item) => item.id === target.id)
        if (category === undefined) {
          throw new NotFoundError('Receita não encontrada.')
        }
        this.requireArchived(
          category.isArchived,
          'Arquive a Receita antes de excluí-la permanentemente.',
        )
        name = category.name
        affected = transactions.filter(
          (transaction) => transaction.incomeCategoryId === target.id,
        )
        break
      }
      case 'expenseEnvelope': {
        const envelope = envelopes.find((item) => item.id === target.id)
        if (envelope === undefined) {
          throw new NotFoundError('Envelope não encontrado.')
        }
        this.requireArchived(
          envelope.isArchived,
          'Arquive o Envelope antes de excluí-lo permanentemente.',
        )
        name = envelope.name
        affected = transactions.filter(
          (transaction) => transaction.envelopeId === target.id,
        )
        break
      }
      case 'transaction': {
        const movement = transactions.find((item) => item.id === target.id)
        if (movement === undefined) {
          throw new NotFoundError('Movimentação não encontrada.')
        }
        this.requireArchived(
          movement.isArchived,
          'Arquive a Movimentação antes de excluí-la permanentemente.',
        )
        name =
          movement.description.trim() === ''
            ? 'Movimentação sem descrição'
            : movement.description
        affected = [movement]
        break
      }
    }

    const ordered = newestFirst(affected)
    return {
      target,
      name,
      transactions: ordered,
      totalAmount: ordered.reduce(
        (total, transaction) => total + transaction.amount,
        0,
      ),
    }
  }

  /** Re-validates the preview and deletes target + cascade atomically. */
  async purge(target: PurgeTarget): Promise<DeletionImpact> {
    const impact = await this.preview(target)
    await this.purgeRepository.purge(
      target,
      impact.transactions.map((transaction) => transaction.id),
    )
    return impact
  }

  private requireArchived(isArchived: boolean, message: string): void {
    if (!isArchived) {
      throw new ValidationError(message)
    }
  }
}
