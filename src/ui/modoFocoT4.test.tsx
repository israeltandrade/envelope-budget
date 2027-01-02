import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { ToolboxNotesService } from '../application/toolbox-notes-service'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
  InMemoryToolboxNoteRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
} from '../test/sectionPageMocks'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import { App } from './App'
import type { BackupFilePort, RuntimeInfoPort } from '../runtime/ports'

/**
 * Testes do T4 (Modo foco v1 — troca de aba + guarda da aba Backup).
 * Arquivo separado: não toca nos testes congelados.
 *
 * O estado `focusMode` vive no `App` (useState) e o App não desmonta ao
 * trocar de aba, então o toggle é preservado naturalmente entre abas.
 */
interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
  toolboxNotesService: ToolboxNotesService
  backupFile: BackupFilePort
  runtimeInfo: RuntimeInfoPort
}

function createAppServices(): AppServices {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const backupRepository = new InMemoryBackupRepository()
  const generateId = () => {
    nextId += 1
    return `id-${nextId}`
  }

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
    toolboxNotesService,
    backupFile,
    runtimeInfo,
  }
}

function renderApp(services: AppServices) {
  return render(
    <App
      service={services.service}
      movementsService={services.movementsService}
      planService={services.planService}
      dashboardService={services.dashboardService}
      deletionService={services.deletionService}
      backupService={services.backupService}
      toolboxNotesService={services.toolboxNotesService}
      backupFile={services.backupFile}
      runtimeInfo={services.runtimeInfo}
    />,
  )
}

function focusButtonOf(toolbox: HTMLElement) {
  return within(toolbox).getByRole('button', { name: 'Modo foco' })
}

async function enableFocusMode(user: ReturnType<typeof userEvent.setup>) {
  const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
  const focusButton = focusButtonOf(toolbox)
  expect(focusButton).toHaveAttribute('aria-pressed', 'false')
  await user.click(focusButton)
  expect(focusButton).toHaveAttribute('aria-pressed', 'true')
  return focusButton
}

function sectionStyle(id: string) {
  const el = document.querySelector(`[data-section-id="${id}"]`)
  if (el === null) throw new Error(`seção ${id} não está no DOM`)
  return el as HTMLElement
}

describe('Modo foco v1 — troca de aba e guarda da aba Backup (T4)', () => {
  let services: AppServices

  afterEach(() => {
    restoreSectionPageMocks()
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    installScrollMocks()
    services = createAppServices()
  })

  it('mantém o Modo foco ligado ao trocar de aba (estado preservado no App)', async () => {
    const user = userEvent.setup()
    renderApp(services)
    const header = screen.getByRole('banner')

    const focusButton = await enableFocusMode(user)

    // Troca de aba não desliga o toggle.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')

    // Volta ao plano: o toggle continua ligado e a página segue funcional.
    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    ).toBeInTheDocument()
  })

  it('entra numa aba com Modo foco ligado e foca a primeira seção daquela aba', async () => {
    const user = userEvent.setup()
    renderApp(services)
    const header = screen.getByRole('banner')
    await enableFocusMode(user)

    // Movimentações: a 1ª seção (Nova movimentação) é a focada/visível.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await waitFor(() => {
      expect(within(header).getByText('Nova movimentação')).toBeInTheDocument()
    })

    const movementForm = sectionStyle('movement-form')
    expect(movementForm.style.opacity).toBe('')
    expect(movementForm.style.visibility).toBe('')
    expect(movementForm.style.pointerEvents).toBe('')

    const extrato = sectionStyle('extrato')
    expect(extrato.style.opacity).toBe('0')
    expect(extrato.style.visibility).toBe('hidden')
    expect(extrato.style.pointerEvents).toBe('none')

    // Dashboard: a 1ª seção (Resumo financeiro) é a focada/visível.
    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    // O conteúdo do Dashboard é assíncrono: aguarda montar as seções no DOM.
    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="financial-summary"]'),
      ).not.toBeNull()
    })
    const dashboardNav = screen.getByRole('navigation', {
      name: 'Seções do Dashboard',
    })
    expect(
      within(dashboardNav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Resumo financeiro',
      'Previsto × Realizado',
      'Distribuição',
      'Alertas prioritários',
    ])

    const summary = sectionStyle('financial-summary')
    expect(summary.style.opacity).toBe('')
    expect(summary.style.visibility).toBe('')

    // As demais seções que existem no DOM ficam ocultas (isolamento).
    for (const id of ['previsto-realizado', 'distribution']) {
      const el = sectionStyle(id)
      expect(el.style.opacity).toBe('0')
      expect(el.style.visibility).toBe('hidden')
      expect(el.style.pointerEvents).toBe('none')
    }
  })

  it('aba Backup com Modo foco ligado: sem isolamento de seção e Nota da seção desabilitada', async () => {
    const user = userEvent.setup()
    renderApp(services)
    const header = screen.getByRole('banner')

    const backupServiceSpy = vi.spyOn(services.backupService, 'exportJson')

    await enableFocusMode(user)

    // Entra na Backup: permanece funcional, 100% visível.
    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    const heading = await screen.findByRole('heading', {
      level: 2,
      name: 'Backup',
    })
    expect(heading).toBeInTheDocument()
    const main = heading.closest('main') as HTMLElement
    expect(
      within(main).getByRole('button', { name: 'Exportar JSON' }),
    ).toBeInTheDocument()
    expect(
      within(main).getByRole('button', { name: 'Importar JSON' }),
    ).toBeInTheDocument()
    expect(
      within(main).getByRole('button', { name: 'Fontes de saldo' }),
    ).toBeInTheDocument()

    // Sem SectionNavigator: não há isolamento de seção; conteúdo 100% visível.
    expect(
      screen.queryByRole('navigation', { name: /^Seções/ }),
    ).not.toBeInTheDocument()

    // Funcional: exportação dispara o serviço mesmo com Modo foco ligado.
    await user.click(
      within(main).getByRole('button', { name: 'Exportar JSON' }),
    )
    expect(backupServiceSpy).toHaveBeenCalled()

    // Backup não publica activeSection: o botão da Nota da seção fica
    // desabilitado e não abre drawer/editor.
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })
    await waitFor(() => {
      expect(sectionButton).toBeDisabled()
    })
    await user.click(sectionButton)
    expect(document.getElementById('toolbox-drawer')).toBeNull()
    expect(
      within(toolbox).queryByRole('region', { name: /Nota da seção/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Abra uma seção para anotar'),
    ).not.toBeInTheDocument()
  })
})
