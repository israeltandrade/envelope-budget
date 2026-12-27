import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import { App } from './App'

interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
}

const COMPACT_GROUP_NAME = 'Acesso compacto à Toolbox'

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

  return {
    service,
    movementsService,
    planService,
    dashboardService,
    deletionService,
    backupService,
  }
}

function renderAppWithServices(services: AppServices) {
  return render(<App {...services} />)
}

function getCompactGroup(): HTMLElement {
  return screen.getByRole('group', { name: COMPACT_GROUP_NAME })
}

function getCompactToolsButton(): HTMLElement {
  return within(getCompactGroup()).getByRole('button', { name: 'Ferramentas' })
}

function getCompactFocusButton(): HTMLElement {
  return within(getCompactGroup()).getByRole('button', { name: 'Modo foco' })
}

async function openCompactPopover(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  const toolsButton = getCompactToolsButton()
  if (toolsButton.getAttribute('aria-expanded') !== 'true') {
    await user.click(toolsButton)
  }
  const popover = document.getElementById('toolbox-compacto')
  expect(popover).not.toBeNull()
  return popover as HTMLElement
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
    const groupQuery = () =>
      screen.queryByRole('group', { name: COMPACT_GROUP_NAME })
    const assertVisible = (width: number, height: number) => {
      setWindowWidth(width)
      setWindowHeight(height)
      const { unmount } = renderAppWithServices(services)
      expect(groupQuery()).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Ferramentas' }),
      ).toBeInTheDocument()
      unmount()
    }
    const assertHidden = (width: number, height: number) => {
      setWindowWidth(width)
      setWindowHeight(height)
      const { unmount } = renderAppWithServices(services)
      expect(groupQuery()).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Ferramentas' }),
      ).not.toBeInTheDocument()
      expect(document.getElementById('toolbox-compacto')).toBeNull()
      unmount()
    }

    assertHidden(1900, 900)
    assertHidden(1872, 721)
    assertHidden(1872, 900)
    assertHidden(1900, 721)
    assertVisible(1871, 900)
    assertVisible(1872, 720)
    assertVisible(1900, 720)
    assertVisible(1900, 719)

    // Reativo ao resize: ao sair do compacto o gatilho e o popover somem.
    setWindowWidth(1024)
    setWindowHeight(768)
    const user = userEvent.setup()
    renderAppWithServices(services)
    await user.click(getCompactToolsButton())
    expect(document.getElementById('toolbox-compacto')).not.toBeNull()

    act(() => {
      setWindowWidth(1900)
      setWindowHeight(900)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(groupQuery()).not.toBeInTheDocument()
    })
    expect(document.getElementById('toolbox-compacto')).toBeNull()
  })

  it('coexiste com a coluna lateral em viewport largo e baixo (≥1872×≤720) sem alterar o CSS da coluna', async () => {
    setWindowWidth(1900)
    setWindowHeight(720)
    const user = userEvent.setup()
    renderAppWithServices(services)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const group = getCompactGroup()

    expect(toolbox).toHaveClass(
      'fixed',
      'z-20',
      'w-60',
      'hidden',
      'min-[1872px]:flex',
    )
    expect(toolbox).toHaveClass(
      'top-[calc(var(--app-header-offset,64px)_+_2rem)]',
    )
    expect(toolbox).toHaveClass('left-[max(1rem,calc(25vw_-_452px))]')
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ferramentas' })).toBeVisible()

    // O estado de Modo foco permanece compartilhado entre os dois acessos.
    const compactFocus = getCompactFocusButton()
    const lateralFocus = within(toolbox).getByRole('button', {
      name: 'Modo foco',
    })
    await user.click(compactFocus)
    expect(compactFocus).toHaveAttribute('aria-pressed', 'true')
    expect(lateralFocus).toHaveAttribute('aria-pressed', 'true')
    expect(toolbox).toHaveClass('hidden', 'min-[1872px]:flex')
  })

  it('em ≥1872×≥721 mantém somente a coluna lateral (acesso compacto não é montado)', () => {
    setWindowWidth(1900)
    setWindowHeight(721)
    renderAppWithServices(services)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    expect(toolbox).toHaveClass('hidden', 'min-[1872px]:flex')
    expect(
      screen.queryByRole('group', { name: COMPACT_GROUP_NAME }),
    ).not.toBeInTheDocument()
  })
})

describe('Toolbox compacta — gatilho no cabeçalho e popover (#161)', () => {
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

  it('mostra 2 botões-irmãos fora do <header> em viewport compacta, preservando os 4 botões de aba', () => {
    renderAppWithServices(services)

    const header = screen.getByRole('banner')
    const group = getCompactGroup()

    expect(header.contains(group)).toBe(false)
    expect(header.contains(group.parentElement as HTMLElement)).toBe(false)
    expect(header.nextElementSibling).toBe(group.parentElement)
    expect(header.parentElement).toBe(group.parentElement?.parentElement)

    const groupButtons = within(group).getAllByRole('button')
    expect(groupButtons).toHaveLength(2)
    const focusButton = within(group).getByRole('button', {
      name: 'Modo foco',
    })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })

    expect(header.contains(focusButton)).toBe(false)
    expect(header.contains(toolsButton)).toBe(false)
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(toolsButton).toHaveAttribute('aria-controls', 'toolbox-compacto')

    const headerButtons = within(header).getAllByRole('button')
    expect(headerButtons).toHaveLength(4)
  })

  it('alterna o Modo foco compartilhado e espelha o estado no botão da Toolbox lateral', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const compactFocus = getCompactFocusButton()
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const lateralFocus = within(toolbox).getByRole('button', {
      name: 'Modo foco',
    })

    expect(compactFocus).toHaveAttribute('aria-pressed', 'false')
    expect(lateralFocus).toHaveAttribute('aria-pressed', 'false')

    await user.click(compactFocus)
    expect(compactFocus).toHaveAttribute('aria-pressed', 'true')
    expect(lateralFocus).toHaveAttribute('aria-pressed', 'true')
    expect(
      compactFocus.querySelector('span[aria-hidden="true"]'),
    ).not.toBeNull()

    await user.click(lateralFocus)
    expect(compactFocus).toHaveAttribute('aria-pressed', 'false')
    expect(lateralFocus).toHaveAttribute('aria-pressed', 'false')
    expect(compactFocus.querySelector('span[aria-hidden="true"]')).toBeNull()

    await user.click(compactFocus)
    expect(compactFocus).toHaveAttribute('aria-pressed', 'true')
  })

  it('abre e fecha o popover pelo gatilho Ferramentas, sem Tema escuro nem Modo foco duplicado, e sem role dialog', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const group = getCompactGroup()
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })

    expect(document.getElementById('toolbox-compacto')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(toolsButton)
    expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
    const popover = document.getElementById('toolbox-compacto')
    expect(popover).not.toBeNull()
    expect(popover).toBe(screen.getByRole('region', { name: 'Ferramentas' }))
    expect(popover).not.toHaveAttribute('role', 'dialog')
    expect(popover).not.toHaveAttribute('aria-modal')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(group.parentElement?.contains(popover)).toBe(true)
    expect(
      within(popover as HTMLElement).queryByRole('button', {
        name: 'Modo foco',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(popover as HTMLElement).queryByRole('button', {
        name: 'Tema escuro',
      }),
    ).not.toBeInTheDocument()

    await user.click(toolsButton)
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Ferramentas' }),
    ).not.toBeInTheDocument()
  })

  it('fecha o popover por clique-fora, Esc e perda de foco para fora do grupo', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const toolsButton = getCompactToolsButton()
    const openPopover = async () => {
      if (toolsButton.getAttribute('aria-expanded') !== 'true') {
        await user.click(toolsButton)
      }
      expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
      expect(document.getElementById('toolbox-compacto')).not.toBeNull()
    }

    // Clique-fora fecha.
    await openPopover()
    await user.click(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    )
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()

    // Esc fecha.
    await openPopover()
    await user.keyboard('{Escape}')
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()

    // Perda de foco para um elemento fora do grupo e do cabeçalho fecha,
    // sem clique (as abas do <header> permanecem no grupo tolerado).
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    await openPopover()
    act(() => {
      within(toolbox).getByRole('button', { name: 'Tema escuro' }).focus()
    })
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()

    // blur direto no gatilho (sem foco em outro elemento) também fecha.
    await openPopover()
    act(() => {
      toolsButton.focus()
      toolsButton.blur()
    })
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()
  })

  it('mantém o popover aberto ao interagir com o Modo foco irmão e ao focar/clicar no popover', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const focusButton = getCompactFocusButton()
    const toolsButton = getCompactToolsButton()

    await user.click(toolsButton)
    const popover = document.getElementById('toolbox-compacto') as HTMLElement
    expect(popover).not.toBeNull()

    // Clicar no botão de Modo foco irmão alterna o foco sem fechar o popover.
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('toolbox-compacto')).toBe(popover)

    // Focar o próprio popover não fecha.
    act(() => {
      popover.focus()
    })
    expect(document.activeElement).toBe(popover)
    expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('toolbox-compacto')).toBe(popover)

    // Clicar dentro do popover também não fecha.
    await user.click(popover)
    expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('toolbox-compacto')).toBe(popover)

    // Clicar novamente no gatilho alterna para fechado.
    await user.click(toolsButton)
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()
  })
})

describe('Toolbox compacta — Notas em modal (#162)', () => {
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

  it('expõe os 3 abridores de Nota no popover e abre o modal de Nota geral fechando o popover', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const popover = await openCompactPopover(user)
    const general = within(popover).getByRole('button', { name: 'Nota geral' })
    const tab = within(popover).getByRole('button', { name: 'Nota da aba' })
    const section = within(popover).getByRole('button', {
      name: 'Nota da seção',
    })

    for (const opener of [general, tab, section]) {
      expect(opener).toHaveAttribute('aria-controls', 'toolbox-compacto-nota')
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    }

    await user.click(general)

    expect(document.getElementById('toolbox-compacto')).toBeNull()

    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog).toHaveAttribute('id', 'toolbox-compacto-nota')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveTextContent('Nota geral')
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toBeVisible()
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
    expect(
      dialog.querySelector('textarea, input, [contenteditable="true"]'),
    ).toBeNull()
  })

  it('usa o backdrop centralizado z-50 do diálogo compartilhado e fecha por Esc, backdrop e Fechar', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const openGeneral = async () => {
      const popover = await openCompactPopover(user)
      await user.click(
        within(popover).getByRole('button', { name: 'Nota geral' }),
      )
      return await screen.findByRole('dialog', { name: 'Nota geral' })
    }

    let dialog = await openGeneral()
    const backdrop = dialog.parentElement as HTMLElement
    expect(backdrop).toHaveClass('fixed', 'inset-0', 'z-50', 'flex')
    expect(backdrop).toHaveClass('items-center', 'justify-center')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fechar'])
    expect(
      dialog.querySelector('[aria-hidden="true"].border-dashed'),
    ).not.toBeNull()

    // Fechar
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()

    // Esc
    dialog = await openGeneral()
    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()

    // Clique no backdrop
    dialog = await openGeneral()
    await user.click(dialog.parentElement as HTMLElement)
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()
  })

  it('reflete a aba/seção ativa no título da Nota e cai em "Sem seção ativa" no Backup', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const openNote = async (name: string) => {
      const popover = await openCompactPopover(user)
      await user.click(within(popover).getByRole('button', { name }))
    }
    const closeDialog = async () => {
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    }

    // Nota da seção reflete a seção ativa no momento da abertura.
    await openNote('Nota da seção')
    const sectionDialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(sectionDialog).toHaveAttribute('aria-modal', 'true')
    await user.click(
      within(sectionDialog).getByRole('button', { name: 'Fechar' }),
    )

    // Nota da aba reflete a aba ativa no momento da abertura.
    await openNote('Nota da aba')
    const tabDialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    await user.click(within(tabDialog).getByRole('button', { name: 'Fechar' }))

    // Ao trocar de aba, a Nota da aba reflete o novo contexto.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await openNote('Nota da aba')
    await screen.findByRole('dialog', {
      name: 'Nota da aba — Movimentações',
    })
    await closeDialog()

    // A seção navegada pelo atalho acompanha o título da Nota da seção.
    const popover = await openCompactPopover(user)
    await user.click(within(popover).getByRole('button', { name: 'Extrato' }))
    await openNote('Nota da seção')
    await screen.findByRole('dialog', { name: 'Nota da seção — Extrato' })
    await closeDialog()

    // Backup não tem seção ativa: fallback "Sem seção ativa".
    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    await openNote('Nota da seção')
    const backupDialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Sem seção ativa',
    })
    expect(backupDialog).toHaveAttribute('aria-modal', 'true')
  })

  it('mantém um único modal ao abrir cada contexto de Nota e reflete o estado no popover', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const openNote = async (name: string) => {
      const popover = await openCompactPopover(user)
      await user.click(within(popover).getByRole('button', { name }))
    }

    // Nota geral: um único modal, popover fechado.
    await openNote('Nota geral')
    expect(document.getElementById('toolbox-compacto')).toBeNull()
    const generalDialog = await screen.findByRole('dialog', {
      name: 'Nota geral',
    })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(
      within(generalDialog).getByRole('button', { name: 'Fechar' }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Nota da aba: troca o contexto mantendo um único modal.
    await openNote('Nota da aba')
    const tabDialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(tabDialog).not.toBe(generalDialog)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Nota da seção: mesmo contrato.
    await openNote('Nota da seção')
    const sectionDialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(
      within(sectionDialog).getByRole('button', { name: 'Fechar' }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Sem Nota aberta, o popover reabre com todos os abridores em
    // aria-expanded=false.
    const popover = await openCompactPopover(user)
    for (const opener of within(popover).getAllByRole('button', {
      name: /^Nota/,
    })) {
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    }
    await user.click(getCompactToolsButton())
    expect(document.getElementById('toolbox-compacto')).toBeNull()
  })

  it('mantém o estado de Nota independente da Toolbox lateral', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota geral' }),
    )

    // Abrir Nota pela lateral não instancia o modal compacto.
    expect(document.getElementById('toolbox-compacto-nota')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const popover = await openCompactPopover(user)
    for (const opener of within(popover).getAllByRole('button', {
      name: /^Nota/,
    })) {
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    }

    // Abrir Nota compacta não altera o drawer lateral aberto.
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(
      within(toolbox).getByRole('region', { name: 'Nota geral' }),
    ).toBeInTheDocument()
    expect(document.querySelectorAll('#toolbox-drawer')).toHaveLength(1)

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      within(toolbox).getByRole('region', { name: 'Nota geral' }),
    ).toBeInTheDocument()
  })

  it.each([720, 640])(
    'cabe no perfil curto em %ipx com altura máxima e rolagem interna no diálogo',
    async (height) => {
      setWindowHeight(height)
      const user = userEvent.setup()
      renderAppWithServices(services)

      const popover = await openCompactPopover(user)
      await user.click(
        within(popover).getByRole('button', { name: 'Nota geral' }),
      )

      const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
      expect(dialog.className).toMatch(/\bmax-h-/)
      expect(dialog).toHaveClass('overflow-y-auto')
      expect(
        within(dialog).getByRole('button', { name: 'Fechar' }),
      ).toBeVisible()
    },
  )
})

describe('Toolbox compacta — atalhos de seção por aba (#163)', () => {
  let services: AppServices
  let scrollIntoView: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setWindowWidth(1024)
    setWindowHeight(768)
    ;({ scrollIntoView } = installScrollMocks())
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('renderiza os atalhos de seção da aba ativa como lista, sem criar landmark de navegação', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const navCountBeforeOpen = screen.getAllByRole('navigation').length
    const popover = await openCompactPopover(user)

    expect(within(popover).queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(navCountBeforeOpen)

    const list = within(popover).getByRole('list', {
      name: 'Atalhos de seção',
    })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Fontes de saldo', 'Receitas', 'Envelopes'])
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fontes de saldo', 'Receitas', 'Envelopes'])
  })

  it('navega à seção pelo helper de âncora existente ao clicar em um atalho', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const popover = await openCompactPopover(user)
    const list = within(popover).getByRole('list', {
      name: 'Atalhos de seção',
    })
    await user.click(within(list).getByRole('button', { name: 'Receitas' }))

    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(document.getElementById('toolbox-compacto')).toBe(popover)
  })

  it('oculta os atalhos no Modo foco e os exibe novamente ao desligá-lo', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await openCompactPopover(user)
    const shortcutsQuery = () =>
      within(
        document.getElementById('toolbox-compacto') as HTMLElement,
      ).queryByRole('list', { name: 'Atalhos de seção' })
    expect(shortcutsQuery()).toBeInTheDocument()

    const focusButton = getCompactFocusButton()

    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(document.getElementById('toolbox-compacto')).not.toBeNull()
    expect(shortcutsQuery()).not.toBeInTheDocument()

    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')
    expect(shortcutsQuery()).toBeInTheDocument()
  })

  it('mantém o popover aberto na troca de aba, atualiza os atalhos ao vivo e limpa no Backup', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const header = screen.getByRole('banner')
    await openCompactPopover(user)

    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    const popoverAfterMovements = document.getElementById('toolbox-compacto')
    expect(popoverAfterMovements).not.toBeNull()
    const movementsList = within(
      popoverAfterMovements as HTMLElement,
    ).getByRole('list', { name: 'Atalhos de seção' })
    expect(
      within(movementsList)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Nova movimentação', 'Extrato'])

    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    await waitFor(() => {
      expect(
        within(
          document.getElementById('toolbox-compacto') as HTMLElement,
        ).getByRole('button', { name: 'Resumo financeiro' }),
      ).toBeInTheDocument()
    })
    const popoverAfterDashboard = document.getElementById('toolbox-compacto')
    expect(popoverAfterDashboard).not.toBeNull()
    const dashboardList = within(
      popoverAfterDashboard as HTMLElement,
    ).getByRole('list', { name: 'Atalhos de seção' })
    expect(
      within(dashboardList)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      'Resumo financeiro',
      'Previsto × Realizado',
      'Distribuição',
      'Alertas prioritários',
    ])

    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    await screen.findByRole('heading', { level: 2, name: 'Backup' })
    const popoverOnBackup = document.getElementById('toolbox-compacto')
    expect(popoverOnBackup).not.toBeNull()
    expect(
      within(popoverOnBackup as HTMLElement).queryByRole('list', {
        name: 'Atalhos de seção',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(popoverOnBackup as HTMLElement).queryByRole('button', {
        name: 'Resumo financeiro',
      }),
    ).not.toBeInTheDocument()

    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)
    const popoverBackOnPlan = document.getElementById('toolbox-compacto')
    expect(popoverBackOnPlan).not.toBeNull()
    const planList = within(popoverBackOnPlan as HTMLElement).getByRole(
      'list',
      { name: 'Atalhos de seção' },
    )
    expect(
      within(planList)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fontes de saldo', 'Receitas', 'Envelopes'])
  })

  it('permanece aberto ao trocar de aba por teclado e atualiza os atalhos', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const header = screen.getByRole('banner')
    await openCompactPopover(user)

    // Focar a aba por teclado mantém o popover aberto.
    const movTab = within(header).getByRole('button', {
      name: 'Movimentações',
    })
    act(() => {
      movTab.focus()
    })
    expect(document.getElementById('toolbox-compacto')).not.toBeNull()

    // Ativar a aba por teclado troca a aba e mantém o popover aberto.
    await user.keyboard('{Enter}')
    await waitFor(() => {
      const popover = document.getElementById('toolbox-compacto')
      const list =
        popover !== null
          ? within(popover as HTMLElement).queryByRole('list', {
              name: 'Atalhos de seção',
            })
          : null
      expect(list).not.toBeNull()
      expect(
        within(list as HTMLElement)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Nova movimentação', 'Extrato'])
    })
    expect(movTab).toHaveAttribute('aria-current', 'page')
  })

  it('preserva o fechamento por Esc, clique fora e foco no botão irmão de Modo foco', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const toolsButton = getCompactToolsButton()
    const focusButton = getCompactFocusButton()
    const openPopover = async () => {
      if (toolsButton.getAttribute('aria-expanded') !== 'true') {
        await user.click(toolsButton)
      }
      expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
      expect(document.getElementById('toolbox-compacto')).not.toBeNull()
    }

    await openPopover()
    await user.keyboard('{Escape}')
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()

    await openPopover()
    await user.click(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    )
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-compacto')).toBeNull()

    await openPopover()
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(toolsButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('toolbox-compacto')).not.toBeNull()
  })
})

describe('Toolbox compacta — guardrails e ausência de efeitos (#164)', () => {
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

  it('não grava em storage nem chama serviços, domínio, núcleo ou Backup ao interagir com o acesso compacto', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const serviceSpies = installServiceSpies(services)
    const storageGuard = installStorageGuard()

    const focusButton = getCompactFocusButton()
    const toolsButton = getCompactToolsButton()

    // Foco compartilhado, popover, atalhos e os três abridores de Nota.
    await user.click(focusButton)
    await user.click(focusButton)
    let popover = await openCompactPopover(user)
    const list = within(popover).getByRole('list', {
      name: 'Atalhos de seção',
    })
    await user.click(within(list).getByRole('button', { name: 'Receitas' }))
    await user.click(focusButton)
    await user.click(focusButton)
    await user.keyboard('{Escape}')

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    let dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota da aba' }),
    )
    await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    await user.keyboard('{Escape}')

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota da seção' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Receitas',
    })
    await user.click(dialog.parentElement as HTMLElement)

    // Abre e fecha a Nota geral pelos caminhos reais (Fechar), sem cliques
    // em abridores por trás do backdrop do modal.
    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    const generalDialog = await screen.findByRole('dialog', {
      name: 'Nota geral',
    })
    await user.click(
      within(generalDialog).getByRole('button', { name: 'Fechar' }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    storageGuard.assertUnchanged()
    expect(toolsButton).toHaveAttribute('aria-expanded', 'false')
  })

  it('na aba Backup mantém atalhos vazios e não chama serviços, storage nem Backup ao usar o acesso', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const serviceSpies = installServiceSpies(services)
    const storageGuard = installStorageGuard()
    const header = screen.getByRole('banner')

    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    await screen.findByRole('heading', { level: 2, name: 'Backup' })

    const popover = await openCompactPopover(user)
    expect(
      within(popover).queryByRole('list', { name: 'Atalhos de seção' }),
    ).not.toBeInTheDocument()
    expect(
      within(popover).queryByRole('button', { name: 'Fontes de saldo' }),
    ).not.toBeInTheDocument()

    const focusButton = getCompactFocusButton()
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(
      within(popover).getByRole('button', { name: 'Nota da seção' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Sem seção ativa',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    storageGuard.assertUnchanged()
  })
})
