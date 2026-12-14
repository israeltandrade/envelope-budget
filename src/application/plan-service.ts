import { summarizeBudgetPlan, type BudgetPlanSummary } from '../core/plan'
import type { Cents } from '../domain/money'
import { currentPeriod } from '../domain/period'
import type {
  ExpenseEnvelope,
  IncomeCategory,
  PlannedItem,
} from '../domain/plan'
import { DuplicateNameError, NotFoundError, ValidationError } from './errors'
import { generateDefaultId } from './ids'
import type {
  ExpenseEnvelopeRepository,
  IncomeCategoryRepository,
  PlannedItemRepository,
  TransactionRepository,
} from './ports'
import { normalizeName, sameName, validateCents } from './validation'

export interface PlannedAmountInput {
  name: string
  plannedAmount: Cents
}

export interface PlanServiceDependencies {
  generateId?: () => string
  now?: () => Date
}

interface ItemMessages {
  duplicate: string
  notFound: string
}

const INCOME_MESSAGES: ItemMessages = {
  duplicate: 'Já existe uma Receita com esse nome.',
  notFound: 'Receita não encontrada.',
}

const ENVELOPE_MESSAGES: ItemMessages = {
  duplicate: 'Já existe um Envelope com esse nome.',
  notFound: 'Envelope não encontrado.',
}

function normalizeAndValidateInput(
  input: PlannedAmountInput,
): PlannedAmountInput {
  const name = normalizeName(input.name)
  if (name === '') {
    throw new ValidationError('Nome é obrigatório.')
  }

  validateCents(input.plannedAmount, 'Valor Previsto')

  return { name, plannedAmount: input.plannedAmount }
}

function sortByName<T extends { name: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

/**
 * Applies the same CRUD/archive rules to both planned item kinds.
 * Archiving is the default removal; permanent deletion of archived items
 * lives in DeletionService (ADR-0008).
 */
class PlannedItemCollection<T extends PlannedItem> {
  constructor(
    private readonly repository: PlannedItemRepository<T>,
    private readonly messages: ItemMessages,
    private readonly generateId: () => string,
    private readonly materialize: (item: PlannedItem) => T,
  ) {}

  async create(input: PlannedAmountInput): Promise<T> {
    const valid = normalizeAndValidateInput(input)
    const existing = await this.repository.listAll()

    if (existing.some((item) => sameName(item.name, valid.name))) {
      throw new DuplicateNameError(this.messages.duplicate)
    }

    const item = this.materialize({
      id: this.generateId(),
      name: valid.name,
      plannedAmount: valid.plannedAmount,
      isArchived: false,
    })

    await this.repository.add(item)
    return item
  }

  async update(id: string, input: PlannedAmountInput): Promise<T> {
    const valid = normalizeAndValidateInput(input)
    const current = await this.repository.findById(id)
    if (current === undefined) {
      throw new NotFoundError(this.messages.notFound)
    }

    const existing = await this.repository.listAll()
    if (
      existing.some((item) => item.id !== id && sameName(item.name, valid.name))
    ) {
      throw new DuplicateNameError(this.messages.duplicate)
    }

    const updated: T = {
      ...current,
      name: valid.name,
      plannedAmount: valid.plannedAmount,
    }

    await this.repository.save(updated)
    return updated
  }

  /** Archiving is the only removal operation exposed by the application. */
  async archive(id: string): Promise<T> {
    const current = await this.repository.findById(id)
    if (current === undefined) {
      throw new NotFoundError(this.messages.notFound)
    }

    if (current.isArchived) {
      return current
    }

    const archived: T = { ...current, isArchived: true }
    await this.repository.save(archived)
    return archived
  }

  async unarchive(id: string): Promise<T> {
    const current = await this.repository.findById(id)
    if (current === undefined) {
      throw new NotFoundError(this.messages.notFound)
    }

    if (!current.isArchived) {
      return current
    }

    const active: T = { ...current, isArchived: false }
    await this.repository.save(active)
    return active
  }

  async listAll(): Promise<T[]> {
    return this.repository.listAll()
  }
}

/**
 * Seam A: the application service behind the plan half of the
 * "Fontes e Planejamento" screen. It composes the planned-item repositories with the pure
 * BudgetPlan core (Seam B) and the current Período seam (ADR-0005).
 */
export class PlanService {
  private readonly income: PlannedItemCollection<IncomeCategory>
  private readonly envelopes: PlannedItemCollection<ExpenseEnvelope>
  private readonly now: () => Date

  constructor(
    incomeCategories: IncomeCategoryRepository,
    envelopes: ExpenseEnvelopeRepository,
    private readonly transactions: TransactionRepository,
    dependencies: PlanServiceDependencies = {},
  ) {
    const generateId = dependencies.generateId ?? generateDefaultId
    this.now = dependencies.now ?? (() => new Date())

    this.income = new PlannedItemCollection(
      incomeCategories,
      INCOME_MESSAGES,
      generateId,
      (item) => item,
    )
    this.envelopes = new PlannedItemCollection(
      envelopes,
      ENVELOPE_MESSAGES,
      generateId,
      (item) => item,
    )
  }

  async getPlan(): Promise<BudgetPlanSummary> {
    const period = currentPeriod(this.now())
    const [incomeCategories, envelopes, transactions] = await Promise.all([
      this.income.listAll(),
      this.envelopes.listAll(),
      this.transactions.listAll(),
    ])

    // Archived Movimentações stay out of the active view: they preserve
    // history but no longer feed realized values or envelopes (#9).
    const activeTransactions = transactions.filter(
      (transaction) => !transaction.isArchived,
    )
    const periodTransactions = activeTransactions.filter((transaction) =>
      transaction.date.startsWith(period),
    )

    return summarizeBudgetPlan(
      {
        period,
        incomeCategories: sortByName(incomeCategories),
        envelopes: sortByName(envelopes),
      },
      periodTransactions,
      activeTransactions,
    )
  }

  createIncomeCategory(input: PlannedAmountInput): Promise<IncomeCategory> {
    return this.income.create(input)
  }

  updateIncomeCategory(
    id: string,
    input: PlannedAmountInput,
  ): Promise<IncomeCategory> {
    return this.income.update(id, input)
  }

  archiveIncomeCategory(id: string): Promise<IncomeCategory> {
    return this.income.archive(id)
  }

  unarchiveIncomeCategory(id: string): Promise<IncomeCategory> {
    return this.income.unarchive(id)
  }

  createEnvelope(input: PlannedAmountInput): Promise<ExpenseEnvelope> {
    return this.envelopes.create(input)
  }

  updateEnvelope(
    id: string,
    input: PlannedAmountInput,
  ): Promise<ExpenseEnvelope> {
    return this.envelopes.update(id, input)
  }

  archiveEnvelope(id: string): Promise<ExpenseEnvelope> {
    return this.envelopes.archive(id)
  }

  unarchiveEnvelope(id: string): Promise<ExpenseEnvelope> {
    return this.envelopes.unarchive(id)
  }
}
