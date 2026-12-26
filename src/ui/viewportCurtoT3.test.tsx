import { act, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installLayoutMock,
  restoreSectionPageMocks,
  setWindowHeight,
} from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { DashboardPage } from './DashboardPage'
import { FocusModeContext } from './focusMode'
import { MovementsPage } from './MovementsPage'
import { PlanPage } from './PlanPage'

function FocusProvider({
  focusMode,
  children,
}: {
  focusMode: boolean
  children: ReactNode
}) {
  return (
    <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
      {children}
    </FocusModeContext.Provider>
  )
}

function createPlanPageServices() {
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
  ])
  incomeRepository.seed([
    makeIncomeCategory({ id: 'income-1', name: 'Receita 1' }),
  ])
  envelopeRepository.seed([
    makeEnvelope({ id: 'envelope-1', name: 'Envelope 1' }),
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

function createMovementsPageServices() {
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
    makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 100_000 }),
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

function renderPlanPage({
  focusMode,
  height,
}: {
  focusMode: boolean
  height: number
}) {
  const services = createPlanPageServices()
  installLayoutMock({
    lastSectionId: 'archived-items',
    lastSectionTop: 900,
    naturalContentBottom: 1000,
  })
  setWindowHeight(height)
  return render(
    <FocusProvider focusMode={focusMode}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection: null,
          setActiveSection: vi.fn(),
        }}
      >
        <main>
          <PlanPage
            service={services.service}
            sourcesService={services.sourcesService}
            deletionService={services.deletionService}
          />
        </main>
      </AppHeaderContext.Provider>
    </FocusProvider>,
  )
}

function renderMovementsPage({
  focusMode,
  height,
}: {
  focusMode: boolean
  height: number
}) {
  const services = createMovementsPageServices()
  installLayoutMock({
    lastSectionId: 'extrato',
    lastSectionTop: 900,
    naturalContentBottom: 1000,
  })
  setWindowHeight(height)
  return render(
    <FocusProvider focusMode={focusMode}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection: null,
          setActiveSection: vi.fn(),
        }}
      >
        <main>
          <MovementsPage
            service={services.service}
            sourcesService={services.sourcesService}
            planService={services.planService}
            deletionService={services.deletionService}
          />
        </main>
      </AppHeaderContext.Provider>
    </FocusProvider>,
  )
}

function renderDashboardPage({
  focusMode,
  height,
}: {
  focusMode: boolean
  height: number
}) {
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const generateId = () => {
    nextDashboardId += 1
    return `dashboard-${nextDashboardId}`
  }
  let nextDashboardId = 0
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
    makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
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

  const dashboardService = new DashboardService(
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

  installLayoutMock({
    lastSectionId: 'alerts',
    lastSectionTop: 900,
    naturalContentBottom: 1000,
  })
  setWindowHeight(height)
  return render(
    <FocusProvider focusMode={focusMode}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection: null,
          setActiveSection: vi.fn(),
        }}
      >
        <main>
          <DashboardPage service={dashboardService} />
        </main>
      </AppHeaderContext.Provider>
    </FocusProvider>,
  )
}

describe('Viewport curto — título da aba e InfoHint no foco', () => {
  afterEach(restoreSectionPageMocks)

  it('oculta visualmente o h2 (sr-only) e o InfoHint em foco com <=720px, mas mantém o heading acessível', () => {
    renderPlanPage({ focusMode: true, height: 720 })

    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    expect(heading).toHaveClass('sr-only')
    expect(
      screen.queryByLabelText('Sobre Fontes e planejamento'),
    ).not.toBeInTheDocument()
  })

  it('mantém o h2 e o InfoHint visíveis em foco com 800px', () => {
    renderPlanPage({ focusMode: true, height: 800 })

    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    expect(heading).not.toHaveClass('sr-only')
    expect(
      screen.getByLabelText('Sobre Fontes e planejamento'),
    ).toBeInTheDocument()
  })

  it('mantém o h2 e o InfoHint visíveis fora do foco em 720px', () => {
    renderPlanPage({ focusMode: false, height: 720 })

    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    expect(heading).not.toHaveClass('sr-only')
    expect(
      screen.getByLabelText('Sobre Fontes e planejamento'),
    ).toBeInTheDocument()
  })

  it('aplica a mesma regra a Movimentações e Dashboard', async () => {
    renderMovementsPage({ focusMode: true, height: 720 })
    expect(
      screen.getByRole('heading', { level: 2, name: 'Movimentações' }),
    ).toHaveClass('sr-only')
    expect(
      screen.queryByLabelText('Sobre Movimentações'),
    ).not.toBeInTheDocument()

    renderDashboardPage({ focusMode: true, height: 720 })
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 2, name: 'Dashboard' }),
      ).toHaveClass('sr-only'),
    )
    expect(screen.queryByLabelText('Sobre o Dashboard')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Sobre o Dashboard')).not.toBeInTheDocument()
  })

  it('reage a resize alternando entre 720px e 800px em foco', () => {
    const { rerender } = renderPlanPage({ focusMode: true, height: 720 })
    expect(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    ).toHaveClass('sr-only')

    const services = createPlanPageServices()
    act(() => {
      setWindowHeight(800)
      window.dispatchEvent(new Event('resize'))
    })
    rerender(
      <FocusProvider focusMode={true}>
        <AppHeaderContext.Provider
          value={{
            headerOffset: 64,
            activeSection: null,
            setActiveSection: vi.fn(),
          }}
        >
          <main>
            <PlanPage
              service={services.service}
              sourcesService={services.sourcesService}
              deletionService={services.deletionService}
            />
          </main>
        </AppHeaderContext.Provider>
      </FocusProvider>,
    )
    expect(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    ).not.toHaveClass('sr-only')
  })
})
