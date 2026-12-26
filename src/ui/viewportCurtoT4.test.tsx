import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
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
import { restoreSectionPageMocks, setWindowHeight } from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { FocusModeContext } from './focusMode'
import { MovementsPage } from './MovementsPage'

function FocusProvider({
  focusMode,
  children,
}: {
  focusMode: boolean
  children: React.ReactNode
}) {
  return (
    <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
      {children}
    </FocusModeContext.Provider>
  )
}

function createServices() {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository<IncomeCategory>()
  const envelopeRepository = new InMemoryPlannedItemRepository<ExpenseEnvelope>()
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
    makeSource({
      id: 'banco',
      name: 'Banco',
      initialBalance: 50_000,
      minimumBalance: 10_000,
    }),
  ])
  incomeRepository.seed([
    makeIncomeCategory({ id: 'salary', name: 'Salário', plannedAmount: 500_000 }),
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
    makeTransaction({
      id: 't2',
      description: 'Recebimento salário',
      type: 'INCOME',
      amount: 5_000,
      date: '2026-12-06',
      sourceId: 'banco',
      incomeCategoryId: 'salary',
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

function renderPage({
  focusMode,
  activeSectionId,
  height,
}: {
  focusMode: boolean
  activeSectionId?: string | null
  height: number
}) {
  const services = createServices()
  return render(
    <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection: activeSectionId ? { id: activeSectionId, label: '' } : null,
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
    </FocusModeContext.Provider>,
  )
}

describe('Viewport curto — filtros do Extrato colapsados no foco', () => {
  afterEach(restoreSectionPageMocks)

  it('inicia com os filtros colapsados e toggle acessível em foco com <=720px', async () => {
    setWindowHeight(720)
    renderPage({ focusMode: true, activeSectionId: 'extrato', height: 720 })

    const toggle = screen.getByRole('button', {
      name: 'Mostrar filtros',
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAttribute('aria-controls', 'extrato-filters-panel')

    expect(document.getElementById('extrato-filters-panel')).toHaveAttribute(
      'hidden',
      '',
    )
    expect(screen.getByRole('heading', { name: 'Filtros' })).toBeInTheDocument()
  })

  it('abre e fecha os filtros por clique e teclado, anunciando o estado', async () => {
    const user = userEvent.setup()
    setWindowHeight(720)
    renderPage({ focusMode: true, activeSectionId: 'extrato', height: 720 })

    const toggle = screen.getByRole('button', { name: 'Mostrar filtros' })
    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveTextContent('Ocultar filtros')
    expect(document.getElementById('extrato-filters-panel')).not.toHaveAttribute(
      'hidden',
    )
    await waitFor(() => {
      expect(screen.getByLabelText('Data inicial')).toBeInTheDocument()
    })

    await user.keyboard('{Tab}')
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('extrato-filters-panel')).toHaveAttribute(
      'hidden',
      '',
    )
  })

  it('mostra indicador de grupos de filtros ativos e Limpar filtros com o painel colapsado', async () => {
    const user = userEvent.setup()
    setWindowHeight(720)
    renderPage({ focusMode: true, activeSectionId: 'extrato', height: 720 })

    const toggle = screen.getByRole('button', { name: 'Mostrar filtros' })
    await user.click(toggle)

    const sourceSelect = screen.getByLabelText('Fonte de saldo')
    await user.selectOptions(sourceSelect, 'Carteira')

    await waitFor(() => {
      expect(screen.getByText(/1 grupos de filtros ativos/)).toBeInTheDocument()
      expect(screen.getByText(/Fonte de saldo/)).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'Ocultar filtros' }))
    expect(document.getElementById('extrato-filters-panel')).toHaveAttribute(
      'hidden',
      '',
    )
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText(/1 grupos de filtros ativos/)).toBeInTheDocument()
    })
  })

  it('mantém os filtros sempre visíveis fora do foco e em >=721px', () => {
    setWindowHeight(800)
    renderPage({ focusMode: true, activeSectionId: 'extrato', height: 800 })

    expect(screen.queryByRole('button', { name: 'Mostrar filtros' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Data inicial')).toBeInTheDocument()
    expect(document.getElementById('extrato-filters-panel')).not.toHaveAttribute(
      'hidden',
    )

    renderPage({ focusMode: false, height: 720 })
    expect(screen.queryByRole('button', { name: 'Mostrar filtros' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Data inicial')).toBeInTheDocument()
  })
})