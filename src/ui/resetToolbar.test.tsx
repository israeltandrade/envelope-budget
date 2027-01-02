import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { ResetService } from '../application/reset-service'
import { ToolboxNotesService } from '../application/toolbox-notes-service'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryResetRepository,
  InMemoryToolboxNoteRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import type { RuntimeInfoPort } from '../runtime/ports'
import { App } from './App'

function createServices() {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const backupRepository = new InMemoryBackupRepository()
  const toolboxNotesRepository = new InMemoryToolboxNoteRepository()
  const generateId = () => {
    nextId += 1
    return `reset-${nextId}`
  }

  sourceRepository.seed([
    {
      id: 'src-1',
      name: 'Carteira Reset',
      initialBalance: 1000,
      minimumBalance: 0,
      isArchived: false,
    },
  ])

  const service = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
  const planService = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId },
  )
  const movementsService = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    { generateId },
  )
  const dashboardService = new DashboardService(service, planService)
  const deletionService = new DeletionService(
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    new InMemoryPurgeRepository(
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      transactionRepository,
    ),
  )
  const backupService = new BackupService(backupRepository)
  const resetService = new ResetService(
    new InMemoryResetRepository(
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      toolboxNotesRepository,
    ),
    backupService,
  )
  const toolboxNotesService = new ToolboxNotesService(toolboxNotesRepository)

  const backupFile = createBackupFilePort()
  const runtimeInfo: RuntimeInfoPort = {
    getInfo: () => ({
      appVersion: '0.0.0-test',
      databaseSchemaVersion: 4,
      backupSchemaVersion: 2,
      environment: 'web',
    }),
  }

  return {
    service,
    movementsService,
    planService,
    dashboardService,
    deletionService,
    backupService,
    resetService,
    toolboxNotesService,
    backupFile,
    runtimeInfo,
  }
}

describe('Reset — acesso pela toolbar e atalho (T4)', () => {
  beforeEach(() => {
    setWindowWidth(1900)
    setWindowHeight(900)
    installScrollMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('abre o modal de Reset pelo botão da Toolbox lateral', async () => {
    const user = userEvent.setup()
    render(<App {...createServices()} />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const toolButtons = within(toolbox).getAllByRole('button')
    expect(
      toolButtons.map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Modo foco',
      'Nota geral',
      'Nota da aba',
      'Nota da seção',
      'Tema escuro',
      'Diagnóstico',
      'Reset',
      'Backup',
    ])
    const resetButton = within(toolbox).getByRole('button', { name: 'Reset' })
    expect(resetButton).toHaveAttribute('title', 'Reset')

    await user.click(resetButton)

    expect(
      screen.getByRole('heading', { name: 'Reset do aplicativo' }),
    ).toBeInTheDocument()
  })

  it('abre o modal de Reset pelo atalho Ctrl+Shift+R', () => {
    render(<App {...createServices()} />)

    expect(
      screen.queryByRole('heading', { name: 'Reset do aplicativo' }),
    ).not.toBeInTheDocument()

    fireEvent.keyDown(window, {
      key: 'r',
      ctrlKey: true,
      shiftKey: true,
    })

    expect(
      screen.getByRole('heading', { name: 'Reset do aplicativo' }),
    ).toBeInTheDocument()
  })

  it('abre o modal de Reset pelo botão da toolbar compacta', async () => {
    setWindowWidth(1024)
    setWindowHeight(768)
    const user = userEvent.setup()
    render(<App {...createServices()} />)

    const compactNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const compactButtons = within(compactNav).getAllByRole('button')
    expect(
      compactButtons.map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Modo foco',
      'Nota geral',
      'Nota da aba',
      'Nota da seção',
      'Tema escuro',
      'Diagnóstico',
      'Reset',
      'Backup',
    ])
    const resetButton = within(compactNav).getByRole('button', {
      name: 'Reset',
    })

    await user.click(resetButton)

    expect(
      screen.getByRole('heading', { name: 'Reset do aplicativo' }),
    ).toBeInTheDocument()
  })

  it('não exibe markdown cru, .. ou =/0 no modal aberto pela toolbar', async () => {
    const user = userEvent.setup()
    render(<App {...createServices()} />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    await user.click(within(toolbox).getByRole('button', { name: 'Reset' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).not.toContain('..')
    expect(dialog.textContent).not.toContain('**')
    expect(within(dialog).getAllByText('Irreversível')).toHaveLength(5)

    await user.click(
      within(dialog).getByRole('button', { name: /^Planejamento por Período/ }),
    )
    await within(dialog).findByText(
      'Prévia de impacto — Planejamento por Período',
    )
    const text = dialog.textContent ?? ''
    expect(text).not.toContain('**')
    expect(text).not.toMatch(/\.\./)
    expect(text).not.toMatch(/\s\./)
    expect(text).not.toContain('=/0')
    expect(text).not.toContain('≠')
    expect(within(dialog).getByText('Valor Previsto').tagName).toBe('STRONG')
  })

  it('Confirmar Reset Geral na UI recarrega os dados e a fonte some da tela', async () => {
    const user = userEvent.setup()
    render(<App {...createServices()} />)

    expect(await screen.findByText('Carteira Reset')).toBeInTheDocument()

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    await user.click(within(toolbox).getByRole('button', { name: 'Reset' }))

    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /^Geral/ }))
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Confirmar Reset Geral',
      }),
    )

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Reset do aplicativo' }),
      ).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.queryByText('Carteira Reset')).not.toBeInTheDocument()
    })
  })
})
