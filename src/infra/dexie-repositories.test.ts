import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { BalanceSource } from '../domain/balance-source'
import { makeSource, makeTransaction } from '../test/factories'
import { EnvelopeBudgetDatabase } from './database'
import {
  DexieBalanceSourceRepository,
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
})
