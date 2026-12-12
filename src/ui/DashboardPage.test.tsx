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
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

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
    await user.click(screen.getByRole('button', { name: 'Sobre o Dashboard' }))
    expect(await screen.findByText(/dezembro de 2026/)).toBeInTheDocument()

    expect(
      card('Saldo Atual Total').getByText(brl(30_000 + 40_000 - 60_000)),
    ).toBeInTheDocument()
    expect(
      card('Folga vs. Saldo Mínimo').getByText(
        brl(30_000 + 40_000 - 60_000 - 50_000),
      ),
    ).toBeInTheDocument()
    expect(
      card('Entradas (Realizado vs. Previsto)').getByText(brl(40_000)),
    ).toBeInTheDocument()
    expect(
      card('Entradas (Realizado vs. Previsto)').getByText(
        `Previsto: ${brl(100_000)}`,
      ),
    ).toBeInTheDocument()
    expect(
      card('Envelopes (Disponível vs. Orçado)').getByText(
        brl(50_000 - 60_000),
      ),
    ).toBeInTheDocument()
    expect(
      card('Envelopes (Disponível vs. Orçado)').getByText(
        `Orçado: ${brl(50_000)}`,
      ),
    ).toBeInTheDocument()
    expect(
      card('Balanço Planejado').getByText(brl(100_000 - 50_000)),
    ).toBeInTheDocument()

    // Chart section.
    expect(
      screen.getByRole('heading', { name: 'Previsto × Realizado' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(`${brl(60_000)} de ${brl(50_000)}`),
    ).toBeInTheDocument()

    const overage = screen.getByText('Mercado — acima do orçamento')
    expect(
      within(overage).getByText(brl(60_000 - 50_000)),
    ).toBeInTheDocument()
    const deficit = screen.getByText('Carteira — abaixo do mínimo')
    expect(
      within(deficit).getByText(brl(50_000 - (30_000 + 40_000 - 60_000))),
    ).toBeInTheDocument()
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
    expect(section.getAllByText(brl(50_000))).toHaveLength(2)

    await user.click(section.getByRole('button', { name: 'Gasto' }))

    expect(
      section.getByRole('img', { name: 'Alocação gasta por Envelope' }),
    ).toBeInTheDocument()
    expect(section.getAllByText(brl(60_000))).toHaveLength(2)
  })

  it('discriminates Receitas in the Previsto × Realizado chart', async () => {
    seed()
    render(<DashboardPage service={service} />)

    expect(
      await screen.findByText(`${brl(40_000)} de ${brl(100_000)}`),
    ).toBeInTheDocument()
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
    expect(section.getAllByText(brl(100_000))).toHaveLength(2)

    await user.click(section.getByRole('button', { name: 'Realizado' }))

    expect(
      section.getByRole('img', { name: 'Alocação realizada por Receita' }),
    ).toBeInTheDocument()
    expect(section.getAllByText(brl(40_000))).toHaveLength(2)
  })

  it('shows a neutral empty state when there is no data yet', async () => {
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    expect(
      screen.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toBeInTheDocument()
    expect(
      card('Saldo Atual Total').getByText(brl(0)),
    ).toBeInTheDocument()
  })
})
