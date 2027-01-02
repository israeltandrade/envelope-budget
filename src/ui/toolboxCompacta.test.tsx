import { act, render, screen, waitFor, within } from '@testing-library/react'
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
  InMemoryTransactionRepository,
  InMemoryToolboxNoteRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import { App } from './App'
import type { BackupFilePort, RuntimeInfoPort } from '../runtime/ports'

interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
  resetService: ResetService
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
    return `compact-${nextId}`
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
    { generateId, now: () => new Date(2026, 11, 9) },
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

function renderAppWithServices(services: AppServices) {
  return render(<App {...services} />)
}

function getCompactNav(): HTMLElement {
  return screen.getByRole('navigation', {
    name: 'Seções de Fontes e planejamento',
  })
}

function getCompactNavButtons(): Array<HTMLElement> {
  const nav = getCompactNav()
  return within(nav).getAllByRole('button')
}

function getCompactFocusButton(): HTMLElement {
  return within(getCompactNav()).getByRole('button', { name: 'Modo foco' })
}

function getCompactDarkModeButton(): HTMLElement {
  return within(getCompactNav()).getByRole('button', { name: 'Tema escuro' })
}

function installServiceSpies(services: AppServices) {
  return [
    vi.spyOn(services.service, 'list'),
    vi.spyOn(services.service, 'getById'),
    vi.spyOn(services.service, 'create'),
    vi.spyOn(services.service, 'update'),
    vi.spyOn(services.service, 'archive'),
    vi.spyOn(services.service, 'unarchive'),
    vi.spyOn(services.planService, 'getPlan'),
    vi.spyOn(services.planService, 'createIncomeCategory'),
    vi.spyOn(services.planService, 'updateIncomeCategory'),
    vi.spyOn(services.planService, 'archiveIncomeCategory'),
    vi.spyOn(services.planService, 'unarchiveIncomeCategory'),
    vi.spyOn(services.planService, 'createEnvelope'),
    vi.spyOn(services.planService, 'updateEnvelope'),
    vi.spyOn(services.planService, 'archiveEnvelope'),
    vi.spyOn(services.planService, 'unarchiveEnvelope'),
    vi.spyOn(services.movementsService, 'list'),
    vi.spyOn(services.movementsService, 'createIncome'),
    vi.spyOn(services.movementsService, 'createExpense'),
    vi.spyOn(services.movementsService, 'createTransfer'),
    vi.spyOn(services.movementsService, 'archive'),
    vi.spyOn(services.movementsService, 'unarchive'),
    vi.spyOn(services.movementsService, 'update'),
    vi.spyOn(services.dashboardService, 'getDashboard'),
    vi.spyOn(services.deletionService, 'preview'),
    vi.spyOn(services.deletionService, 'previewMovements'),
    vi.spyOn(services.deletionService, 'purgeMovements'),
    vi.spyOn(services.deletionService, 'purge'),
    vi.spyOn(services.backupService, 'exportJson'),
    vi.spyOn(services.backupService, 'readBackup'),
    vi.spyOn(services.backupService, 'getRestoreSummary'),
    vi.spyOn(services.backupService, 'restoreBackup'),
    vi.spyOn(services.backupService, 'importJson'),
    vi.spyOn(services.backupService, 'exportCsv'),
  ]
}

function snapshotStorage(storage: Storage) {
  return Array.from({ length: storage.length }, (_, index) => {
    const key = storage.key(index)!
    return [key, storage.getItem(key)]
  })
}

function installStorageGuard() {
  const writeSpies = [
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
  ]
  const indexedDbOpen =
    typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
      ? vi.spyOn(indexedDB, 'open')
      : null
  const localBefore = snapshotStorage(window.localStorage)
  const sessionBefore = snapshotStorage(window.sessionStorage)

  return {
    assertUnchanged() {
      for (const spy of writeSpies) {
        expect(spy).not.toHaveBeenCalled()
      }
      if (indexedDbOpen !== null) {
        expect(indexedDbOpen).not.toHaveBeenCalled()
      }
      expect(snapshotStorage(window.localStorage)).toEqual(localBefore)
      expect(snapshotStorage(window.sessionStorage)).toEqual(sessionBefore)
    },
  }
}

describe('Toolbox compacta — visibilidade OR e coexistência (#164)', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1024)
    setWindowHeight(768)
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('segue o critério OR de viewport: oculto em ≥1872×≥721, visível em 1871 de largura ou 720/719 de altura', async () => {
    const assertVisible = (width: number, height: number) => {
      setWindowWidth(width)
      setWindowHeight(height)
      const { unmount } = renderAppWithServices(services)
      expect(getCompactNav()).toBeInTheDocument()
      const buttons = getCompactNavButtons()
      expect(buttons.map((b) => b.getAttribute('aria-label'))).toContain(
        'Modo foco',
      )
      expect(buttons.map((b) => b.getAttribute('aria-label'))).toContain(
        'Tema escuro',
      )
      unmount()
    }
    const assertHidden = (width: number, height: number) => {
      setWindowWidth(width)
      setWindowHeight(height)
      const { unmount } = renderAppWithServices(services)
      expect(
        screen.queryByRole('navigation', { name: 'Seções da página' }),
      ).not.toBeInTheDocument()
      unmount()
    }

    // No plano (1024×768) o navegador compacto não aparece: cabeçalho só tem os 4 botões de aba
    assertHidden(1900, 900)
    assertHidden(1872, 721)
    assertHidden(1872, 900)
    assertHidden(1900, 721)
    assertVisible(1871, 900)
    assertVisible(1872, 720)
    assertVisible(1900, 720)
    assertVisible(1900, 719)

    // Reativo ao resize: ao sair do compacto o SectionNavigator volta ao modo lateral
    setWindowWidth(1024)
    setWindowHeight(768)
    renderAppWithServices(services)
    expect(getCompactFocusButton()).toBeVisible()

    act(() => {
      setWindowWidth(1900)
      setWindowHeight(900)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(
        screen.queryByRole('navigation', { name: 'Seções da página' }),
      ).not.toBeInTheDocument()
    })
  })

  it('em ≥1872×≥721 mantém somente a coluna lateral (navegação inferior não é montada)', () => {
    setWindowWidth(1900)
    setWindowHeight(721)
    renderAppWithServices(services)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    expect(toolbox).toHaveClass('hidden', 'min-[1872px]:flex')
    expect(
      screen.queryByRole('navigation', { name: 'Seções da página' }),
    ).not.toBeInTheDocument()
  })
})

describe('Toolbox compacta — footer unificado (#159)', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1024)
    setWindowHeight(768)
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('renderiza os ícones da barra inferior, incluindo Reset (sem popover Ferramentas e sem segundo <nav>)', () => {
    renderAppWithServices(services)

    const nav = getCompactNav()
    expect(nav).toBeInTheDocument()

    const buttons = getCompactNavButtons()
    const labels = buttons.map((b) => b.getAttribute('aria-label') ?? '')
    expect(labels).toEqual([
      'Backup',
      'Reset',
      'Modo foco',
      'Nota geral',
      'Nota da aba',
      'Nota da seção',
      'Tema escuro',
      'Diagnóstico',
    ])

    // Apenas 2 <nav> no documento: header (Áreas do aplicativo) + footer
    // (Seções de Fontes e planejamento). Sem <nav> extra para a Toolbox.
    const navs = screen.getAllByRole('navigation')
    expect(navs.map((nav) => nav.getAttribute('aria-label'))).toEqual([
      'Áreas do aplicativo',
      'Seções de Fontes e planejamento',
    ])
  })

  it('não mostra popover Ferramentas (o popover foi fundido ao footer)', () => {
    renderAppWithServices(services)
    expect(document.getElementById('toolbox-compacto')).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Ferramentas' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'Acesso compacto à Toolbox' }),
    ).not.toBeInTheDocument()
  })

  it('altera aria-pressed do Modo foco e mantém sincronizado com o estado', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const focusButton = getCompactFocusButton()
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')

    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')
  })

  it('altera aria-pressed do Tema escuro e mantém sincronizado com o estado', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const darkButton = getCompactDarkModeButton()
    expect(darkButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(darkButton)
    expect(darkButton).toHaveAttribute('aria-pressed', 'true')

    await user.click(darkButton)
    expect(darkButton).toHaveAttribute('aria-pressed', 'false')
  })

  it('abre modal de Nota geral a partir do ícone da barra inferior', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBe(dialog)
  })

  it('fecha modal de Nota por Esc, backdrop e botão Fechar', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    await screen.findByRole('dialog', { name: 'Nota geral' })

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    await screen.findByRole('dialog', { name: 'Nota geral' })

    const dialog = screen.getByRole('dialog', { name: 'Nota geral' })
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('mantém o estado do modal de notas isolado da Toolbox lateral', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })

    // Abre nota geral pelo footer inferior
    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog).toBeInTheDocument()

    // O estado da nota geral não "vaza" para o popover da Toolbox lateral
    expect(
      within(toolbox).queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()
  })

  it('não grava em storage nem chama serviços de domínio; a Nota do modal compacto persiste via ToolboxNotesService', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const serviceSpies = installServiceSpies(services)
    const storageGuard = installStorageGuard()
    const notesGet = vi.spyOn(services.toolboxNotesService, 'get')
    const notesSet = vi.spyOn(services.toolboxNotesService, 'set')

    await user.click(getCompactFocusButton())
    await user.click(getCompactFocusButton())
    expect(notesGet).not.toHaveBeenCalled()
    expect(notesSet).not.toHaveBeenCalled()

    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    await waitFor(() => expect(notesGet).toHaveBeenCalledWith('general'))
    const textarea = await within(dialog).findByRole('textbox')
    await user.type(textarea, 'Nota compacta')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(notesSet).toHaveBeenCalledWith('general', 'Nota compacta')
    expect(await services.toolboxNotesService.get('general')).toBe(
      'Nota compacta',
    )

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    storageGuard.assertUnchanged()
  })
})

describe('Toolbox compacta — guardrails (App.test.tsx) (#164)', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1024)
    setWindowHeight(768)
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('polimentos visuais: respiro em telas compactas e padding simétrico', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const main = screen.getByRole('main')
    expect(main).toHaveClass('px-4')

    // Abre modal de Nota e garante que Dialog e render são estáveis
    await user.click(
      within(getCompactNav()).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('mantém a folga inferior do conteúdo acima do footer fixo em 1280×684', () => {
    setWindowWidth(1280)
    setWindowHeight(684)
    renderAppWithServices(services)

    // Wrapper da página em perfil curto: pb-16 presente e NUNCA zerado por
    // um override xl:pb-0 (que casava em exatamente 1280px de largura e
    // deixava o paginador/última linha sob o footer unificado).
    const wrapper = document.querySelector('div.space-y-8') as HTMLElement
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('pb-16')
    expect(wrapper).not.toHaveClass('xl:pb-0')
    expect(wrapper.className).toContain('min-[1872px]:pb-0')
  })

  it('preserva os contratos congelados de <header> e <nav> em 1024×768', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const header = screen.getByRole('banner')
    const headerButtons = within(header).getAllByRole('button')
    expect(
      headerButtons.map((b) => b.getAttribute('aria-current')),
    ).toHaveLength(3)

    // O Backup não é mais uma aba: abre o modal global pela toolbar
    // (Toolbox compacta) sem afetar a navegação de seções.
    await user.click(screen.getAllByRole('button', { name: 'Backup' })[0]!)
    await screen.findByRole('dialog', { name: 'Backup' })

    const navCount = screen.getAllByRole('navigation')
    expect(navCount).toHaveLength(2)
    expect(screen.queryByRole('navigation', { name: /^Seções/ })).not.toBeNull()

    // O modal de Backup não remove o SectionNavigator da aba atual
    const sectionNav = screen.queryByRole('navigation', { name: /^Seções/ })
    expect(sectionNav).not.toBeNull()
  })
})
