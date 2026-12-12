import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DashboardService } from '../application/dashboard-service'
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
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { DashboardPage } from './DashboardPage'

describe('DashboardPage (UI smoke)', () => {
  let service: DashboardService
  let sourceRepository: InMemoryBalanceSourceRepository
  let incomeRepository: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopeRepository: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactionRepository: InMemoryTransactionRepository

  beforeEach(() => {
    let nextId = 0
    sourceRepository = new InMemoryBalanceSourceRepository()
    transactionRepository = new InMemoryTransactionRepository()
    incomeRepository = new InMemoryPlannedItemRepository()
    envelopeRepository = new InMemoryPlannedItemRepository()
    const generateId = () => {
      nextId += 1
      return `id-${nextId}`
    }

    service = new DashboardService(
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
  })

  function seed() {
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
  }

  function card(label: string) {
    return within(screen.getByText(label).closest('div') as HTMLElement)
  }

  it('shows the cards, the period label and the priority alerts', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' }),
    ).toBeInTheDocument()

    // The long explanation lives behind the info trigger, not on the page.
    await user.click(
      screen.getByRole('button', { name: 'Sobre o Dashboard' }),
    )
    expect(await screen.findByText(/dezembro de 2026/)).toBeInTheDocument()

    expect(card('Saldo Atual Total').getByText('R$ 100,00')).toBeInTheDocument()
    expect(
      card('Folga vs. Saldo Mínimo').getByText('-R$ 400,00'),
    ).toBeInTheDocument()
    expect(
      card('Entradas (Realizado vs. Previsto)').getByText('R$ 400,00'),
    ).toBeInTheDocument()
    expect(
      card('Entradas (Realizado vs. Previsto)').getByText(
        'Previsto: R$ 1.000,00',
      ),
    ).toBeInTheDocument()
    expect(
      card('Envelopes (Disponível vs. Orçado)').getByText('-R$ 100,00'),
    ).toBeInTheDocument()
    expect(
      card('Envelopes (Disponível vs. Orçado)').getByText('Orçado: R$ 500,00'),
    ).toBeInTheDocument()
    expect(
      card('Balanço Planejado').getByText('R$ 500,00'),
    ).toBeInTheDocument()

    // Chart section.
    expect(
      screen.getByRole('heading', { name: 'Previsto × Realizado' }),
    ).toBeInTheDocument()
    expect(screen.getByText('R$ 600,00 de R$ 500,00')).toBeInTheDocument()

    const overage = screen.getByText('Mercado — acima do orçamento')
    expect(within(overage).getByText('R$ 100,00')).toBeInTheDocument()
    const deficit = screen.getByText('Carteira — abaixo do mínimo')
    expect(within(deficit).getByText('R$ 400,00')).toBeInTheDocument()
  })

  it('shows the envelope allocation donut and toggles previsto/gasto', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    const section = within(
      await screen.findByRole('region', { name: 'Alocação dos Envelopes' }),
    )

    expect(section.getByText('Mercado')).toBeInTheDocument()
    expect(section.getByText('100%')).toBeInTheDocument()
    expect(
      section.getByRole('img', { name: 'Alocação prevista por Envelope' }),
    ).toBeInTheDocument()
    expect(section.getAllByText('R$ 500,00')).toHaveLength(2)

    await user.click(section.getByRole('button', { name: 'Gasto' }))

    expect(
      section.getByRole('img', { name: 'Alocação gasta por Envelope' }),
    ).toBeInTheDocument()
    expect(section.getAllByText('R$ 600,00')).toHaveLength(2)
  })

  it('discriminates Receitas in the Previsto × Realizado chart', async () => {
    seed()
    render(<DashboardPage service={service} />)

    expect(await screen.findByText('R$ 400,00 de R$ 1.000,00')).toBeInTheDocument()
    expect(screen.getAllByText('Salário').length).toBeGreaterThan(0)
  })

  it('shows the income allocation donut and toggles previsto/realizado', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    const section = within(
      await screen.findByRole('region', { name: 'Alocação das Receitas' }),
    )

    expect(section.getByText('Salário')).toBeInTheDocument()
    expect(section.getByText('100%')).toBeInTheDocument()
    expect(
      section.getByRole('img', { name: 'Alocação prevista por Receita' }),
    ).toBeInTheDocument()
    expect(section.getAllByText('R$ 1.000,00')).toHaveLength(2)

    await user.click(section.getByRole('button', { name: 'Realizado' }))

    expect(
      section.getByRole('img', { name: 'Alocação realizada por Receita' }),
    ).toBeInTheDocument()
    expect(section.getAllByText('R$ 400,00')).toHaveLength(2)
  })

  it('shows a neutral empty state when there is no data yet', async () => {
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    expect(
      screen.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toBeInTheDocument()
    expect(
      card('Saldo Atual Total').getByText('R$ 0,00'),
    ).toBeInTheDocument()
  })
})
