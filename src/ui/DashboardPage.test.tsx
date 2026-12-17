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

  it('shows Alertas prioritários section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    expect(await screen.findByText('Alertas prioritários')).toBeInTheDocument()
  })

  describe('Distribuição section', () => {
    it('shows a single Distribuição section replacing the two allocation sections', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      // Single Distribuição section exists
      expect(await screen.findByText('Distribuição')).toBeInTheDocument()

      // Old allocation sections are gone
      expect(
        screen.queryByText('Alocação dos Envelopes'),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText('Alocação das Receitas'),
      ).not.toBeInTheDocument()

      // No duplicate title inside (no card/section with its own title)
      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )
      expect(
        distSection.queryByRole('heading', { name: 'Distribuição' }),
      ).not.toBeInTheDocument()
      expect(
        distSection.queryByRole('heading', { name: 'Alocação' }),
      ).not.toBeInTheDocument()
    })

    it('shows selector with Receitas → Envelopes, initial cut Envelopes', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Selector group with aria-label
      const selectorGroup = distSection.getByRole('group', {
        name: 'Recorte da distribuição',
      })
      expect(selectorGroup).toBeInTheDocument()

      // Two buttons: Receitas and Envelopes (use within for the group)
      const receitasBtn = within(selectorGroup).getByRole('button', {
        name: 'Receitas',
      })
      const envelopesBtn = within(selectorGroup).getByRole('button', {
        name: 'Envelopes',
      })

      // Initial cut is Envelopes (aria-pressed)
      expect(envelopesBtn).toHaveAttribute('aria-pressed', 'true')
      expect(receitasBtn).toHaveAttribute('aria-pressed', 'false')
    })

    it('shows two-line description in hint with line break preserved', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      // Hint is in the Disclosure summary, not the content section
      const disclosure = screen
        .getByRole('region', { name: 'Distribuição' })
        .closest('details')
      const hint = within(disclosure!).getByText(
        /Como o total está distribuído entre os itens ativos/,
      )
      expect(hint).toBeInTheDocument()
      // whitespace-pre-line preserves newline visually; textContent normalizes to space
      // Verify both lines are present in the hint
      expect(hint.textContent).toContain(
        'Como o total está distribuído entre os itens ativos.',
      )
      expect(hint.textContent).toContain(
        'Envelopes ativos: participação de cada Envelope no total previsto.',
      )
      // The hint element has whitespace-pre-line for visual line break
      expect(hint.closest('p')).toHaveClass('whitespace-pre-line')
    })

    it('shows total in donut center and participation with 1 decimal', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Donut with aria-label for Envelopes
      const donut = distSection.getByRole('img', {
        name: 'Distribuição do Valor Previsto por Envelope',
      })
      expect(donut).toBeInTheDocument()

      // Total in center (inside the donut)
      const donutCenter = within(donut)
      expect(donutCenter.getByText('Total')).toBeInTheDocument()
      expect(donutCenter.getByText(brl(50_000))).toBeInTheDocument()

      // Participation with 1 decimal (50,000 / 50,000 = 100,0%)
      expect(distSection.getByText('100,0%')).toBeInTheDocument()
    })

    it('hides zero-value items and shows distinct empty states', async () => {
      // Only one envelope with planned > 0, one with 0
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
        makeEnvelope({ id: 'zero', name: 'Zerado', plannedAmount: 0 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 10_000,
          date: '2026-12-05',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Zero-value envelope is hidden
      expect(distSection.queryByText('Zerado')).not.toBeInTheDocument()
      // Only Mercado shows
      expect(distSection.getByText('Mercado')).toBeInTheDocument()
    })

    it('shows empty state when no active envelopes', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      // No envelopes at all

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      expect(
        distSection.getByText('Nenhum Envelope ativo neste período.'),
      ).toBeInTheDocument()
    })

    it('shows empty state when all active envelopes have zero planned', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'zero1', name: 'Zerado 1', plannedAmount: 0 }),
        makeEnvelope({ id: 'zero2', name: 'Zerado 2', plannedAmount: 0 }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      expect(
        distSection.getByText(
          'Nenhum Envelope ativo tem Valor Previsto neste período.',
        ),
      ).toBeInTheDocument()
    })

    it('shows Estourou marker for envelopes over budget', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-over',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 60_000, // Over planned
          date: '2026-12-05',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Estourou marker in rose-600
      const estourou = distSection.getByText('Estourou')
      expect(estourou).toBeInTheDocument()
      expect(estourou).toHaveClass('text-rose-600')

      // Slice color/value/participation unchanged - check in the list item
      const list = distSection.getByRole('list')
      expect(within(list).getByText(brl(50_000))).toBeInTheDocument()
      expect(distSection.getByText('100,0%')).toBeInTheDocument()
    })

    it('orders items by value descending then alphabetical pt-BR', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'a', name: 'Alpha', plannedAmount: 30_000 }),
        makeEnvelope({ id: 'b', name: 'Beta', plannedAmount: 50_000 }),
        makeEnvelope({ id: 'c', name: 'Gamma', plannedAmount: 50_000 }), // tie with Beta
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Order: Beta (50k), Gamma (50k, alphabetical), Alpha (30k)
      const listItems = distSection.getAllByRole('listitem')
      expect(listItems[0]).toHaveTextContent('Beta')
      expect(listItems[1]).toHaveTextContent('Gamma')
      expect(listItems[2]).toHaveTextContent('Alpha')
    })

    it('switches to Receitas cut and shows correct description', async () => {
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
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Switch to Receitas
      const receitasBtn = distSection.getByRole('button', { name: 'Receitas' })
      const user = userEvent.setup()
      await user.click(receitasBtn)

      // aria-pressed updated
      expect(receitasBtn).toHaveAttribute('aria-pressed', 'true')
      expect(
        distSection.getByRole('button', { name: 'Envelopes' }),
      ).toHaveAttribute('aria-pressed', 'false')

      // Description updated for Receitas (hint is in Disclosure summary)
      const distRegion = await screen.findByRole('region', {
        name: 'Distribuição',
      })
      const disclosure = distRegion.closest('details')
      const hint = within(disclosure!).getByText(
        /Como o total está distribuído entre os itens ativos/,
      )
      // whitespace-pre-line preserves newline visually; textContent normalizes to space
      expect(hint.textContent).toContain(
        'Como o total está distribuído entre os itens ativos.',
      )
      expect(hint.textContent).toContain(
        'Receitas ativas: participação de cada Receita no total previsto.',
      )

      // Donut aria-label updated
      expect(
        distSection.getByRole('img', {
          name: 'Distribuição do Valor Previsto por Receita',
        }),
      ).toBeInTheDocument()
    })

    it('shows empty states for Receitas cut', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      // No incomes

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Switch to Receitas
      const receitasBtn = distSection.getByRole('button', { name: 'Receitas' })
      const user = userEvent.setup()
      await user.click(receitasBtn)

      expect(
        distSection.getByText('Nenhuma Receita ativa neste período.'),
      ).toBeInTheDocument()
    })

    it('shows empty state when all active receitas have zero planned', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      incomeRepository.seed([
        makeIncomeCategory({ id: 'zero1', name: 'Zerada 1', plannedAmount: 0 }),
        makeIncomeCategory({ id: 'zero2', name: 'Zerada 2', plannedAmount: 0 }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      const receitasBtn = distSection.getByRole('button', { name: 'Receitas' })
      const user = userEvent.setup()
      await user.click(receitasBtn)

      expect(
        distSection.getByText(
          'Nenhuma Receita ativa tem Valor Previsto neste período.',
        ),
      ).toBeInTheDocument()
    })

    it('does not show Estourou marker for Receitas', async () => {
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
          plannedAmount: 50_000,
        }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'income-over',
          type: 'INCOME',
          sourceId: 'carteira',
          incomeCategoryId: 'salary',
          amount: 100_000, // Over planned
          date: '2026-12-05',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      const receitasBtn = distSection.getByRole('button', { name: 'Receitas' })
      const user = userEvent.setup()
      await user.click(receitasBtn)

      // No Estourou marker for Receitas
      expect(distSection.queryByText('Estourou')).not.toBeInTheDocument()
      expect(
        distSection.queryByText('Acima do previsto'),
      ).not.toBeInTheDocument()
    })

    it('list has max-h-[48rem] and overflow-y-auto', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      const list = distSection.getByRole('list')
      expect(list).toHaveClass('max-h-[48rem]')
      expect(list).toHaveClass('overflow-y-auto')
    })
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

  it('discriminates Receitas in the Previsto × Realizado chart', async () => {
    seed()
    render(<DashboardPage service={service} />)

    expect(
      await screen.findByText(`${brl(40_000)} de ${brl(100_000)}`),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Salário').length).toBeGreaterThan(0)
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
