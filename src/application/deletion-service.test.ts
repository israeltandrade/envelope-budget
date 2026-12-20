import { beforeEach, describe, expect, it } from 'vitest'

import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { DeletionService } from './deletion-service'
import { NotFoundError, ValidationError } from './errors'

describe('DeletionService', () => {
  let sources: InMemoryBalanceSourceRepository
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactions: InMemoryTransactionRepository
  let service: DeletionService

  beforeEach(() => {
    sources = new InMemoryBalanceSourceRepository()
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    transactions = new InMemoryTransactionRepository()

    sources.seed([
      makeSource({ id: 'wallet', name: 'Carteira', isArchived: true }),
      makeSource({ id: 'bank', name: 'Banco', isArchived: false }),
    ])
    incomeCategories.seed([
      makeIncomeCategory({ id: 'salary', name: 'Salário', isArchived: true }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', isArchived: true }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'expense-wallet',
        description: 'Mercado da carteira',
        type: 'EXPENSE',
        amount: 4_000,
        date: '2026-12-03',
        sourceId: 'wallet',
        envelopeId: 'market',
        isArchived: true,
      }),
      makeTransaction({
        id: 'income-wallet',
        description: 'Salário na carteira',
        type: 'INCOME',
        amount: 10_000,
        date: '2026-12-02',
        sourceId: 'wallet',
        incomeCategoryId: 'salary',
        isArchived: false,
      }),
      makeTransaction({
        id: 'transfer-wallet-bank',
        description: 'Carteira para banco',
        type: 'TRANSFER',
        amount: 5_000,
        date: '2026-12-04',
        sourceId: 'wallet',
        destinationSourceId: 'bank',
        isArchived: false,
      }),
      makeTransaction({
        id: 'expense-bank',
        description: 'Mercado do banco',
        type: 'EXPENSE',
        amount: 2_000,
        date: '2026-12-01',
        sourceId: 'bank',
        envelopeId: 'market',
        isArchived: false,
      }),
    ])

    service = new DeletionService(
      sources,
      incomeCategories,
      envelopes,
      transactions,
      new InMemoryPurgeRepository(
        sources,
        incomeCategories,
        envelopes,
        transactions,
      ),
    )
  })

  it('previews and deletes a source with every movement that touches it', async () => {
    const impact = await service.preview({
      kind: 'balanceSource',
      id: 'wallet',
    })

    expect(impact.name).toBe('Carteira')
    expect(impact.transactions.map((transaction) => transaction.id)).toEqual([
      'transfer-wallet-bank',
      'expense-wallet',
      'income-wallet',
    ])
    expect(impact.totalAmount).toBe(19_000)

    await service.purge({ kind: 'balanceSource', id: 'wallet' })

    expect(await sources.findById('wallet')).toBeUndefined()
    expect(await sources.findById('bank')).toBeDefined()
    const remaining = await transactions.listAll()
    expect(remaining.map((transaction) => transaction.id)).toEqual([
      'expense-bank',
    ])
  })

  it('refuses to delete an active source', async () => {
    await expect(
      service.preview({ kind: 'balanceSource', id: 'bank' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      service.preview({ kind: 'balanceSource', id: 'bank' }),
    ).rejects.toThrow(/Arquive a Fonte de Saldo/)
  })

  it('throws NotFound for a missing target', async () => {
    await expect(
      service.preview({ kind: 'balanceSource', id: 'missing' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('cascades only the movements that use the envelope', async () => {
    const impact = await service.preview({
      kind: 'expenseEnvelope',
      id: 'market',
    })

    expect(impact.transactions.map((transaction) => transaction.id)).toEqual([
      'expense-wallet',
      'expense-bank',
    ])
    expect(impact.totalAmount).toBe(6_000)

    await service.purge({ kind: 'expenseEnvelope', id: 'market' })

    expect(await envelopes.findById('market')).toBeUndefined()
    expect(await transactions.listAll()).toHaveLength(2)
  })

  it('cascades only the movements that use the income category', async () => {
    const impact = await service.preview({
      kind: 'incomeCategory',
      id: 'salary',
    })

    expect(impact.transactions.map((transaction) => transaction.id)).toEqual([
      'income-wallet',
    ])

    await service.purge({ kind: 'incomeCategory', id: 'salary' })

    expect(await incomeCategories.findById('salary')).toBeUndefined()
    expect(await transactions.listAll()).toHaveLength(3)
  })

  it('deletes a single archived movement when the target is a movement', async () => {
    const impact = await service.preview({
      kind: 'transaction',
      id: 'expense-wallet',
    })

    expect(impact.name).toBe('Mercado da carteira')
    expect(impact.transactions).toHaveLength(1)

    await service.purge({ kind: 'transaction', id: 'expense-wallet' })

    expect(await transactions.listAll()).toHaveLength(3)
  })

  it('previews selected movements newest-first without cascading', async () => {
    const impact = await service.previewMovements([
      'expense-bank',
      'income-wallet',
      'expense-bank',
    ])

    expect(impact.kind).toBe('movements')
    expect(impact.transactions.map((transaction) => transaction.id)).toEqual([
      'income-wallet',
      'expense-bank',
    ])
    expect(impact.totalAmount).toBe(12_000)
  })

  it('rejects empty and unknown batches before opening a preview', async () => {
    await expect(service.previewMovements([])).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(
      service.previewMovements(['expense-bank', 'missing']),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('purges exactly the selected movements', async () => {
    await service.purgeMovements(['expense-wallet', 'transfer-wallet-bank'])

    const remaining = await transactions.listAll()
    expect(remaining.map((transaction) => transaction.id).sort()).toEqual([
      'expense-bank',
      'income-wallet',
    ])
  })

  it('deletes nothing when one selected movement vanished before the purge', async () => {
    await service.purge({ kind: 'transaction', id: 'expense-bank' })

    await expect(
      service.purgeMovements(['expense-wallet', 'expense-bank']),
    ).rejects.toBeInstanceOf(NotFoundError)

    const remaining = await transactions.listAll()
    expect(remaining.map((transaction) => transaction.id).sort()).toEqual(
      ['expense-wallet', 'income-wallet', 'transfer-wallet-bank'].sort(),
    )
  })

  it('deletes an active movement directly without requiring archive first', async () => {
    const impact = await service.preview({
      kind: 'transaction',
      id: 'income-wallet',
    })

    expect(impact.name).toBe('Salário na carteira')
    expect(impact.transactions).toHaveLength(1)

    await service.purge({ kind: 'transaction', id: 'income-wallet' })

    expect(await transactions.listAll()).toHaveLength(3)
  })
})
