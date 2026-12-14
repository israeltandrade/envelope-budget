import { beforeEach, describe, expect, it } from 'vitest'

import { makeSource, makeTransaction } from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { BalanceSourcesService } from './balance-sources-service'
import { DuplicateNameError, NotFoundError, ValidationError } from './errors'

describe('BalanceSourcesService (Seam A)', () => {
  let sources: InMemoryBalanceSourceRepository
  let transactions: InMemoryTransactionRepository
  let service: BalanceSourcesService
  let nextId: number

  beforeEach(() => {
    sources = new InMemoryBalanceSourceRepository()
    transactions = new InMemoryTransactionRepository()
    nextId = 0
    service = new BalanceSourcesService(sources, transactions, {
      generateId: () => {
        nextId += 1
        return `generated-${nextId}`
      },
    })
  })

  it('creates a Balance Source with normalized name and persisted values', async () => {
    const created = await service.create({
      name: '  Carteira  ',
      initialBalance: 150_000,
      minimumBalance: 30_000,
    })

    expect(created).toEqual({
      id: 'generated-1',
      name: 'Carteira',
      initialBalance: 150_000,
      minimumBalance: 30_000,
      isArchived: false,
    })
    await expect(sources.findById(created.id)).resolves.toEqual(created)
  })

  it('lists active sources with current balance and distance to minimum', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
      }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'income',
        sourceId: 'carteira',
        type: 'INCOME',
        amount: 25_000,
      }),
      makeTransaction({
        id: 'expense',
        sourceId: 'carteira',
        type: 'EXPENSE',
        amount: 40_000,
      }),
      makeTransaction({
        id: 'transfer',
        sourceId: 'carteira',
        destinationSourceId: 'poupanca',
        type: 'TRANSFER',
        amount: 10_000,
      }),
    ])

    const [summary] = await service.list()

    expect(summary).toMatchObject({
      source: { id: 'carteira' },
      netMovement: -25_000,
      currentBalance: 75_000,
      distanceToMinimum: 55_000,
      movementCount: 3,
    })
  })

  it('excludes archived Movimentações from the current balance', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
      }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'income',
        sourceId: 'carteira',
        type: 'INCOME',
        amount: 25_000,
      }),
      makeTransaction({
        id: 'archived-expense',
        sourceId: 'carteira',
        type: 'EXPENSE',
        amount: 40_000,
        isArchived: true,
      }),
    ])

    const [summary] = await service.list()

    // The archived Saída no longer feeds the balance: 100_000 + 25_000.
    expect(summary).toMatchObject({
      source: { id: 'carteira' },
      netMovement: 25_000,
      currentBalance: 125_000,
      distanceToMinimum: 105_000,
      movementCount: 1,
    })
  })

  it('rejects a duplicate name regardless of case and surrounding spaces', async () => {
    await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })

    await expect(
      service.create({
        name: '  carteira ',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ).rejects.toBeInstanceOf(DuplicateNameError)
  })

  it('rejects an empty name', async () => {
    await expect(
      service.create({
        name: '   ',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it.each([
    ['negative initial balance', { initialBalance: -1, minimumBalance: 0 }],
    ['negative minimum balance', { initialBalance: 0, minimumBalance: -1 }],
    ['fractional cents', { initialBalance: 10.5, minimumBalance: 0 }],
  ])('rejects %s', async (_label, values) => {
    await expect(
      service.create({ name: 'Carteira', ...values }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('edits name and balances while keeping the same id', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 10_000,
      minimumBalance: 1_000,
    })

    const updated = await service.update(created.id, {
      name: 'Carteira principal',
      initialBalance: 20_000,
      minimumBalance: 5_000,
    })

    expect(updated).toEqual({
      ...created,
      name: 'Carteira principal',
      initialBalance: 20_000,
      minimumBalance: 5_000,
    })
    await expect(service.list()).resolves.toMatchObject([
      { source: { id: created.id, name: 'Carteira principal' } },
    ])
  })

  it('allows keeping the same name when editing itself', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 10_000,
      minimumBalance: 1_000,
    })

    await expect(
      service.update(created.id, {
        name: 'Carteira',
        initialBalance: 20_000,
        minimumBalance: 2_000,
      }),
    ).resolves.toMatchObject({ name: 'Carteira' })
  })

  it('rejects renaming to another source name', async () => {
    await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    const poupanca = await service.create({
      name: 'Poupança',
      initialBalance: 0,
      minimumBalance: 0,
    })

    await expect(
      service.update(poupanca.id, {
        name: 'CARTEIRA',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ).rejects.toBeInstanceOf(DuplicateNameError)
  })

  it('archives instead of deleting and preserves the record', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 10_000,
      minimumBalance: 1_000,
    })

    const archived = await service.archive(created.id)

    expect(archived.isArchived).toBe(true)
    await expect(sources.findById(created.id)).resolves.toMatchObject({
      id: created.id,
      isArchived: true,
    })
    await expect(service.list()).resolves.toEqual([])
    await expect(
      service.list({ includeArchived: true }),
    ).resolves.toMatchObject([{ source: { id: created.id, isArchived: true } }])
  })

  it('exposes no physical deletion operation', () => {
    expect('delete' in service).toBe(false)
    expect('remove' in service).toBe(false)
  })

  it('unarchives a source without losing its identity', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 10_000,
      minimumBalance: 1_000,
    })
    await service.archive(created.id)

    const active = await service.unarchive(created.id)

    expect(active).toMatchObject({ id: created.id, isArchived: false })
    await expect(service.list()).resolves.toMatchObject([
      { source: { id: created.id, isArchived: false } },
    ])
  })

  it('is idempotent when unarchiving an already active source', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })

    await expect(service.unarchive(created.id)).resolves.toMatchObject({
      id: created.id,
      isArchived: false,
    })
  })

  it('fails updates and archives for an unknown source', async () => {
    await expect(
      service.update('missing', {
        name: 'Carteira',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ).rejects.toBeInstanceOf(NotFoundError)

    await expect(service.archive('missing')).rejects.toBeInstanceOf(
      NotFoundError,
    )
    await expect(service.unarchive('missing')).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })

  it('is idempotent when archiving an already archived source', async () => {
    const created = await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })

    await service.archive(created.id)
    const archivedAgain = await service.archive(created.id)

    expect(archivedAgain).toMatchObject({ id: created.id, isArchived: true })
  })

  it('sorts sources by name using pt-BR collation', async () => {
    await service.create({
      name: 'Zebra',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await service.create({ name: 'Água', initialBalance: 0, minimumBalance: 0 })
    await service.create({
      name: 'Banco',
      initialBalance: 0,
      minimumBalance: 0,
    })

    const names = (await service.list()).map(({ source }) => source.name)

    expect(names).toEqual(['Água', 'Banco', 'Zebra'])
  })
})
