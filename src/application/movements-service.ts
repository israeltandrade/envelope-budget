import type { FinancialTransaction } from '../domain/balance-source'
import type { Cents } from '../domain/money'
import { NotFoundError, ValidationError } from './errors'
import { generateDefaultId } from './ids'
import type {
  BalanceSourceRepository,
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
  TransactionRepository,
} from './ports'
import {
  validateIsoDate,
  validatePositiveCents,
  validateRequiredText,
} from './validation'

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
  const description = validateRequiredText(input.description, 'Descrição')

  return {
    amount: input.amount,
    date,
    description,
    sourceId: input.sourceId,
  }
}

function sortNewestFirst(
  transactions: readonly FinancialTransaction[],
): FinancialTransaction[] {
  return [...transactions].sort((a, b) => b.date.localeCompare(a.date))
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

  async list(): Promise<FinancialTransaction[]> {
    return sortNewestFirst(await this.transactions.listAll())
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
      throw new NotFoundError('Categoria de Receita não encontrada.')
    }
    if (category.isArchived) {
      throw new ValidationError('A Categoria de Receita está arquivada.')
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

  private async requireActiveSource(sourceId: string): Promise<void> {
    const source = await this.sources.findById(sourceId)
    if (source === undefined) {
      throw new NotFoundError('Fonte de Saldo não encontrada.')
    }
    if (source.isArchived) {
      throw new ValidationError('A Fonte de Saldo está arquivada.')
    }
  }

  private async record(
    transaction: Omit<FinancialTransaction, 'id'>,
  ): Promise<FinancialTransaction> {
    const recorded: FinancialTransaction = {
      id: this.generateId(),
      ...transaction,
    }

    await this.transactions.add(recorded)
    return recorded
  }
}
