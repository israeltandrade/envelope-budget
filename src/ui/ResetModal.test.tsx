import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { BackupService } from '../application/backup-service'
import { ResetService } from '../application/reset-service'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { createBackupFilePort as createBackupFilePortBase } from '../test/backup-file-port-mock'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryResetRepository,
  InMemoryToolboxNoteRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { ResetModal } from './ResetModal'
import type { BackupFilePort } from '../runtime/ports'

describe('ResetModal (UI)', () => {
  let sources: InMemoryBalanceSourceRepository
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactions: InMemoryTransactionRepository
  let toolboxNotes: InMemoryToolboxNoteRepository
  let backupRepository: InMemoryBackupRepository
  let backupService: BackupService
  let resetRepository: InMemoryResetRepository
  let resetService: ResetService
  let backupFile: BackupFilePort
  let savedFiles: Array<{
    suggestedName: string
    content: string
    mimeType: string
  }>
  let onClose: Mock<() => void>
  let onResetComplete: Mock<() => void>

  beforeEach(() => {
    sources = new InMemoryBalanceSourceRepository()
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    transactions = new InMemoryTransactionRepository()
    toolboxNotes = new InMemoryToolboxNoteRepository()
    backupRepository = new InMemoryBackupRepository()
    resetRepository = new InMemoryResetRepository(
      sources,
      incomeCategories,
      envelopes,
      transactions,
      toolboxNotes,
    )
    backupService = new BackupService(backupRepository)
    resetService = new ResetService(resetRepository, backupService)

    savedFiles = []
    backupFile = createBackupFilePortBase({
      async saveTextFile(options) {
        savedFiles.push(options)
        return { status: 'completed', delivery: 'confirmed' }
      },
    })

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

    onClose = vi.fn()
    onResetComplete = vi.fn()
  })

  function renderModal(isOpen = true) {
    return render(
      <ResetModal
        service={resetService}
        backupService={backupService}
        backupFile={backupFile}
        isOpen={isOpen}
        onClose={onClose}
        onResetComplete={onResetComplete}
      />,
    )
  }

  it('não renderiza nada quando fechado', () => {
    renderModal(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('abre no título "Reset do aplicativo" e lista os 5 escopos (sem Fontes de Saldo nem Dashboard)', () => {
    renderModal()
    expect(
      screen.getByRole('heading', { name: 'Reset do aplicativo' }),
    ).toBeInTheDocument()

    const scopeCards = screen.getAllByRole('button', {
      name: /Irreversível/,
    })
    expect(scopeCards).toHaveLength(5)
    expect(
      scopeCards.map((card) => card.querySelector('p')?.textContent),
    ).toEqual([
      'Geral',
      'Envelopes',
      'Categorias de Receita',
      'Planejamento por Período',
      'Movimentações',
    ])
    for (const card of scopeCards) {
      expect(within(card).getByText('Irreversível')).toBeInTheDocument()
      const description = card.querySelectorAll('p')[1]?.textContent ?? ''
      expect(description.endsWith('.')).toBe(true)
      expect(description).not.toContain('..')
      expect(card.textContent).not.toContain('**')
    }
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).not.toContain('..')
    expect(dialog).not.toHaveTextContent('Ação irreversível')
    expect(
      screen.queryByRole('button', { name: /^Fontes de Saldo/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Dashboard/ }),
    ).not.toBeInTheDocument()
  })

  it('mostra prévia de impacto (diretas e cascata) antes do passo 2 e volta ao passo 1', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /^Envelopes/ }))

    const dialog = screen.getByRole('dialog')
    const preview = await within(dialog).findByText(
      /Prévia de impacto — Envelopes/,
    )
    expect(preview).toBeInTheDocument()

    const section = preview.closest('section') as HTMLElement
    expect(within(section).getByText('Entidades diretas:')).toBeInTheDocument()
    expect(
      within(section).getByText('Em cascata (Movimentações):'),
    ).toBeInTheDocument()
    const warning = within(dialog).getByText('A ação não poderá ser desfeita.')
    expect(warning.tagName).toBe('STRONG')
    expect(within(dialog).getByText('todos os Envelopes').tagName).toBe(
      'STRONG',
    )
    expect(dialog.textContent).not.toContain('**')
    expect(dialog.textContent).not.toMatch(/\.\./)
    expect(dialog.textContent).not.toMatch(/\s\./)

    // Botão destrutivo distinto no passo 2
    expect(
      within(dialog).getByRole('button', { name: 'Confirmar Reset Envelopes' }),
    ).toBeInTheDocument()
    const exportButton = within(dialog).getByRole('button', {
      name: 'Exportar backup antes',
    })
    expect(exportButton.querySelector('svg')).not.toBeNull()
    expect(exportButton.textContent).not.toMatch(/💾|opcional|não bloqueante/i)

    await user.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(
      within(dialog).getByRole('button', { name: /^Movimentações/ }),
    ).toBeInTheDocument()
  })

  it('mantém todas as prévias sem markdown cru, sem .. e sem =/0', async () => {
    const user = userEvent.setup()
    renderModal()

    const scopes = [
      'Geral',
      'Envelopes',
      'Categorias de Receita',
      'Planejamento por Período',
      'Movimentações',
    ]
    for (const scope of scopes) {
      await user.click(
        screen.getByRole('button', { name: new RegExp(`^${scope}`) }),
      )
      const dialog = screen.getByRole('dialog')
      await within(dialog).findByText(`Prévia de impacto — ${scope}`)
      const text = dialog.textContent ?? ''
      expect(text).not.toContain('**')
      expect(text).not.toMatch(/\.\./)
      expect(text).not.toMatch(/\s\./)
      expect(text).not.toContain('=/0')
      expect(text).not.toContain('≠')
      await user.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    }
  })

  it('mostra Planejamento por Período sem =/0 e com Valor Previsto enfatizado', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(
      screen.getByRole('button', { name: /^Planejamento por Período/ }),
    )
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByText(
      'Prévia de impacto — Planejamento por Período',
    )

    const text = dialog.textContent ?? ''
    expect(text).not.toContain('=/0')
    expect(text).not.toContain('≠')
    expect(text).toContain('valor previsto')
    expect(within(dialog).getByText('Valor Previsto').tagName).toBe('STRONG')
  })

  it('executa o Reset confirmado, chama onClose e onResetComplete e apaga os dados', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /^Movimentações/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Confirmar Reset Movimentações',
      }),
    )

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1)
    })
    expect(onResetComplete).toHaveBeenCalledTimes(1)
    expect(await transactions.listAll()).toHaveLength(0)
    // Movimentações não afeta as demais entidades
    expect(await sources.listAll()).toHaveLength(1)
  })

  it('não bloqueia o Reset se o backup for opcional: exporta backup ao clicar', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /^Geral/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(
      await within(dialog).findByRole('button', {
        name: /Exportar backup antes/,
      }),
    )

    await waitFor(() => {
      expect(savedFiles).toHaveLength(1)
    })
    expect(savedFiles[0]?.mimeType).toBe('application/json')
    expect(savedFiles[0]?.suggestedName).toMatch(/\.json$/)
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Backup exportado antes do Reset.',
    )
    // Nada foi apagado ainda
    expect(await sources.listAll()).toHaveLength(1)
  })

  it('apresenta falha operacional como erro (role=alert) e não fecha nem reporta sucesso', async () => {
    const user = userEvent.setup()
    resetRepository.failOnWipe = true
    renderModal()

    await user.click(screen.getByRole('button', { name: /^Movimentações/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Confirmar Reset Movimentações',
      }),
    )

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent(/Não foi possível executar o Reset/)
    expect(onClose).not.toHaveBeenCalled()
    expect(onResetComplete).not.toHaveBeenCalled()
  })

  it('fecha por Esc, botão Fechar do cabeçalho e backdrop', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)

    const dialog = screen.getByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Fechar modal de Reset' }),
    )
    expect(onClose).toHaveBeenCalledTimes(2)

    await user.click(screen.getByTestId('reset-modal-backdrop-button'))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('reabre sempre no passo 1 depois de avançar para a confirmação', async () => {
    const user = userEvent.setup()
    const { rerender } = renderModal(true)

    await user.click(screen.getByRole('button', { name: /^Movimentações/ }))
    expect(
      await screen.findByRole('button', {
        name: 'Confirmar Reset Movimentações',
      }),
    ).toBeInTheDocument()

    rerender(
      <ResetModal
        service={resetService}
        backupService={backupService}
        backupFile={backupFile}
        isOpen={false}
        onClose={onClose}
        onResetComplete={onResetComplete}
      />,
    )
    rerender(
      <ResetModal
        service={resetService}
        backupService={backupService}
        backupFile={backupFile}
        isOpen
        onClose={onClose}
        onResetComplete={onResetComplete}
      />,
    )

    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByRole('button', { name: /^Geral/ }),
    ).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('button', {
        name: 'Confirmar Reset Movimentações',
      }),
    ).not.toBeInTheDocument()
  })
})
