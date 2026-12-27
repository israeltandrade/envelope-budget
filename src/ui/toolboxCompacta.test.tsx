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

describe('Toolbox compacta — gatilho no cabeçalho e popover (#161)', () => {
  let services: AppServices

  beforeEach(() => {
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('mostra o botão de Modo foco e o gatilho Ferramentas fora do <header> em viewport compacta', () => {
    renderAppWithServices(services)

    const header = screen.getByRole('banner')
    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })

    expect(header.contains(group)).toBe(false)
    expect(header.contains(group.parentElement as HTMLElement)).toBe(false)

    const focusButton = within(group).getByRole('button', { name: 'Modo foco' })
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

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const compactFocus = within(group).getByRole('button', {
      name: 'Modo foco',
    })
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

  it('abre e fecha o popover pelo gatilho Ferramentas, expondo a região rotulada e sem role dialog', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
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

    const header = screen.getByRole('banner')
    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })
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

    // Perda de foco para um elemento fora do grupo fecha, sem clique.
    await openPopover()
    act(() => {
      within(header).getByRole('button', { name: 'Backup' }).focus()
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

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const focusButton = within(group).getByRole('button', { name: 'Modo foco' })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })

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

  it('segue o critério OR de viewport: oculto em ≥1872×≥721, visível em 1871 de largura ou 720 de altura', async () => {
    const groupQuery = () =>
      screen.queryByRole('group', { name: 'Acesso compacto à Toolbox' })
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
    assertVisible(1871, 900)
    assertVisible(1900, 720)

    // Reativo ao resize: ao sair do compacto o gatilho e o popover somem.
    setWindowWidth(1024)
    setWindowHeight(768)
    const user = userEvent.setup()
    renderAppWithServices(services)
    const toolsButton = within(
      screen.getByRole('group', { name: 'Acesso compacto à Toolbox' }),
    ).getByRole('button', { name: 'Ferramentas' })
    await user.click(toolsButton)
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

  it('não grava em storage nem chama serviços, domínio ou Backup ao interagir com o acesso compacto', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const serviceSpies = [
      vi.spyOn(services.service, 'list'),
      vi.spyOn(services.service, 'create'),
      vi.spyOn(services.service, 'update'),
      vi.spyOn(services.service, 'archive'),
      vi.spyOn(services.planService, 'getPlan'),
      vi.spyOn(services.planService, 'createIncomeCategory'),
      vi.spyOn(services.planService, 'updateIncomeCategory'),
      vi.spyOn(services.planService, 'createEnvelope'),
      vi.spyOn(services.planService, 'updateEnvelope'),
      vi.spyOn(services.movementsService, 'list'),
      vi.spyOn(services.movementsService, 'createExpense'),
      vi.spyOn(services.dashboardService, 'getDashboard'),
      vi.spyOn(services.deletionService, 'preview'),
      vi.spyOn(services.deletionService, 'purge'),
      vi.spyOn(services.backupService, 'exportJson'),
      vi.spyOn(services.backupService, 'exportCsv'),
      vi.spyOn(services.backupService, 'restoreBackup'),
      vi.spyOn(services.backupService, 'importJson'),
    ]

    const storageWriteSpies = [
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
    ]
    const indexedDbOpen =
      typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
        ? vi.spyOn(indexedDB, 'open')
        : null

    const snapshot = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index)!
        return [key, storage.getItem(key)]
      })
    const localBefore = snapshot(window.localStorage)
    const sessionBefore = snapshot(window.sessionStorage)

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const focusButton = within(group).getByRole('button', { name: 'Modo foco' })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })

    await user.click(focusButton)
    await user.click(toolsButton)
    await user.click(document.getElementById('toolbox-compacto') as HTMLElement)
    await user.keyboard('{Escape}')
    await user.click(toolsButton)
    await user.click(toolsButton)

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    for (const spy of storageWriteSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    if (indexedDbOpen !== null) {
      expect(indexedDbOpen).not.toHaveBeenCalled()
    }
    expect(snapshot(window.localStorage)).toEqual(localBefore)
    expect(snapshot(window.sessionStorage)).toEqual(sessionBefore)
  })
})
