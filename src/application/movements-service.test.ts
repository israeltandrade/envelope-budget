import { beforeEach, describe, expect, it } from 'vitest'

import type { FinancialTransaction } from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { netMovementForSource } from '../core/balance'
import { makeEnvelope, makeIncomeCategory, makeSource } from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { MovementsService } from './movements-service'
import { NotFoundError, ValidationError } from './errors'

describe('MovementsService (Seam A)', () => {
  let transactions: InMemoryTransactionRepository
  let sources: InMemoryBalanceSourceRepository
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let service: MovementsService
  let nextId: number

  beforeEach(() => {
    transactions = new InMemoryTransactionRepository()
    sources = new InMemoryBalanceSourceRepository()
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    nextId = 0
    service = new MovementsService(
      transactions,
      sources,
      incomeCategories,
      envelopes,
      {
        generateId: () => {
          nextId += 1
          return `movement-${nextId}`
        },
      },
    )

    sources.seed([makeSource({ id: 'wallet', initialBalance: 100_000 })])
    incomeCategories.seed([
      makeIncomeCategory({ id: 'salary', name: 'Salário' }),
    ])
    envelopes.seed([makeEnvelope({ id: 'market', name: 'Mercado' })])
  })

  it('records an expense linked to its source and envelope', async () => {
    const recorded = await service.createExpense({
      amount: 40_000,
      date: '2026-12-05',
      description: '  Compras da semana  ',
      sourceId: 'wallet',
      envelopeId: 'market',
    })

    expect(recorded).toEqual({
      id: 'movement-1',
      amount: 40_000,
      date: '2026-12-05',
      description: 'Compras da semana',
      sourceId: 'wallet',
      type: 'EXPENSE',
      envelopeId: 'market',
      isArchived: false,
    })
    expect(recorded.incomeCategoryId).toBeUndefined()
  })

  it('debits the source when an expense is recorded', async () => {
    await service.createExpense({
      amount: 40_000,
      date: '2026-12-05',
      description: 'Compras da semana',
      sourceId: 'wallet',
      envelopeId: 'market',
    })

    expect(netMovementForSource('wallet', await transactions.listAll())).toBe(
      -40_000,
    )
  })

  it('records an income linked to its source and category', async () => {
    const recorded = await service.createIncome({
      amount: 500_000,
      date: '2026-12-05',
      description: 'Salário de dezembro',
      sourceId: 'wallet',
      incomeCategoryId: 'salary',
    })

    expect(recorded).toMatchObject({
      type: 'INCOME',
      amount: 500_000,
      sourceId: 'wallet',
      incomeCategoryId: 'salary',
    })
    expect(recorded.envelopeId).toBeUndefined()
    expect(netMovementForSource('wallet', await transactions.listAll())).toBe(
      500_000,
    )
  })

  it('lists movements newest first', async () => {
    await service.createExpense({
      amount: 1_000,
      date: '2026-12-01',
      description: 'Primeira',
      sourceId: 'wallet',
      envelopeId: 'market',
    })
    await service.createIncome({
      amount: 2_000,
      date: '2026-12-09',
      description: 'Segunda',
      sourceId: 'wallet',
      incomeCategoryId: 'salary',
    })

    const listed = await service.list()

    expect(
      listed.map((entry: FinancialTransaction) => entry.description),
    ).toEqual(['Segunda', 'Primeira'])
  })

  it.each([
    ['zero amount', { amount: 0 }],
    ['negative amount', { amount: -1 }],
    ['fractional cents', { amount: 10.5 }],
    ['invalid date', { date: '2026-13-40' }],
    ['malformed date', { date: '05/12/2026' }],
  ])('rejects an expense with %s', async (_label, overrides) => {
    await expect(
      service.createExpense({
        amount: 1_000,
        date: '2026-12-05',
        description: 'Teste',
        sourceId: 'wallet',
        envelopeId: 'market',
        ...overrides,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('accepts an empty description', async () => {
    const movement = await service.createExpense({
      amount: 1_000,
      date: '2026-12-05',
      description: '   ',
      sourceId: 'wallet',
      envelopeId: 'market',
    })

    expect(movement.description).toBe('')
  })

  it('rejects unknown or archived references', async () => {
    sources.seed([makeSource({ id: 'old-source', isArchived: true })])
    envelopes.seed([makeEnvelope({ id: 'old-envelope', isArchived: true })])
    incomeCategories.seed([
      makeIncomeCategory({ id: 'old-category', isArchived: true }),
    ])

    const base = {
      amount: 1_000,
      date: '2026-12-05',
      description: 'Teste',
      sourceId: 'wallet',
    }

    await expect(
      service.createExpense({
        ...base,
        sourceId: 'missing',
        envelopeId: 'market',
      }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      service.createExpense({
        ...base,
        sourceId: 'old-source',
        envelopeId: 'market',
      }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      service.createExpense({ ...base, envelopeId: 'missing' }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      service.createExpense({ ...base, envelopeId: 'old-envelope' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      service.createIncome({ ...base, incomeCategoryId: 'missing' }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      service.createIncome({ ...base, incomeCategoryId: 'old-category' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('does not persist a movement when validation fails', async () => {
    await expect(
      service.createExpense({
        amount: 0,
        date: '2026-12-05',
        description: 'Teste',
        sourceId: 'wallet',
        envelopeId: 'market',
      }),
    ).rejects.toBeInstanceOf(ValidationError)

    await expect(transactions.listAll()).resolves.toEqual([])
  })

  describe('update and delete', () => {
    it('updates an expense, keeping its id and type', async () => {
      const created = await service.createExpense({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Antes',
        sourceId: 'wallet',
        envelopeId: 'market',
      })

      const updated = await service.update(created.id, {
        amount: 20_000,
        date: '2026-12-06',
        description: 'Depois',
        sourceId: 'wallet',
        envelopeId: 'market',
      })

      expect(updated).toMatchObject({
        id: created.id,
        type: 'EXPENSE',
        amount: 20_000,
        description: 'Depois',
        envelopeId: 'market',
      })
      expect(await transactions.listAll()).toHaveLength(1)
    })

    it('changes the movement type and swaps the reference', async () => {
      const created = await service.createExpense({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Antes',
        sourceId: 'wallet',
        envelopeId: 'market',
      })

      const updated = await service.update(created.id, {
        amount: 20_000,
        date: '2026-12-06',
        description: 'Agora é uma entrada',
        sourceId: 'wallet',
        incomeCategoryId: 'salary',
      })

      expect(updated).toMatchObject({
        id: created.id,
        type: 'INCOME',
        amount: 20_000,
        incomeCategoryId: 'salary',
      })
      expect(updated.envelopeId).toBeUndefined()
      expect(updated.destinationSourceId).toBeUndefined()

      const [stored] = await transactions.listAll()
      expect(stored).toMatchObject({
        type: 'INCOME',
        incomeCategoryId: 'salary',
      })
      expect(stored?.envelopeId).toBeUndefined()
    })

    it('rejects an update that breaks a reference', async () => {
      const created = await service.createExpense({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Teste',
        sourceId: 'wallet',
        envelopeId: 'market',
      })

      await expect(
        service.update(created.id, {
          amount: 10_000,
          date: '2026-12-05',
          description: 'Teste',
          sourceId: 'wallet',
          envelopeId: 'missing',
        }),
      ).rejects.toBeInstanceOf(NotFoundError)
    })

    it('archives a movement', async () => {
      const created = await service.createIncome({
        amount: 50_000,
        date: '2026-12-05',
        description: 'Salário',
        sourceId: 'wallet',
        incomeCategoryId: 'salary',
      })

      await service.archive(created.id)

      const all = await transactions.listAll()
      expect(all).toHaveLength(1)
      expect(all[0]!.isArchived).toBe(true)
    })

    it('fails to update or archive an unknown movement', async () => {
      await expect(
        service.update('missing', {
          amount: 10_000,
          date: '2026-12-05',
          description: 'Teste',
          sourceId: 'wallet',
          envelopeId: 'market',
        }),
      ).rejects.toBeInstanceOf(NotFoundError)
      await expect(service.archive('missing')).rejects.toBeInstanceOf(
        NotFoundError,
      )
    })

    it('saves when the reference is not changed but is archived', async () => {
      // Create an income linked to an active category
      const income = await service.createIncome({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Salário',
        sourceId: 'wallet',
        incomeCategoryId: 'salary',
      })

      // Archive the category
      const allCategories = await incomeCategories.listAll()
      const archivedCategory = allCategories.find((c) => c.id === 'salary')
      if (archivedCategory) {
        await incomeCategories.save({
          ...archivedCategory,
          isArchived: true,
        })
      }

      // Update the income keeping the same archived reference
      const updated = await service.update(income.id, {
        amount: 10_000,
        date: '2026-12-05',
        description: 'Salário atualizado',
        sourceId: 'wallet',
        incomeCategoryId: 'salary',
      })

      expect(updated.incomeCategoryId).toBe('salary')
    })

    it('rejects when changing to an archived reference', async () => {
      // Create two expenses: one linked to 'market' (active), one to 'grocery' (archived)
      const allEnvelopes = await envelopes.listAll()
      const marketEnvelope = allEnvelopes.find((e) => e.id === 'market')
      if (marketEnvelope) {
        await envelopes.save({
          ...marketEnvelope,
          isArchived: true,
        })
      }

      // Create a new envelope to point to
      await envelopes.save(
        makeEnvelope({ id: 'new-envelope', name: 'Novo Envelope' }),
      )

      const expense = await service.createExpense({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Compras',
        sourceId: 'wallet',
        envelopeId: 'new-envelope',
      })

      // Try to update the expense to point to the archived market envelope
      await expect(
        service.update(expense.id, {
          amount: 10_000,
          date: '2026-12-05',
          description: 'Compras atualizadas',
          sourceId: 'wallet',
          envelopeId: 'market',
        }),
      ).rejects.toThrow('O Envelope está arquivado.')
    })

    it('rejects when changing to a new archived source', async () => {
      // Create a transfer linked to an active destination
      sources.seed([makeSource({ id: 'bank', initialBalance: 10_000 })])
      const transfer = await service.createTransfer({
        amount: 5_000,
        date: '2026-12-05',
        description: 'Transferência',
        sourceId: 'wallet',
        destinationSourceId: 'bank',
      })

      // Archive the bank source
      const allSources = await sources.listAll()
      const archivedBank = allSources.find((s) => s.id === 'bank')
      if (archivedBank) {
        await sources.save({
          ...archivedBank,
          isArchived: true,
        })
      }

      // Try to update the transfer to point to the archived destination
      await expect(
        service.update(transfer.id, {
          amount: 5_000,
          date: '2026-12-05',
          description: 'Transferência atualizada',
          sourceId: 'wallet',
          destinationSourceId: 'bank',
        }),
      ).rejects.toThrow('A Fonte de Saldo está arquivada.')
    })

    it('rejects when updating to a non-existent reference', async () => {
      // Create an expense
      const expense = await service.createExpense({
        amount: 10_000,
        date: '2026-12-05',
        description: 'Compras',
        sourceId: 'wallet',
        envelopeId: 'market',
      })

      // Try to update the expense to point to a non-existent envelope
      await expect(
        service.update(expense.id, {
          amount: 10_000,
          date: '2026-12-05',
          description: 'Compras atualizadas',
          sourceId: 'wallet',
          envelopeId: 'non-existent',
        }),
      ).rejects.toThrow('Envelope não encontrado.')
    })
  })

  describe('createTransfer', () => {
    beforeEach(() => {
      sources.seed([makeSource({ id: 'bank', initialBalance: 10_000 })])
    })

    it('debits the origin and credits the destination in one record', async () => {
      const recorded = await service.createTransfer({
        amount: 30_000,
        date: '2026-12-05',
        description: 'Transfere para o banco',
        sourceId: 'wallet',
        destinationSourceId: 'bank',
      })

      expect(recorded).toEqual({
        id: 'movement-1',
        amount: 30_000,
        date: '2026-12-05',
        description: 'Transfere para o banco',
        sourceId: 'wallet',
        destinationSourceId: 'bank',
        type: 'TRANSFER',
        isArchived: false,
      })
      expect(recorded.envelopeId).toBeUndefined()
      expect(recorded.incomeCategoryId).toBeUndefined()

      const all = await transactions.listAll()
      expect(netMovementForSource('wallet', all)).toBe(-30_000)
      expect(netMovementForSource('bank', all)).toBe(30_000)
    })

    it('rejects a transfer whose origin equals its destination', async () => {
      await expect(
        service.createTransfer({
          amount: 5_000,
          date: '2026-12-05',
          description: 'Mesma fonte',
          sourceId: 'wallet',
          destinationSourceId: 'wallet',
        }),
      ).rejects.toBeInstanceOf(ValidationError)
    })

    it('rejects an unknown or archived destination source', async () => {
      sources.seed([makeSource({ id: 'old-bank', isArchived: true })])

      await expect(
        service.createTransfer({
          amount: 5_000,
          date: '2026-12-05',
          description: 'Teste',
          sourceId: 'wallet',
          destinationSourceId: 'missing',
        }),
      ).rejects.toBeInstanceOf(NotFoundError)
      await expect(
        service.createTransfer({
          amount: 5_000,
          date: '2026-12-05',
          description: 'Teste',
          sourceId: 'wallet',
          destinationSourceId: 'old-bank',
        }),
      ).rejects.toBeInstanceOf(ValidationError)
    })
  })
})
