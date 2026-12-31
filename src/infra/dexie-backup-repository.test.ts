import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { BackupData } from '../application/ports'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import { EnvelopeBudgetDatabase } from './database'
import {
  DexieBackupRepository,
  DexieBalanceSourceRepository,
  DexieExpenseEnvelopeRepository,
  DexieIncomeCategoryRepository,
  DexieToolboxNoteRepository,
  DexieTransactionRepository,
} from './dexie-repositories'

let databaseCounter = 0

describe('DexieBackupRepository (Seam C)', () => {
  let databaseName: string
  let database: EnvelopeBudgetDatabase
  let backup: DexieBackupRepository

  beforeEach(() => {
    databaseCounter += 1
    databaseName = `envelope-budget-backup-${databaseCounter}`
    database = new EnvelopeBudgetDatabase(databaseName)
    backup = new DexieBackupRepository(database)
  })

  afterEach(async () => {
    await database.delete()
  })

  async function seedState(): Promise<void> {
    const sources = new DexieBalanceSourceRepository(database)
    const incomeCategories = new DexieIncomeCategoryRepository(database)
    const expenseEnvelopes = new DexieExpenseEnvelopeRepository(database)
    const transactions = new DexieTransactionRepository(database)

    await sources.add(makeSource({ id: 'src-1', name: 'Carteira' }))
    await incomeCategories.add(
      makeIncomeCategory({ id: 'cat-1', name: 'Salário' }),
    )
    await expenseEnvelopes.add(makeEnvelope({ id: 'env-1', name: 'Mercado' }))
    await transactions.add(
      makeTransaction({
        id: 'tx-1',
        type: 'EXPENSE',
        amount: 40_000,
        sourceId: 'src-1',
        envelopeId: 'env-1',
      }),
    )
    await incomeCategories.save({
      id: 'cat-2',
      name: 'Vendas',
      plannedAmount: 0,
      isArchived: true,
    })
    const notes = new DexieToolboxNoteRepository(database)
    await notes.save({ key: 'general', text: 'Rascunho geral' })
  }

  it('exports the complete state, archived records included', async () => {
    await seedState()

    const data = await backup.exportAll()

    expect(data.balanceSources).toEqual([
      {
        id: 'src-1',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
        isArchived: false,
      },
    ])
    expect(data.incomeCategories).toHaveLength(2)
    expect(data.incomeCategories).toContainEqual({
      id: 'cat-2',
      name: 'Vendas',
      plannedAmount: 0,
      isArchived: true,
    })
    expect(data.expenseEnvelopes).toHaveLength(1)
    expect(data.transactions).toHaveLength(1)
    expect(data.toolboxNotes).toEqual([
      { key: 'general', text: 'Rascunho geral' },
    ])
  })

  it('replaces every table on import (wipe+load, Q3)', async () => {
    await seedState()

    const replacement: BackupData = {
      balanceSources: [
        {
          id: 'new-src',
          name: 'Novo',
          initialBalance: 5,
          minimumBalance: 0,
          isArchived: false,
        },
      ] as BalanceSource[],
      incomeCategories: [] as IncomeCategory[],
      expenseEnvelopes: [] as ExpenseEnvelope[],
      transactions: [] as FinancialTransaction[],
      toolboxNotes: [{ key: 'general', text: 'Substituída' }],
    }

    await backup.importAll(replacement)

    const data = await backup.exportAll()
    expect(data).toEqual(replacement)
  })

  it('imports an empty backup as a clean state', async () => {
    await seedState()

    await backup.importAll({
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
    })

    const data = await backup.exportAll()
    expect(data).toEqual({
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
      toolboxNotes: [],
    })
  })

  it('round-trips: export → import on a fresh database', async () => {
    await seedState()
    const snapshot = await backup.exportAll()

    const freshCounter = ++databaseCounter
    const freshDatabase = new EnvelopeBudgetDatabase(
      `envelope-budget-backup-${freshCounter}`,
    )
    const freshBackup = new DexieBackupRepository(freshDatabase)
    await freshBackup.importAll(snapshot)

    expect(await freshBackup.exportAll()).toEqual(snapshot)
    await freshDatabase.delete()
  })

  /**
   * Teste de cenário concorrente: uma escrita (nova fonte + transação referenciando-a)
   * roda em paralelo com exportAll(). A transação 'r' garante snapshot consistente:
   * ou o snapshot vê o estado ANTES da escrita (sem a nova fonte/transação) ou
   * o estado DEPOIS (com ambas). Nunca vê a transação sem a fonte (snapshot rasgado).
   *
   * Nota: fake-indexeddb implementa semântica de transações IDB — a transação
   * readonly ('r') sobre as 5 tabelas bloqueia a escrita concorrente até concluir.
   * Sem a transação 'r' (5 toArray() separados), a escrita poderia intercalar
   * entre as leituras e produzir snapshot rasgado. Este teste falharia nesse caso.
   */
  it('concurrent write during export does not tear the snapshot', async () => {
    await seedState()

    // Segunda conexão no mesmo banco (mesmo fake-indexeddb) para simular escrita concorrente
    const writerDb = new EnvelopeBudgetDatabase(databaseName)
    await writerDb.open()

    // Escrita concorrente: adiciona nova fonte + transação referenciando-a
    const writePromise = writerDb.transaction(
      'rw',
      [writerDb.balanceSources, writerDb.transactions],
      async () => {
        await writerDb.balanceSources.add(
          makeSource({ id: 'src-new', name: 'Nova Fonte' }),
        )
        await writerDb.transactions.add(
          makeTransaction({
            id: 'tx-new',
            type: 'EXPENSE',
            amount: 10_000,
            sourceId: 'src-new',
            envelopeId: 'env-1',
          }),
        )
      },
    )

    // Export concorre com a escrita
    const snapshot = await backup.exportAll()

    // Aguarda a escrita terminar
    await writePromise
    await writerDb.delete()

    // Verificação de consistência: snapshot ou vê ambos ou vê nenhum
    const hasNewSource = snapshot.balanceSources.some((s) => s.id === 'src-new')
    const hasNewTransaction = snapshot.transactions.some(
      (t) => t.sourceId === 'src-new',
    )

    expect(hasNewSource).toBe(hasNewTransaction)
    // Se ambos true: snapshot capturou estado pós-escrita
    // Se ambos false: snapshot capturou estado pré-escrita
    // Caso misto (true/false) = snapshot rasgado → falha o teste
  })
})
