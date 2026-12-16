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

  it('shows the financial summary as a 3x3 card grid with period in header', async () => {
    seed()
    render(<DashboardPage service={service} />)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' }),
    ).toBeInTheDocument()

    // Disclosure with id="financial-summary" and defaultOpen
    expect(
      screen.getByRole('heading', { name: 'Resumo financeiro' }),
    ).toBeInTheDocument()

    // Verifica que o section está aberto (defaultOpen)
    const details = screen
      .getByRole('heading', { name: 'Resumo financeiro' })
      .closest('details')
    expect(details).toHaveAttribute('open')

    // Período no header (hint do Disclosure)
    expect(screen.getByText(/Período:/)).toBeInTheDocument()
    expect(screen.getByText(/dezembro de 2026/i)).toBeInTheDocument()

    // Grid 3x3 com 9 cartões
    const section = await screen.findByRole('region', {
      name: 'Resumo financeiro',
    })

    // 9 cartões no grid
    const cards = await within(section).findAllByRole('article')
    expect(cards).toHaveLength(9)

    // Verifica os 9 labels dos cartões na ordem (dt é um term, não heading)
    const expectedLabels = [
      'Saldo Atual Total',
      'Folga vs. Saldo Mínimo',
      'Disponível dos Envelopes',
      'Receitas previstas',
      'Envelopes previstos',
      'Balanço Planejado',
      'Receitas realizadas',
      'Gastos realizados',
      'Balanço Realizado',
    ]

    expectedLabels.forEach((label) => {
      expect(screen.getByTestId(`card-${label}`)).toBeInTheDocument()
    })

    // Verifica cores de fundo específicas
    const realizedIncomeCard = screen.getByTestId('card-Receitas realizadas')
    expect(realizedIncomeCard).toHaveClass('bg-emerald-50')

    const spentCard = screen.getByTestId('card-Gastos realizados')
    expect(spentCard).toHaveClass('bg-rose-50')

    // Outros cards têm fundo cinza
    const totalBalanceCard = screen.getByTestId('card-Saldo Atual Total')
    expect(totalBalanceCard).toHaveClass('bg-slate-50')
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
    const details = screen
      .getByRole('heading', { name: 'Resumo financeiro' })
      .closest('details')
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
    expect(await screen.findByText('Previsto × Realizado')).toBeInTheDocument()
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

    expect(await screen.findByText('Alertas prioritários')).toBeInTheDocument()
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

  it('formats Previsto × Realizado percentages, applies the unified scale and respects the hide filter', async () => {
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
        plannedAmount: 100_000,
      }),
      makeIncomeCategory({
        id: 'zero',
        name: 'Zerada',
        plannedAmount: 50_000,
      }),
      makeIncomeCategory({
        id: 'extra',
        name: 'Extra',
        plannedAmount: 0,
      }),
    ])
    envelopeRepository.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      makeEnvelope({ id: 'leisure', name: 'Lazer', plannedAmount: 10_000 }),
    ])
    transactionRepository.seed([
      makeTransaction({
        id: 't1',
        type: 'INCOME',
        sourceId: 'carteira',
        incomeCategoryId: 'salary',
        amount: 40_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 't2',
        type: 'INCOME',
        sourceId: 'carteira',
        incomeCategoryId: 'extra',
        amount: 5_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 't3',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'market',
        amount: 60_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        id: 't4',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'leisure',
        amount: 5_000,
        date: '2026-12-06',
      }),
    ])

    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    const section = await screen.findByRole('region', {
      name: /Previsto × Realizado/,
    })
    const scope = within(section)

    // Default: "Ocultar sem realização" hides the zero-realized income.
    expect(scope.queryByText('Zerada')).not.toBeInTheDocument()

    expect(scope.getByText('40,0%')).toHaveClass('text-sky-500')
    expect(scope.getByText('100,0%+')).toHaveClass('text-emerald-700')
    expect(scope.getByText('120,0%')).toHaveClass('text-rose-600')
    expect(scope.getByText('50,0%')).toHaveClass('text-amber-500')

    const overPct = scope.getByText('120,0%')
    const overFill = overPct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(overFill).toHaveClass('bg-rose-600')
    expect(overFill).toHaveStyle({ width: '100%' })

    await user.click(
      scope.getByRole('checkbox', { name: 'Ocultar sem realização' }),
    )
    expect(scope.getByText('Zerada')).toBeInTheDocument()
    expect(scope.getByText('0,0%')).toHaveClass('text-sky-500')
  })

  it('shows a neutral empty state when there is no data yet', async () => {
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // The alerts section exists (empty state is inside the section)
    expect(
      screen.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('card-Saldo Atual Total')).getByText(brl(0)),
    ).toBeInTheDocument()
  })
})
