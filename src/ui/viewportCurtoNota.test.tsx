import { render, screen, within } from '@testing-library/react'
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
import { createBackupFilePort } from '../test/backup-file-port-mock'
import type { RuntimeInfoPort } from '../runtime/ports'
import { App } from './App'

function createAppServices() {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const backupRepository = new InMemoryBackupRepository()
  const generateId = () => {
    nextId += 1
    return `nota-${nextId}`
  }

  const service = new BalanceSourcesService(
    sourceRepository,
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
  const planService = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId, now: () => new Date(2026, 11, 9) },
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
      new InMemoryToolboxNoteRepository(),
    ),
    backupService,
  )
  const toolboxNotesService = new ToolboxNotesService(
    new InMemoryToolboxNoteRepository(),
  )

  // Mock de BackupFilePort para testes
  const backupFile = createBackupFilePort()

  // Mock de RuntimeInfoPort para testes (valores fixos e arbitrários)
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

describe.each([
  { label: '1280×684 (perfil curto)', width: 1280, height: 684 },
  { label: '1280×640 (extra-curto)', width: 1280, height: 640 },
  { label: '640×684 (≤640 de largura)', width: 640, height: 684 },
  { label: '375×640 (≤640 extra-curto)', width: 375, height: 640 },
])('Estabilidade visual da Nota — $label (T6)', ({ width, height }) => {
  beforeEach(() => {
    setWindowWidth(width)
    setWindowHeight(height)
    installScrollMocks()
  })

  afterEach(() => {
    restoreSectionPageMocks()
    vi.restoreAllMocks()
  })

  it('abre no modal compacto com editor de altura fixa e scroll interno, sem rolagem residual', async () => {
    const user = userEvent.setup()
    const services = createAppServices()
    await services.toolboxNotesService.set(
      'general',
      Array.from({ length: 60 }, (_, index) => `linha ${index + 1}`).join('\n'),
    )
    render(
      <App
        {...services}
        backupFile={services.backupFile}
        runtimeInfo={services.runtimeInfo}
      />,
    )

    const before = document.body.scrollHeight
    const bodyOverflowBefore = document.body.style.overflow
    const bodyPaddingBefore = document.body.style.paddingRight

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(within(nav).getByRole('button', { name: 'Nota geral' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    // O drawer lateral não é montado nesse perfil; a Nota vive no modal.
    expect(document.getElementById('toolbox-drawer')).toBeNull()

    // Modal rola internamente (max-height + overflow-y-auto).
    expect(dialog).toHaveClass('max-h-[calc(100dvh-2rem)]', 'overflow-y-auto')

    // Editor: textarea de altura fixa com rolagem interna e sem redimensionar.
    const textarea = await within(dialog).findByRole('textbox')
    expect(textarea.tagName).toBe('TEXTAREA')
    expect(textarea).toHaveClass(
      'h-40',
      'w-full',
      'resize-none',
      'overflow-y-auto',
    )

    // Abrir a Nota não altera a altura da página.
    expect(document.body.scrollHeight).toBe(before)

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Fechar restaura o scroll da página e não deixa rolagem residual.
    expect(document.body.scrollHeight).toBe(before)
    expect(document.body.style.overflow).toBe(bodyOverflowBefore)
    expect(document.body.style.paddingRight).toBe(bodyPaddingBefore)
    expect(document.getElementById('toolbox-drawer')).toBeNull()
  })
})
