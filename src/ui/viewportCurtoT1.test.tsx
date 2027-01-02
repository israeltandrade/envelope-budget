import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { ResetService } from '../application/reset-service'
import { ToolboxNotesService } from '../application/toolbox-notes-service'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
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
} from '../test/sectionPageMocks'
import { App } from './App'
import { DashboardPage } from './DashboardPage'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import { MovementsPage } from './MovementsPage'
import { PlanPage } from './PlanPage'
import { resolveViewportProfile } from './useViewportProfile'
import type { BackupFilePort, RuntimeInfoPort } from '../runtime/ports'

interface PlanPageServices {
  service: PlanService
  sourcesService: BalanceSourcesService
  deletionService: DeletionService
}

function createPlanPageServices(): PlanPageServices {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const generateId = () => {
    nextId += 1
    return `short-${nextId}`
  }

  sourceRepository.seed([
    ...Array.from({ length: 12 }, (_, index) =>
      makeSource({
        id: `source-${index + 1}`,
        name: `Fonte ${String(index + 1).padStart(2, '0')}`,
        initialBalance: 100_000,
        minimumBalance: 20_000,
      }),
    ),
    makeSource({
      id: 'archived-source',
      name: 'Fonte arquivada',
      isArchived: true,
    }),
  ])
  incomeRepository.seed([
    makeIncomeCategory({ id: 'income-1', name: 'Receita 1' }),
    makeIncomeCategory({
      id: 'archived-income',
      name: 'Receita arquivada',
      isArchived: true,
    }),
  ])
  envelopeRepository.seed([
    makeEnvelope({ id: 'envelope-1', name: 'Envelope 1' }),
    makeEnvelope({
      id: 'archived-envelope',
      name: 'Envelope arquivado',
      isArchived: true,
    }),
  ])

  const service = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId, now: () => new Date(2026, 11, 9) },
  )
  const sourcesService = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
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

  return { service, sourcesService, deletionService }
}

interface MovementsPageServices {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
}

function createMovementsPageServices(): MovementsPageServices {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const generateId = () => {
    nextId += 1
    return `movement-${nextId}`
  }

  sourceRepository.seed([
    makeSource({
      id: 'carteira',
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 20_000,
    }),
  ])
  incomeRepository.seed([
    makeIncomeCategory({
      id: 'salary',
      name: 'Salário',
      plannedAmount: 500_000,
    }),
  ])
  envelopeRepository.seed([
    makeEnvelope({
      id: 'market',
      name: 'Mercado',
      plannedAmount: 100_000,
    }),
  ])
  transactionRepository.seed([
    makeTransaction({
      id: 't1',
      description: 'Compra no mercado',
      type: 'EXPENSE',
      amount: 4_000,
      date: '2026-12-05',
      sourceId: 'carteira',
      envelopeId: 'market',
    }),
  ])

  return {
    service: new MovementsService(
      transactionRepository,
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      { generateId },
    ),
    sourcesService: new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
    ),
    planService: new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId, now: () => new Date(2026, 11, 9) },
    ),
    deletionService: new DeletionService(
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
    ),
  }
}

function createDashboardService(): DashboardService {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const generateId = () => {
    nextId += 1
    return `dashboard-${nextId}`
  }

  sourceRepository.seed([
    makeSource({
      id: 'carteira',
      name: 'Carteira',
      initialBalance: 30_000,
      minimumBalance: 50_000,
    }),
  ])
  incomeRepository.seed([
    makeIncomeCategory({
      id: 'salary',
      name: 'Salário',
      plannedAmount: 100_000,
    }),
  ])
  envelopeRepository.seed([
    makeEnvelope({
      id: 'market',
      name: 'Mercado',
      plannedAmount: 50_000,
    }),
  ])
  transactionRepository.seed([
    makeTransaction({
      id: 'income',
      type: 'INCOME',
      sourceId: 'carteira',
      incomeCategoryId: 'salary',
      amount: 40_000,
      date: '2026-12-05',
    }),
    makeTransaction({
      id: 'expense',
      type: 'EXPENSE',
      sourceId: 'carteira',
      envelopeId: 'market',
      amount: 60_000,
      date: '2026-12-06',
    }),
  ])

  return new DashboardService(
    new BalanceSourcesService(sourceRepository, transactionRepository, {
      generateId,
    }),
    new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId, now: () => new Date(2026, 11, 9) },
    ),
  )
}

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
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const backupRepository = new InMemoryBackupRepository()
  const generateId = () => {
    nextId += 1
    return `app-${nextId}`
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

  return {
    service,
    movementsService,
    planService,
    dashboardService: new DashboardService(service, planService),
    deletionService,
    backupService,
    resetService,
    toolboxNotesService: new ToolboxNotesService(
      new InMemoryToolboxNoteRepository(),
    ),
    backupFile,
    runtimeInfo,
  }
}

function renderPlanPage(services: PlanPageServices) {
  return render(
    <PlanPage
      service={services.service}
      sourcesService={services.sourcesService}
      deletionService={services.deletionService}
    />,
  )
}

function expectPaginationClass(element: HTMLElement, short: boolean) {
  if (short) {
    expect(element).toHaveClass('py-2')
    expect(element).not.toHaveClass('py-3')
  } else {
    expect(element).toHaveClass('py-3')
    expect(element).not.toHaveClass('py-2')
  }
}

describe('Perfil curto de viewport (#151)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    installScrollMocks()
  })

  afterEach(restoreSectionPageMocks)

  it('compacta Fontes e planejamento em ≤720px, preserva em ≥721px e reage a resize', async () => {
    setWindowHeight(720)
    renderPlanPage(createPlanPageServices())

    await screen.findByText('Mostrando 1–10 de 12')

    const wrapper = document
      .querySelector('[data-section-id="balance-sources-list"]')
      ?.closest('div.space-y-8') as HTMLElement
    const block = document.querySelector(
      '[data-section-block="balance-sources-list"]',
    ) as HTMLElement
    const summary = document.querySelector(
      '[data-section-id="balance-sources-list"] summary',
    ) as HTMLElement
    const sourceCell = document.querySelector(
      '[data-section-id="balance-sources-list"] tbody tr td:nth-child(2)',
    ) as HTMLElement
    const incomeCell = document.querySelector(
      '[data-section-id="income-list"] tbody tr td:nth-child(2)',
    ) as HTMLElement
    const envelopeCell = document.querySelector(
      '[data-section-id="envelope-list"] tbody tr td:nth-child(2)',
    ) as HTMLElement
    const archivedCell = document.querySelector(
      '[data-section-id="archived-items"] tbody tr td:nth-child(3)',
    ) as HTMLElement
    const paginationStrip = screen
      .getAllByText(/Mostrando 1–10 de 12/)[0]
      ?.closest('div.border-t') as HTMLElement

    expect(wrapper).toHaveClass('pb-16')
    expect(wrapper).not.toHaveClass('pb-24')
    expect(block).toHaveClass('gap-4')
    expect(block).not.toHaveClass('gap-12')
    expect(summary).toHaveClass('py-3')
    expect(summary).not.toHaveClass('py-4')
    expect(sourceCell).toHaveClass('py-2.5')
    expect(sourceCell).not.toHaveClass('py-4')
    expect(incomeCell).toHaveClass('py-2.5')
    expect(envelopeCell).toHaveClass('py-2.5')
    expect(archivedCell).toHaveClass('py-2.5')
    expectPaginationClass(paginationStrip, true)

    act(() => {
      setWindowHeight(800)
      window.dispatchEvent(new Event('resize'))
    })

    await waitFor(() => {
      expect(block).toHaveClass('gap-12')
    })

    expect(block).not.toHaveClass('gap-4')
    expect(summary).toHaveClass('py-4')
    expect(summary).not.toHaveClass('py-3')
    expect(wrapper).toHaveClass('pb-24')
    expect(wrapper).not.toHaveClass('pb-16')
    expect(sourceCell).toHaveClass('py-4')
    expect(sourceCell).not.toHaveClass('py-2.5')
    expect(incomeCell).toHaveClass('py-4')
    expect(envelopeCell).toHaveClass('py-4')
    expect(archivedCell).toHaveClass('py-4')
    expectPaginationClass(paginationStrip, false)

    act(() => {
      setWindowHeight(721)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(wrapper).toHaveClass('pb-24')
    })
    expect(block).toHaveClass('gap-12')
    expect(summary).toHaveClass('py-4')
    expect(sourceCell).toHaveClass('py-4')
    expectPaginationClass(paginationStrip, false)

    act(() => {
      setWindowHeight(720)
      window.dispatchEvent(new Event('resize'))
    })

    await waitFor(() => {
      expect(block).toHaveClass('gap-4')
    })
    expect(summary).toHaveClass('py-3')
    expect(sourceCell).toHaveClass('py-2.5')
    expectPaginationClass(paginationStrip, true)
  })

  it('compacta Movimentações — filtros, summary, linhas e paginação — em 720 e preserva em 800', async () => {
    setWindowHeight(720)
    const services = createMovementsPageServices()
    render(
      <MovementsPage
        service={services.service}
        sourcesService={services.sourcesService}
        planService={services.planService}
        deletionService={services.deletionService}
      />,
    )

    const extratoHeading = await screen.findByRole('heading', {
      name: 'Extrato',
    })
    await screen.findByText('Compra no mercado')

    const wrapper = extratoHeading.closest('div.space-y-8') as HTMLElement
    const block = document.querySelector(
      '[data-section-block="extrato"]',
    ) as HTMLElement
    const summary = document.querySelector(
      '[data-section-id="extrato"] summary',
    ) as HTMLElement
    const filtersHeading = document.getElementById('extrato-filters-title')
    const filterContainer = filtersHeading?.closest(
      'div.border-b',
    ) as HTMLElement
    const fieldset = document.querySelector(
      '[data-section-id="extrato"] fieldset',
    ) as HTMLElement
    const filterRows = Array.from(
      fieldset.querySelectorAll(':scope > div.grid'),
    ) as HTMLElement[]
    const initialDateLabel = screen.getByText('Data inicial', {
      selector: 'label',
    })
    const row = screen
      .getByText('Compra no mercado')
      .closest('tr') as HTMLElement
    const cells = Array.from(row.querySelectorAll('td'))
    const paginationStrip = screen
      .getByText(/Mostrando/)
      .closest('div.border-t') as HTMLElement

    fireEvent.change(screen.getByLabelText('Descrição'), {
      target: { value: 'Compra' },
    })
    const clearFiltersButton = screen.getByRole('button', {
      name: 'Limpar filtros',
    })
    const clearDescriptionButton = screen.getByRole('button', {
      name: 'Limpar descrição',
    })

    expect(wrapper).toHaveClass('pb-16')
    expect(wrapper).not.toHaveClass('pb-24')
    expect(block).toHaveClass('gap-4')
    expect(block).not.toHaveClass('gap-12')
    expect(summary).toHaveClass('py-3')
    expect(summary).not.toHaveClass('py-4')
    expect(filterContainer).toHaveClass('pt-3', 'pb-4')
    expect(filterContainer).not.toHaveClass('pt-5', 'pb-6')
    expect(fieldset).toHaveClass('mt-3', 'gap-2.5')
    expect(fieldset).not.toHaveClass('mt-4', 'gap-4')
    expect(filterRows).toHaveLength(2)
    for (const filterRow of filterRows) {
      expect(filterRow).toHaveClass('gap-2.5')
      expect(filterRow).not.toHaveClass('gap-4')
    }
    expect(initialDateLabel).toHaveClass('mb-1')
    expect(initialDateLabel).not.toHaveClass('mb-2')
    expect(clearFiltersButton).toHaveClass('mt-2')
    expect(clearFiltersButton).not.toHaveClass('mt-4')
    expect(clearDescriptionButton).toHaveClass('mt-1')
    expect(clearDescriptionButton).not.toHaveClass('mt-2')
    expect(cells.length).toBeGreaterThan(0)
    for (const cell of cells) {
      expect(cell).toHaveClass('py-2.5')
      expect(cell).not.toHaveClass('py-4')
    }
    expectPaginationClass(paginationStrip, true)

    act(() => {
      setWindowHeight(800)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(block).toHaveClass('gap-12')
    })

    expect(wrapper).toHaveClass('pb-24')
    expect(wrapper).not.toHaveClass('pb-16')
    expect(summary).toHaveClass('py-4')
    expect(summary).not.toHaveClass('py-3')
    expect(filterContainer).toHaveClass('pt-5', 'pb-6')
    expect(filterContainer).not.toHaveClass('pt-3', 'pb-4')
    expect(fieldset).toHaveClass('mt-4', 'gap-4')
    expect(fieldset).not.toHaveClass('mt-3', 'gap-2.5')
    for (const filterRow of filterRows) {
      expect(filterRow).toHaveClass('gap-4')
      expect(filterRow).not.toHaveClass('gap-2.5')
    }
    expect(initialDateLabel).toHaveClass('mb-2')
    expect(initialDateLabel).not.toHaveClass('mb-1')
    expect(clearFiltersButton).toHaveClass('mt-4')
    expect(clearDescriptionButton).toHaveClass('mt-2')
    for (const cell of cells) {
      expect(cell).toHaveClass('py-4')
      expect(cell).not.toHaveClass('py-2.5')
    }
    expectPaginationClass(paginationStrip, false)
  })

  it('compacta Dashboard — setas, summary, Previsto × Realizado, Alertas e paginação — em 720 e preserva em 800', async () => {
    setWindowHeight(720)
    render(<DashboardPage service={createDashboardService()} />)

    const heading = await screen.findByRole('heading', {
      level: 2,
      name: 'Dashboard',
    })

    const wrapper = heading.closest('div.space-y-8') as HTMLElement
    const block = document.querySelector(
      '[data-section-block="previsto-realizado"]',
    ) as HTMLElement
    const summary = document.querySelector(
      '[data-section-id="previsto-realizado"] summary',
    ) as HTMLElement
    const incomeList = screen.getByRole('list', { name: 'Receitas' })
    const envelopeList = screen.getByRole('list', { name: 'Envelopes' })
    const paginationStrips = screen
      .getAllByText(/Mostrando/)
      .map((element) => element.closest('div.border-t') as HTMLElement)
    const alertsSection = document.querySelector(
      '[data-section-id="alerts"]',
    ) as HTMLElement
    const alertCells = within(alertsSection).getAllByRole('cell')

    expect(wrapper).toHaveClass('pb-16')
    expect(wrapper).not.toHaveClass('pb-24')
    expect(block).toHaveClass('gap-4')
    expect(block).not.toHaveClass('gap-12')
    expect(summary).toHaveClass('py-3')
    expect(summary).not.toHaveClass('py-4')
    expect(incomeList).toHaveClass('mt-3', 'space-y-2.5')
    expect(incomeList).not.toHaveClass('space-y-5')
    expect(envelopeList).toHaveClass('mt-3', 'space-y-2.5')
    expect(envelopeList).not.toHaveClass('space-y-5')
    expect(paginationStrips.length).toBeGreaterThan(0)
    for (const strip of paginationStrips) {
      expectPaginationClass(strip, true)
    }
    expect(alertCells.length).toBeGreaterThan(0)
    for (const cell of alertCells) {
      expect(cell).toHaveClass('py-2.5')
    }

    act(() => {
      setWindowHeight(800)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(block).toHaveClass('gap-12')
    })

    expect(wrapper).toHaveClass('pb-24')
    expect(wrapper).not.toHaveClass('pb-16')
    expect(summary).toHaveClass('py-4')
    expect(summary).not.toHaveClass('py-3')
    expect(incomeList).toHaveClass('space-y-5')
    expect(incomeList).not.toHaveClass('space-y-2.5')
    expect(envelopeList).toHaveClass('space-y-5')
    expect(envelopeList).not.toHaveClass('space-y-2.5')
    for (const strip of paginationStrips) {
      expectPaginationClass(strip, false)
    }
    for (const cell of alertCells) {
      expect(cell).toHaveClass('py-2.5')
    }
  })

  it('aplica py-4 ao main nas abas com seções em 720; abre modal de Backup via toolbar compacta', async () => {
    setWindowHeight(720)
    const services = createAppServices()
    render(
      <App
        service={services.service}
        movementsService={services.movementsService}
        planService={services.planService}
        dashboardService={services.dashboardService}
        deletionService={services.deletionService}
        backupService={services.backupService}
        resetService={services.resetService}
        toolboxNotesService={services.toolboxNotesService}
        backupFile={services.backupFile}
        runtimeInfo={services.runtimeInfo}
      />,
    )

    await screen.findByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    const main = screen.getByRole('main')
    expect(main).toHaveClass('py-4')
    expect(main).not.toHaveClass('py-8')

    const user = userEvent.setup()
    // Backup não é mais aba — abre via botão na toolbar compacta
    await user.click(screen.getAllByRole('button', { name: 'Backup' })[0]!)
    await screen.findByRole('dialog', { name: 'Backup' })
    expect(screen.getByRole('dialog', { name: 'Backup' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog', { name: 'Backup' })).getByRole(
        'button',
        { name: 'Exportar JSON' },
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByLabelText('Fechar modal de backup'))
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Backup' }),
      ).not.toBeInTheDocument(),
    )

    act(() => {
      setWindowHeight(800)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(main).toHaveClass('py-8')
    })

    await user.click(
      screen.getByRole('button', { name: 'Fontes e planejamento' }),
    )
    expect(main).toHaveClass('py-8')
    expect(main).not.toHaveClass('py-4')

    act(() => {
      setWindowHeight(720)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(main).toHaveClass('py-4')
    })
    expect(main).not.toHaveClass('py-8')
  })

  it('expõe os limiares dos perfis curto (≤720px) e extra-curto (≤640px)', () => {
    expect(resolveViewportProfile(640)).toMatchObject({
      isShort: true,
      isExtraShort: true,
    })
    expect(resolveViewportProfile(641)).toMatchObject({
      isShort: true,
      isExtraShort: false,
    })
    expect(resolveViewportProfile(720)).toMatchObject({
      isShort: true,
      isExtraShort: false,
    })
    expect(resolveViewportProfile(721)).toMatchObject({
      isShort: false,
      isExtraShort: false,
    })
  })
})
