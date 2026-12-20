import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { BalanceSource } from '../domain/balance-source'
import type { IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import { EnvelopeBudgetDatabase } from './database'
import {
  DexieBalanceSourceRepository,
  DexieExpenseEnvelopeRepository,
  DexieIncomeCategoryRepository,
  DexiePurgeRepository,
  DexieTransactionRepository,
} from './dexie-repositories'

let databaseCounter = 0

describe('Dexie adapters (Seam C)', () => {
  let databaseName: string
  let database: EnvelopeBudgetDatabase
  let sources: DexieBalanceSourceRepository

  beforeEach(() => {
    databaseCounter += 1
    databaseName = `envelope-budget-test-${databaseCounter}`
    database = new EnvelopeBudgetDatabase(databaseName)
    sources = new DexieBalanceSourceRepository(database)
  })

  afterEach(async () => {
    await database.delete()
  })

  it('adds, reads and lists Balance Sources', async () => {
    const source = makeSource({ name: 'Carteira' })

    await sources.add(source)

    await expect(sources.findById(source.id)).resolves.toEqual(source)
    await expect(sources.listAll()).resolves.toEqual([source])
  })

  it('saves changes, including archiving', async () => {
    const source = makeSource({ name: 'Carteira' })
    await sources.add(source)

    const archived: BalanceSource = { ...source, isArchived: true }
    await sources.save(archived)

    await expect(sources.findById(source.id)).resolves.toEqual(archived)
  })

  it('persists data across database connections', async () => {
    const source = makeSource({ name: 'Poupança' })
    await sources.add(source)
    database.close()

    const reopenedDatabase = new EnvelopeBudgetDatabase(databaseName)
    const reopenedSources = new DexieBalanceSourceRepository(reopenedDatabase)

    await expect(reopenedSources.findById(source.id)).resolves.toEqual(source)
    await expect(reopenedSources.listAll()).resolves.toEqual([source])

    await reopenedDatabase.delete()
  })

  it('rejects two Balance Sources with the same exact name at the store level', async () => {
    await sources.add(makeSource({ id: 'one', name: 'Carteira' }))

    await expect(
      sources.add(makeSource({ id: 'two', name: 'Carteira' })),
    ).rejects.toThrow()
  })

  it('reads stored transactions used to derive balances', async () => {
    const transactions = new DexieTransactionRepository(database)
    const transaction = makeTransaction({ sourceId: 'carteira' })

    await database.transactions.add(transaction)

    await expect(transactions.listAll()).resolves.toEqual([transaction])
  })

  it('adds a Movimentação and persists it across connections', async () => {
    const transactions = new DexieTransactionRepository(database)
    const transaction = makeTransaction({
      type: 'EXPENSE',
      sourceId: 'carteira',
      envelopeId: 'mercado',
      amount: 4_250,
    })

    await transactions.add(transaction)
    await expect(transactions.listAll()).resolves.toEqual([transaction])

    database.close()
    const reopenedDatabase = new EnvelopeBudgetDatabase(databaseName)
    const reopenedTransactions = new DexieTransactionRepository(
      reopenedDatabase,
    )

    await expect(reopenedTransactions.listAll()).resolves.toEqual([transaction])

    await reopenedDatabase.delete()
  })

  it('saves and deletes a Movimentação', async () => {
    const transactions = new DexieTransactionRepository(database)
    const transaction = makeTransaction({ sourceId: 'carteira' })
    await transactions.add(transaction)

    const updated: import('../domain/balance-source').FinancialTransaction = {
      ...transaction,
      amount: 9_999,
    }
    await transactions.save(updated)
    await expect(transactions.listAll()).resolves.toEqual([updated])

    await transactions.archive(updated.id)
    // Archived transactions are still in listAll(), but filtered by list()
    await expect(transactions.listAll()).resolves.toHaveLength(1)
    const archived = (await transactions.listAll())[0]!
    expect(archived.isArchived).toBe(true)

    // Unarchive
    await transactions.unarchive(updated.id)
    const unarchived = (await transactions.listAll())[0]!
    expect(unarchived.isArchived).toBe(false)
  })
})

describe('Dexie planned item adapters (Seam C)', () => {
  let databaseName: string
  let database: EnvelopeBudgetDatabase
  let incomeCategories: DexieIncomeCategoryRepository
  let envelopes: DexieExpenseEnvelopeRepository

  beforeEach(() => {
    databaseCounter += 1
    databaseName = `envelope-budget-plan-test-${databaseCounter}`
    database = new EnvelopeBudgetDatabase(databaseName)
    incomeCategories = new DexieIncomeCategoryRepository(database)
    envelopes = new DexieExpenseEnvelopeRepository(database)
  })

  afterEach(async () => {
    await database.delete()
  })

  it('adds, reads and lists Income Categories', async () => {
    const category = makeIncomeCategory({ name: 'Salário' })

    await incomeCategories.add(category)

    await expect(incomeCategories.findById(category.id)).resolves.toEqual(
      category,
    )
    await expect(incomeCategories.listAll()).resolves.toEqual([category])
  })

  it('adds, reads and lists Envelopes', async () => {
    const envelope = makeEnvelope({ name: 'Mercado' })

    await envelopes.add(envelope)

    await expect(envelopes.findById(envelope.id)).resolves.toEqual(envelope)
    await expect(envelopes.listAll()).resolves.toEqual([envelope])
  })

  it('saves planned amount changes and archiving', async () => {
    const category = makeIncomeCategory({ name: 'Salário' })
    await incomeCategories.add(category)

    const updated: IncomeCategory = {
      ...category,
      plannedAmount: 900_000,
      isArchived: true,
    }
    await incomeCategories.save(updated)

    await expect(incomeCategories.findById(category.id)).resolves.toEqual(
      updated,
    )
  })

  it('persists planned items across database connections', async () => {
    const category = makeIncomeCategory({ name: 'Vendas' })
    const envelope = makeEnvelope({ name: 'Transporte' })
    await incomeCategories.add(category)
    await envelopes.add(envelope)
    database.close()

    const reopenedDatabase = new EnvelopeBudgetDatabase(databaseName)
    const reopenedIncome = new DexieIncomeCategoryRepository(reopenedDatabase)
    const reopenedEnvelopes = new DexieExpenseEnvelopeRepository(
      reopenedDatabase,
    )

    await expect(reopenedIncome.listAll()).resolves.toEqual([category])
    await expect(reopenedEnvelopes.listAll()).resolves.toEqual([envelope])

    await reopenedDatabase.delete()
  })

  it('rejects duplicate exact names per planned item kind', async () => {
    await incomeCategories.add(
      makeIncomeCategory({ id: 'income-one', name: 'Vendas' }),
    )
    await envelopes.add(makeEnvelope({ id: 'envelope-one', name: 'Mercado' }))

    await expect(
      incomeCategories.add(
        makeIncomeCategory({ id: 'income-two', name: 'Vendas' }),
      ),
    ).rejects.toThrow()
    await expect(
      envelopes.add(makeEnvelope({ id: 'envelope-two', name: 'Mercado' })),
    ).rejects.toThrow()
  })

  it('purges a source and its cascaded movements atomically', async () => {
    const sources = new DexieBalanceSourceRepository(database)
    const transactions = new DexieTransactionRepository(database)
    const purge = new DexiePurgeRepository(database)

    await sources.add(
      makeSource({ id: 'wallet', name: 'Carteira', isArchived: true }),
    )
    await envelopes.add(
      makeEnvelope({ id: 'market', name: 'Mercado', isArchived: true }),
    )

    const cascaded = makeTransaction({
      id: 'cascaded',
      type: 'EXPENSE',
      sourceId: 'wallet',
      envelopeId: 'market',
      isArchived: true,
    })
    const kept = makeTransaction({
      id: 'kept',
      type: 'INCOME',
      sourceId: 'other',
      incomeCategoryId: 'salary',
    })
    await transactions.add(cascaded)
    await transactions.add(kept)

    await purge.purge({ kind: 'balanceSource', id: 'wallet' }, ['cascaded'])

    await expect(sources.findById('wallet')).resolves.toBeUndefined()
    await expect(transactions.listAll()).resolves.toEqual([kept])
    await expect(envelopes.findById('market')).resolves.toBeDefined()
  })

  it('purges selected movements atomically and revalidates every id', async () => {
    const transactions = new DexieTransactionRepository(database)
    const purge = new DexiePurgeRepository(database)

    const first = makeTransaction({ id: 'first' })
    const second = makeTransaction({ id: 'second' })
    const kept = makeTransaction({ id: 'kept' })
    await transactions.add(first)
    await transactions.add(second)
    await transactions.add(kept)

    await expect(purge.purgeTransactions(['first', 'missing'])).resolves.toBe(
      false,
    )
    await expect(transactions.listAll()).resolves.toHaveLength(3)

    await expect(
      purge.purgeTransactions(['first', 'second', 'first']),
    ).resolves.toBe(true)
    await expect(transactions.listAll()).resolves.toEqual([kept])
  })
})
