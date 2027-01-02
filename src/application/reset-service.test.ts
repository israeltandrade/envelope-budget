import { describe, it, expect, beforeEach } from 'vitest'
import { ResetService } from './reset-service'
import { BackupService } from './backup-service'
import { ResetError } from './errors'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
  InMemoryToolboxNoteRepository,
  InMemoryBackupRepository,
  InMemoryResetRepository,
} from '../test/in-memory-repositories'

describe('ResetService (Seam 1)', () => {
  let sources: InMemoryBalanceSourceRepository
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactions: InMemoryTransactionRepository
  let toolboxNotes: InMemoryToolboxNoteRepository
  let backupRepo: InMemoryBackupRepository
  let resetRepo: InMemoryResetRepository
  let backupService: BackupService
  let resetService: ResetService

  beforeEach(() => {
    sources = new InMemoryBalanceSourceRepository()
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    transactions = new InMemoryTransactionRepository()
    toolboxNotes = new InMemoryToolboxNoteRepository()
    backupRepo = new InMemoryBackupRepository()
    resetRepo = new InMemoryResetRepository(
      sources,
      incomeCategories,
      envelopes,
      transactions,
      toolboxNotes,
    )
    backupService = new BackupService(backupRepo)
    resetService = new ResetService(resetRepo, backupService)
  })

  it('previews and executes general reset (wipes all 5 tables including toolboxNotes)', async () => {
    sources.seed([
      {
        id: 's1',
        name: 'Conta',
        initialBalance: 1000,
        minimumBalance: 0,
        isArchived: false,
      },
    ])
    incomeCategories.seed([
      { id: 'c1', name: 'Salário', plannedAmount: 5000, isArchived: false },
    ])
    envelopes.seed([
      { id: 'e1', name: 'Alimentação', plannedAmount: 1000, isArchived: false },
    ])
    transactions.seed([
      {
        id: 't1',
        date: '2027-01-01',
        description: 'Compra',
        type: 'EXPENSE',
        amount: 100,
        sourceId: 's1',
        envelopeId: 'e1',
        isArchived: false,
      },
    ])
    toolboxNotes.seed([{ key: 'general', text: 'Nota — Conteúdo' }])

    const preview = await resetService.preview('general')
    expect(preview.counts).toEqual({ direct: 5, cascade: 0 })
    expect(preview.warning).toContain('Notas da Toolbox')
    expect(preview.warning).not.toContain('**')
    expect(preview.warningSegments.some((segment) => segment.emphasis)).toBe(
      true,
    )
    expect(
      preview.warningSegments.map((segment) => segment.text).join(''),
    ).toBe(preview.warning)

    await resetService.execute('general')

    expect(await sources.listAll()).toHaveLength(0)
    expect(await incomeCategories.listAll()).toHaveLength(0)
    expect(await envelopes.listAll()).toHaveLength(0)
    expect(await transactions.listAll()).toHaveLength(0)
    expect(await toolboxNotes.listAll()).toHaveLength(0)
  })

  it('previews and executes envelopes reset with direct + cascade count', async () => {
    envelopes.seed([
      { id: 'e1', name: 'Alimentação', plannedAmount: 1000, isArchived: false },
      { id: 'e2', name: 'Lazer', plannedAmount: 500, isArchived: false },
    ])
    transactions.seed([
      {
        id: 't1',
        date: '2027-01-01',
        description: 'Mercado',
        type: 'EXPENSE',
        amount: 100,
        sourceId: 's1',
        envelopeId: 'e1',
        isArchived: false,
      },
      {
        id: 't2',
        date: '2027-01-02',
        description: 'Cinema',
        type: 'EXPENSE',
        amount: 50,
        sourceId: 's1',
        envelopeId: 'e2',
        isArchived: false,
      },
      {
        id: 't3',
        date: '2027-01-03',
        description: 'Receita',
        type: 'INCOME',
        amount: 2000,
        sourceId: 's1',
        incomeCategoryId: 'c1',
        isArchived: false,
      },
    ])

    const preview = await resetService.preview('envelopes')
    expect(preview.counts).toEqual({ direct: 2, cascade: 2 })
    expect(preview.warning).toContain('2 Movimentações vinculadas')
    expect(preview.warning).not.toContain('**')
    expect(preview.warning).not.toMatch(/\s\./)

    await resetService.execute('envelopes')

    expect(await envelopes.listAll()).toHaveLength(0)
    // Movimentação vinculada a incomeCategory t3 permanece intacta
    const remainingTransactions = await transactions.listAll()
    expect(remainingTransactions).toHaveLength(1)
    expect(remainingTransactions[0]?.id).toBe('t3')
  })

  it('previews and executes periodPlanning reset (updates plannedAmount to 0 without deleting entities)', async () => {
    incomeCategories.seed([
      { id: 'c1', name: 'Salário', plannedAmount: 5000, isArchived: false },
    ])
    envelopes.seed([
      { id: 'e1', name: 'Alimentação', plannedAmount: 1000, isArchived: false },
    ])
    transactions.seed([
      {
        id: 't1',
        date: '2027-01-01',
        description: 'Compra',
        type: 'EXPENSE',
        amount: 100,
        sourceId: 's1',
        envelopeId: 'e1',
        isArchived: false,
      },
    ])

    const preview = await resetService.preview('periodPlanning')
    expect(preview.counts).toEqual({ direct: 2, cascade: 0 })
    expect(preview.warning).toContain('Valor Previsto')
    expect(preview.warning).toContain('valor previsto')
    expect(preview.warning).not.toContain('=/0')
    expect(preview.warning).not.toContain('≠')
    expect(preview.warning).not.toContain('**')

    await resetService.execute('periodPlanning')

    const cats = await incomeCategories.listAll()
    const envs = await envelopes.listAll()
    expect(cats).toHaveLength(1)
    expect(cats[0]?.plannedAmount).toBe(0)
    expect(envs).toHaveLength(1)
    expect(envs[0]?.plannedAmount).toBe(0)
    // Movimentações não são afetadas
    expect(await transactions.listAll()).toHaveLength(1)
  })

  it('wraps operational persistence errors into ResetError', async () => {
    resetRepo.failOnWipe = true
    await expect(resetService.execute('general')).rejects.toThrow(ResetError)
  })

  it('after general reset, importing a backup v2 restores the complete state', async () => {
    const snapshot = {
      balanceSources: [
        {
          id: 's1',
          name: 'Conta',
          initialBalance: 1000,
          minimumBalance: 0,
          isArchived: false,
        },
      ],
      incomeCategories: [
        { id: 'c1', name: 'Salário', plannedAmount: 5000, isArchived: false },
      ],
      expenseEnvelopes: [
        {
          id: 'e1',
          name: 'Alimentação',
          plannedAmount: 1000,
          isArchived: false,
        },
      ],
      transactions: [
        {
          id: 't1',
          date: '2027-01-01',
          description: 'Compra',
          type: 'EXPENSE' as const,
          amount: 100,
          sourceId: 's1',
          envelopeId: 'e1',
          isArchived: false,
        },
      ],
      toolboxNotes: [{ key: 'general', text: 'Nota — Conteúdo' }],
    }
    backupRepo.seed(snapshot)
    const json = await backupService.exportJson()
    expect(JSON.parse(json).schemaVersion).toBe(2)

    await resetService.execute('general')
    expect(await sources.listAll()).toHaveLength(0)
    expect(await toolboxNotes.listAll()).toHaveLength(0)

    await backupService.importJson(json)

    const restored = await backupRepo.exportAll()
    expect(restored.balanceSources).toHaveLength(1)
    expect(restored.incomeCategories).toHaveLength(1)
    expect(restored.expenseEnvelopes).toHaveLength(1)
    expect(restored.transactions).toHaveLength(1)
    expect(restored.toolboxNotes).toEqual([
      { key: 'general', text: 'Nota — Conteúdo' },
    ])
  })
})
