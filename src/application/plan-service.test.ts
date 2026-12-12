import { beforeEach, describe, expect, it } from 'vitest'

import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { DuplicateNameError, NotFoundError, ValidationError } from './errors'
import { PlanService } from './plan-service'

describe('PlanService (Seam A)', () => {
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactions: InMemoryTransactionRepository
  let service: PlanService
  let nextId: number

  beforeEach(() => {
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    transactions = new InMemoryTransactionRepository()
    nextId = 0
    service = new PlanService(incomeCategories, envelopes, transactions, {
      generateId: () => {
        nextId += 1
        return `generated-${nextId}`
      },
      now: () => new Date(2026, 11, 9),
    })
  })

  it('creates an Income Category with normalized name and planned amount', async () => {
    const created = await service.createIncomeCategory({
      name: '  Salário  ',
      plannedAmount: 500_000,
    })

    expect(created).toEqual({
      id: 'generated-1',
      name: 'Salário',
      plannedAmount: 500_000,
      isArchived: false,
    })
    await expect(incomeCategories.findById(created.id)).resolves.toEqual(
      created,
    )
  })

  it('creates an Expense Envelope with normalized name and planned amount', async () => {
    const created = await service.createEnvelope({
      name: '  Mercado  ',
      plannedAmount: 120_000,
    })

    expect(created).toEqual({
      id: 'generated-1',
      name: 'Mercado',
      plannedAmount: 120_000,
      isArchived: false,
    })
    await expect(envelopes.findById(created.id)).resolves.toEqual(created)
  })

  it.each([
    ['empty name', { name: '   ', plannedAmount: 0 }],
    ['negative amount', { name: 'Salário', plannedAmount: -1 }],
    ['fractional cents', { name: 'Salário', plannedAmount: 10.5 }],
  ])('rejects an Income Category with %s', async (_label, input) => {
    await expect(service.createIncomeCategory(input)).rejects.toBeInstanceOf(
      ValidationError,
    )
  })

  it('rejects a duplicate Income Category name regardless of case and spaces', async () => {
    await service.createIncomeCategory({ name: 'Vendas', plannedAmount: 0 })

    await expect(
      service.createIncomeCategory({ name: '  vendas ', plannedAmount: 1 }),
    ).rejects.toBeInstanceOf(DuplicateNameError)
  })

  it('rejects a duplicate Envelope name regardless of case and spaces', async () => {
    await service.createEnvelope({ name: 'Mercado', plannedAmount: 0 })

    await expect(
      service.createEnvelope({ name: '  mercado ', plannedAmount: 1 }),
    ).rejects.toBeInstanceOf(DuplicateNameError)
  })

  it('allows the same name for an Income Category and an Envelope', async () => {
    await service.createIncomeCategory({ name: 'Ajuda', plannedAmount: 10_000 })

    await expect(
      service.createEnvelope({ name: 'Ajuda', plannedAmount: 5_000 }),
    ).resolves.toMatchObject({ name: 'Ajuda' })
  })

  it('edits an Income Category and keeps its id', async () => {
    const created = await service.createIncomeCategory({
      name: 'Salário',
      plannedAmount: 100_000,
    })

    const updated = await service.updateIncomeCategory(created.id, {
      name: 'Salário principal',
      plannedAmount: 200_000,
    })

    expect(updated).toEqual({
      ...created,
      name: 'Salário principal',
      plannedAmount: 200_000,
    })
  })

  it('edits an Envelope and keeps its id', async () => {
    const created = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 50_000,
    })

    const updated = await service.updateEnvelope(created.id, {
      name: 'Mercado da semana',
      plannedAmount: 70_000,
    })

    expect(updated).toEqual({
      ...created,
      name: 'Mercado da semana',
      plannedAmount: 70_000,
    })
  })

  it('rejects renaming to another item of the same type', async () => {
    await service.createIncomeCategory({ name: 'Salário', plannedAmount: 0 })
    const sales = await service.createIncomeCategory({
      name: 'Vendas',
      plannedAmount: 0,
    })

    await expect(
      service.updateIncomeCategory(sales.id, {
        name: 'salário',
        plannedAmount: 0,
      }),
    ).rejects.toBeInstanceOf(DuplicateNameError)
  })

  it('archives instead of deleting and preserves the record', async () => {
    const created = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 50_000,
    })

    const archived = await service.archiveEnvelope(created.id)

    expect(archived.isArchived).toBe(true)
    await expect(envelopes.findById(created.id)).resolves.toMatchObject({
      id: created.id,
      isArchived: true,
    })
  })

  it('exposes no physical deletion operation', () => {
    expect('delete' in service).toBe(false)
    expect('remove' in service).toBe(false)
  })

  it('unarchives an item without losing its identity', async () => {
    const created = await service.createIncomeCategory({
      name: 'Vendas',
      plannedAmount: 10_000,
    })
    await service.archiveIncomeCategory(created.id)

    const active = await service.unarchiveIncomeCategory(created.id)

    expect(active).toMatchObject({ id: created.id, isArchived: false })
  })

  it('fails updates, archives and unarchives for an unknown item', async () => {
    await expect(
      service.updateEnvelope('missing', { name: 'Mercado', plannedAmount: 0 }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(service.archiveEnvelope('missing')).rejects.toBeInstanceOf(
      NotFoundError,
    )
    await expect(
      service.unarchiveIncomeCategory('missing'),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('builds the current-period plan with totals, shares and archived items', async () => {
    incomeCategories.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 300_000,
      }),
      makeIncomeCategory({
        id: 'sales',
        name: 'Vendas',
        plannedAmount: 200_000,
      }),
      makeIncomeCategory({
        id: 'old',
        name: 'Antiga',
        plannedAmount: 900_000,
        isArchived: true,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 100_000 }),
      makeEnvelope({ id: 'rent', name: 'Aluguel', plannedAmount: 50_000 }),
    ])

    const summary = await service.getPlan()

    expect(summary.period).toBe('2026-12')
    expect(summary.totalPlannedIncome).toBe(500_000)
    expect(summary.totalPlannedEnvelopes).toBe(150_000)
    expect(summary.plannedBalance).toBe(350_000)
    expect(summary.incomeCategories.map(({ item }) => item.name)).toEqual([
      'Antiga',
      'Salário',
      'Vendas',
    ])
    expect(summary.incomeCategories).toMatchObject([
      { item: { id: 'old', isArchived: true }, share: 0 },
      { item: { id: 'salary' }, share: 0.6 },
      { item: { id: 'sales' }, share: 0.4 },
    ])
    expect(summary.envelopes.map(({ item }) => item.name)).toEqual([
      'Aluguel',
      'Mercado',
    ])
  })

  it('feeds current-period movimentações into realized and spent values', async () => {
    incomeCategories.seed([
      makeIncomeCategory({ id: 'salary', plannedAmount: 300_000 }),
    ])
    envelopes.seed([makeEnvelope({ id: 'market', plannedAmount: 100_000 })])
    transactions.seed([
      makeTransaction({
        type: 'INCOME',
        incomeCategoryId: 'salary',
        amount: 250_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 40_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 990_000,
        date: '2026-11-30',
      }),
    ])

    const summary = await service.getPlan()

    expect(summary.incomeCategories[0]).toMatchObject({
      realized: 250_000,
      occasions: 1,
    })
    expect(summary.envelopes[0]).toMatchObject({
      spent: 40_000,
      remaining: 60_000,
      occasions: 1,
    })
    expect(summary.totalRealizedIncome).toBe(250_000)
    expect(summary.totalSpentEnvelopes).toBe(40_000)
  })

  it('excludes archived Movimentações from realized and spent values', async () => {
    incomeCategories.seed([
      makeIncomeCategory({ id: 'salary', plannedAmount: 300_000 }),
    ])
    envelopes.seed([makeEnvelope({ id: 'market', plannedAmount: 100_000 })])
    transactions.seed([
      makeTransaction({
        type: 'INCOME',
        incomeCategoryId: 'salary',
        amount: 250_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 40_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 99_000,
        date: '2026-12-07',
        isArchived: true,
      }),
    ])

    const summary = await service.getPlan()

    expect(summary.incomeCategories[0]).toMatchObject({
      realized: 250_000,
      occasions: 1,
    })
    expect(summary.envelopes[0]).toMatchObject({
      spent: 40_000,
      remaining: 60_000,
      occasions: 1,
    })
    expect(summary.totalRealizedIncome).toBe(250_000)
    expect(summary.totalSpentEnvelopes).toBe(40_000)
  })

  it('sorts items by name using pt-BR collation', async () => {
    incomeCategories.seed([
      makeIncomeCategory({ id: 'z', name: 'Zebra' }),
      makeIncomeCategory({ id: 'a', name: 'Água' }),
      makeIncomeCategory({ id: 'b', name: 'Banco' }),
    ])

    const summary = await service.getPlan()

    expect(summary.incomeCategories.map(({ item }) => item.name)).toEqual([
      'Água',
      'Banco',
      'Zebra',
    ])
  })
})
