import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { Cents } from '../domain/money'
import { NotFoundError, ValidationError } from './errors'
import { generateDefaultId } from './ids'
import type {
  BalanceSourceRepository,
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
  TransactionRepository,
} from './ports'
import { validateIsoDate, validatePositiveCents } from './validation'

export interface MovementBaseInput {
  amount: Cents
  date: string
  description: string
  sourceId: string
}

export interface IncomeMovementInput extends MovementBaseInput {
  incomeCategoryId: string
}

export interface ExpenseMovementInput extends MovementBaseInput {
  envelopeId: string
}

export interface TransferMovementInput extends MovementBaseInput {
  destinationSourceId: string
}

export type MovementInput =
  IncomeMovementInput | ExpenseMovementInput | TransferMovementInput

export interface MovementsServiceDependencies {
  generateId?: () => string
}

interface ValidBase {
  amount: Cents
  date: string
  description: string
  sourceId: string
}

function normalizeBase(input: MovementBaseInput): ValidBase {
  validatePositiveCents(input.amount, 'Valor')
  const date = validateIsoDate(input.date, 'Data')

  return {
    amount: input.amount,
    date,
    // Description is optional: the type and repetition often make the
    // movement clear on its own.
    description: input.description.trim(),
    sourceId: input.sourceId,
  }
}

function sortNewestFirst(
  transactions: readonly FinancialTransaction[],
): FinancialTransaction[] {
  return [...transactions].sort((a, b) => {
    const dateComparison = b.date.localeCompare(a.date)
    if (dateComparison !== 0) {
      return dateComparison
    }
    return (b.createdAt ?? 0) - (a.createdAt ?? 0)
  })
}

/** The reference key carried by the input decides the new movement type. */
function movementTypeOf(input: MovementInput): FinancialTransaction['type'] {
  if ('incomeCategoryId' in input) {
    return 'INCOME'
  }
  if ('envelopeId' in input) {
    return 'EXPENSE'
  }
  return 'TRANSFER'
}

/**
 * Seam A: records Movimentações. The type decides the accounting sign,
 * so the user never types negative amounts (ADR-0006). Amounts stay
 * positive; the core derives the impact on balances and envelopes.
 */
export class MovementsService {
  private readonly generateId: () => string

  constructor(
    private readonly transactions: TransactionRepository,
    private readonly sources: BalanceSourceRepository,
    private readonly incomeCategories: IncomeCategoryRepository,
    private readonly envelopes: ExpenseEnvelopeRepository,
    dependencies: MovementsServiceDependencies = {},
  ) {
    this.generateId = dependencies.generateId ?? generateDefaultId
  }

  async list(options?: {
    includeArchived?: boolean
  }): Promise<FinancialTransaction[]> {
    const all = await this.transactions.listAll()
    return sortNewestFirst(
      all.filter((t) => options?.includeArchived === true || !t.isArchived),
    )
  }

  async createIncome(
    input: IncomeMovementInput,
  ): Promise<FinancialTransaction> {
    const base = normalizeBase(input)
    await this.requireActiveSource(base.sourceId)

    const category = await this.incomeCategories.findById(
      input.incomeCategoryId,
    )
    if (category === undefined) {
      throw new NotFoundError('Receita não encontrada.')
    }
    if (category.isArchived) {
      throw new ValidationError('A Receita está arquivada.')
    }

    return this.record({
      ...base,
      type: 'INCOME',
      incomeCategoryId: category.id,
    })
  }

  async createExpense(
    input: ExpenseMovementInput,
  ): Promise<FinancialTransaction> {
    const base = normalizeBase(input)
    await this.requireActiveSource(base.sourceId)

    const envelope = await this.envelopes.findById(input.envelopeId)
    if (envelope === undefined) {
      throw new NotFoundError('Envelope não encontrado.')
    }
    if (envelope.isArchived) {
      throw new ValidationError('O Envelope está arquivado.')
    }

    return this.record({
      ...base,
      type: 'EXPENSE',
      envelopeId: envelope.id,
    })
  }

  async createTransfer(
    input: TransferMovementInput,
  ): Promise<FinancialTransaction> {
    const base = normalizeBase(input)

    const origin = await this.findActiveSource(base.sourceId)
    const destination = await this.findActiveSource(input.destinationSourceId)

    if (origin.id === destination.id) {
      throw new ValidationError(
        'A origem e o destino da Transferência devem ser Fontes diferentes.',
      )
    }

    return this.record({
      ...base,
      type: 'TRANSFER',
      destinationSourceId: destination.id,
    })
  }

  async archive(id: string): Promise<void> {
    const current = await this.findById(id)
    if (current === undefined) {
      throw new NotFoundError('Movimentação não encontrada.')
    }
    await this.transactions.archive(id)
  }

  async unarchive(id: string): Promise<void> {
    const current = await this.findById(id)
    if (current === undefined) {
      throw new NotFoundError('Movimentação não encontrada.')
    }
    await this.transactions.save({ ...current, isArchived: false })
  }

  /**
   * Re-validate a Movimentação when it is edited. Amount, date, description,
   * type and reference can all change; the reference key carried by the
   * input decides the new type.
   */
  async update(
    id: string,
    input: MovementInput,
  ): Promise<FinancialTransaction> {
    const current = await this.findById(id)
    if (current === undefined) {
      throw new NotFoundError('Movimentação não encontrada.')
    }

    const base = normalizeBase(input)
    const type = movementTypeOf(input)
    const refs = await this.validateReferences(type, base, input, current)

    const updated: FinancialTransaction = {
      ...current,
      ...base,
      type,
      incomeCategoryId: undefined,
      envelopeId: undefined,
      destinationSourceId: undefined,
      ...refs,
    }

    await this.transactions.save(updated)
    return updated
  }

  private async findById(
    id: string,
  ): Promise<FinancialTransaction | undefined> {
    const all = await this.transactions.listAll()
    return all.find((transaction) => transaction.id === id)
  }

  private async validateReferences(
    type: FinancialTransaction['type'],
    base: ValidBase,
    input: MovementInput,
    current: FinancialTransaction,
  ): Promise<Partial<FinancialTransaction>> {
    if (type === 'INCOME') {
      const category = await this.incomeCategories.findById(
        (input as IncomeMovementInput).incomeCategoryId,
      )
      if (category === undefined) {
        throw new NotFoundError('Receita não encontrada.')
      }
      // ADR-0009: an archived reference is accepted when the id sent matches the persisted one
      if (category.isArchived && current.incomeCategoryId !== category.id) {
        throw new ValidationError('A Receita está arquivada.')
      }
      return { incomeCategoryId: category.id }
    }

    if (type === 'EXPENSE') {
      const envelope = await this.envelopes.findById(
        (input as ExpenseMovementInput).envelopeId,
      )
      if (envelope === undefined) {
        throw new NotFoundError('Envelope não encontrado.')
      }
      // ADR-0009: an archived reference is accepted when the id sent matches the persisted one
      if (envelope.isArchived && current.envelopeId !== envelope.id) {
        throw new ValidationError('O Envelope está arquivado.')
      }
      return { envelopeId: envelope.id }
    }

    // Transfer: the destination must be an active source
    const destination = await this.findActiveSource(
      (input as TransferMovementInput).destinationSourceId ?? '',
    )
    if (destination.id === base.sourceId) {
      throw new ValidationError(
        'A origem e o destino da Transferência devem ser Fontes diferentes.',
      )
    }
    return { destinationSourceId: destination.id }
  }

  private async requireActiveSource(sourceId: string): Promise<void> {
    await this.findActiveSource(sourceId)
  }

  private async findActiveSource(sourceId: string): Promise<BalanceSource> {
    const source = await this.sources.findById(sourceId)
    if (source === undefined) {
      throw new NotFoundError('Fonte de Saldo não encontrada.')
    }
    if (source.isArchived) {
      throw new ValidationError('A Fonte de Saldo está arquivada.')
    }
    return source
  }

  private async record(
    transaction: Omit<FinancialTransaction, 'id' | 'isArchived'>,
  ): Promise<FinancialTransaction> {
    const recorded: FinancialTransaction = {
      id: this.generateId(),
      ...transaction,
      isArchived: false,
    }

    await this.transactions.add(recorded)
    return recorded
  }
}
