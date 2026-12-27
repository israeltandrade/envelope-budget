import { render, screen, waitFor, within } from '@testing-library/react'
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
    return `atalhos-${nextId}`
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

async function openCompactPopover(user: ReturnType<typeof userEvent.setup>) {
  const group = screen.getByRole('group', {
    name: 'Acesso compacto à Toolbox',
  })
  await user.click(within(group).getByRole('button', { name: 'Ferramentas' }))
  const popover = document.getElementById('toolbox-compacto')
  expect(popover).not.toBeNull()
  return popover as HTMLElement
}

describe('Toolbox compacta — atalhos de seção por aba (#163)', () => {
  let services: AppServices
  let scrollIntoView: ReturnType<typeof vi.fn>

  beforeEach(() => {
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

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const focusButton = within(group).getByRole('button', {
      name: 'Modo foco',
    })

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

  it('preserva o fechamento por Esc, clique fora e foco no botão irmão de Modo foco', async () => {
    const user = userEvent.setup()
    renderAppWithServices(services)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })
    const focusButton = within(group).getByRole('button', {
      name: 'Modo foco',
    })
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

  it('não grava em storage nem chama serviços, domínio ou Backup ao usar os atalhos', async () => {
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

    const group = screen.getByRole('group', {
      name: 'Acesso compacto à Toolbox',
    })
    const focusButton = within(group).getByRole('button', {
      name: 'Modo foco',
    })
    const toolsButton = within(group).getByRole('button', {
      name: 'Ferramentas',
    })
    await user.click(toolsButton)
    const popover = document.getElementById('toolbox-compacto') as HTMLElement
    const list = within(popover).getByRole('list', {
      name: 'Atalhos de seção',
    })
    await user.click(within(list).getByRole('button', { name: 'Receitas' }))
    await user.click(focusButton)
    await user.keyboard('{Escape}')

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    for (const spy of storageWriteSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
  })
})
