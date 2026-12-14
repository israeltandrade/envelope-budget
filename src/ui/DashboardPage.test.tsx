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

  it('shows the financial summary as a collapsible section', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' }),
    ).toBeInTheDocument()

    // The financial summary is now in a collapsible section.
    expect(
      screen.getByRole('heading', { name: 'Resumo financeiro' }),
    ).toBeInTheDocument()

    // It starts expanded by default, showing the cards.
    expect(
      card('Saldo Atual Total').getByText(brl(30_000 + 40_000 - 60_000)),
    ).toBeInTheDocument()
    expect(
      card('Folga vs. Saldo Mínimo').getByText(
        brl(30_000 + 40_000 - 60_000 - 50_000),
      ),
    ).toBeInTheDocument()
  })

  it('collapses and expands the financial summary section', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    // Section starts expanded.
    await screen.findByRole('heading', { name: 'Resumo financeiro' })

    // The toggle button shows "Ocultar" when expanded (or "Mostrar" when collapsed).
    // Find the toggle button - it appears in all open Disclosure sections.
    // Use a more specific selector for the financial summary toggle.
    const details = screen.getByRole('heading', { name: 'Resumo financeiro' }).closest('details')
    expect(details).toHaveAttribute('open')

    // Click to collapse
    await user.click(details!.querySelector('summary')!)

    // After clicking, the section should be collapsed
    expect(details).not.toHaveAttribute('open')

    // Click to expand again
    await user.click(details!.querySelector('summary')!)

    expect(details).toHaveAttribute('open')
  })

  it('shows Previsto × Realizado section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // Previsto × Realizado section header
    expect(
      await screen.findByText('Previsto × Realizado'),
    ).toBeInTheDocument()
  })

  it('shows Alocação dos Envelopes section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // The section is rendered with Disclosure.
    // Use a more specific selector for the chart title.
    const elements = await screen.findAllByRole('heading', {
      name: 'Alocação dos Envelopes',
    })
    expect(elements.length).toBeGreaterThan(0)
  })

  it('shows Alocação das Receitas section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // The section is rendered with Disclosure.
    // Use a more specific selector for the chart title.
    const elements = await screen.findAllByRole('heading', {
      name: 'Alocação das Receitas',
    })
    expect(elements.length).toBeGreaterThan(0)
  })

  it('shows Alertas prioritários section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    expect(
      await screen.findByText('Alertas prioritários'),
    ).toBeInTheDocument()
  })

  it('shows income over planned in emerald green, not red', async () => {
    // Seed with over-planned income
    sourceRepository.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ])
    incomeRepository.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 50_000, // Lower than realized
      }),
    ])
    transactionRepository.seed([
      makeTransaction({
        id: 'income-over',
        type: 'INCOME',
        sourceId: 'carteira',
        incomeCategoryId: 'salary',
        amount: 100_000, // More than planned
        date: '2026-12-05',
      }),
    ])

    render(<DashboardPage service={service} />)

    // Wait for the over-planned indicator to show emerald text
    const overIndicator = await screen.findByText('(acima do previsto)')
    expect(overIndicator).toHaveClass('text-emerald-700')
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

    // The alerts section exists (empty state is inside the section)
    expect(
      screen.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toBeInTheDocument()
    expect(card('Saldo Atual Total').getByText(brl(0))).toBeInTheDocument()
  })
})