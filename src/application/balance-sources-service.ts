import {
  summarizeSource,
  type BalanceSourceSummary,
} from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import type { Cents } from '../domain/money'
import {
  DuplicateNameError,
  NotFoundError,
  ValidationError,
} from './errors'
import type {
  BalanceSourceRepository,
  TransactionRepository,
} from './ports'

export interface BalanceSourceInput {
  name: string
  initialBalance: Cents
  minimumBalance: Cents
}

export interface ListBalanceSourcesOptions {
  includeArchived?: boolean
}

export interface ServiceDependencies {
  generateId?: () => string
}

function defaultGenerateId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random()}`
}

function normalizeName(name: string): string {
  return name.trim()
}

function validateAmount(value: Cents, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new ValidationError(`${label} deve ser um valor inteiro em centavos.`)
  }
  if (value < 0) {
    throw new ValidationError(`${label} não pode ser negativo.`)
  }
}

function validateInput(input: BalanceSourceInput): BalanceSourceInput {
  const name = normalizeName(input.name)
  if (name === '') {
    throw new ValidationError('Nome é obrigatório.')
  }

  validateAmount(input.initialBalance, 'Saldo Inicial')
  validateAmount(input.minimumBalance, 'Saldo Mínimo')

  return {
    name,
    initialBalance: input.initialBalance,
    minimumBalance: input.minimumBalance,
  }
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' }) === 0
}

/**
 * Seam A: application service. Orchestrates the pure core (Seam B) and
 * the repository port (implemented by Dexie in Seam C, in-memory in tests).
 */
export class BalanceSourcesService {
  private readonly generateId: () => string

  constructor(
    private readonly sources: BalanceSourceRepository,
    private readonly transactions: TransactionRepository,
    dependencies: ServiceDependencies = {},
  ) {
    this.generateId = dependencies.generateId ?? defaultGenerateId
  }

  async list(
    options: ListBalanceSourcesOptions = {},
  ): Promise<BalanceSourceSummary[]> {
    const [sources, transactions] = await Promise.all([
      this.sources.listAll(),
      this.transactions.listAll(),
    ])

    return sources
      .filter((source) => options.includeArchived === true || !source.isArchived)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .map((source) => summarizeSource(source, transactions))
  }

  async getById(id: string): Promise<BalanceSource | undefined> {
    return this.sources.findById(id)
  }

  async create(input: BalanceSourceInput): Promise<BalanceSource> {
    const valid = validateInput(input)

    const existing = await this.sources.listAll()
    if (existing.some((source) => sameName(source.name, valid.name))) {
      throw new DuplicateNameError()
    }

    const source: BalanceSource = {
      id: this.generateId(),
      name: valid.name,
      initialBalance: valid.initialBalance,
      minimumBalance: valid.minimumBalance,
      isArchived: false,
    }

    await this.sources.add(source)
    return source
  }

  async update(id: string, input: BalanceSourceInput): Promise<BalanceSource> {
    const valid = validateInput(input)
    const current = await this.sources.findById(id)
    if (current === undefined) {
      throw new NotFoundError()
    }

    const existing = await this.sources.listAll()
    if (
      existing.some(
        (source) => source.id !== id && sameName(source.name, valid.name),
      )
    ) {
      throw new DuplicateNameError()
    }

    const updated: BalanceSource = {
      ...current,
      name: valid.name,
      initialBalance: valid.initialBalance,
      minimumBalance: valid.minimumBalance,
    }

    await this.sources.save(updated)
    return updated
  }

  /**
   * Archiving is the only removal operation exposed by the application.
   * The record (and any history pointing at it) is preserved.
   */
  async archive(id: string): Promise<BalanceSource> {
    const current = await this.sources.findById(id)
    if (current === undefined) {
      throw new NotFoundError()
    }

    if (current.isArchived) {
      return current
    }

    const archived: BalanceSource = { ...current, isArchived: true }
    await this.sources.save(archived)
    return archived
  }

  async unarchive(id: string): Promise<BalanceSource> {
    const current = await this.sources.findById(id)
    if (current === undefined) {
      throw new NotFoundError()
    }

    if (!current.isArchived) {
      return current
    }

    const active: BalanceSource = { ...current, isArchived: false }
    await this.sources.save(active)
    return active
  }
}
