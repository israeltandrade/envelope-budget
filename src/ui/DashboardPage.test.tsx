import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DashboardService } from '../application/dashboard-service'
import { PlanService } from '../application/plan-service'
import type { FinancialTransaction } from '../domain/balance-source'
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
import {
  installLayoutMock,
  restoreSectionPageMocks,
  setReducedMotion,
  setWindowHeight,
  type SectionLayoutMock,
} from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { DashboardPage } from './DashboardPage'
import {
  SECTION_PAGE_CLASS,
  SECTION_SCROLL_MARGIN_TOP,
} from './sectionNavigation'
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
      'Saldo atual total',
      'Folga vs. saldo mínimo',
      'Disponível dos envelopes',
      'Receitas previstas',
      'Envelopes previstos',
      'Balanço planejado',
      'Receitas realizadas',
      'Gastos realizados',
      'Balanço realizado',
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
    const totalBalanceCard = screen.getByTestId('card-Saldo atual total')
    expect(totalBalanceCard).toHaveClass('bg-slate-50')
  })

  it('offers a 3-line InfoHint on the title and a hint-only summary header', async () => {
    seed()
    const user = userEvent.setup()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // Tab-level InfoHint consolidates the view in three short lines
    // (same pattern as the other tabs).
    const dashboardHint = screen.getByRole('button', {
      name: 'Sobre o Dashboard',
    })
    await user.click(dashboardHint)
    expect(
      await screen.findByText(
        'Visão consolidada do período atual: saldo das fontes ativas, valores planejados e realizados no mesmo recorte.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'O balanço (planejado ou realizado) é a diferença entre receitas e envelopes/gastos.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Cada card traz a definição curta do próprio valor.'),
    ).toBeInTheDocument()

    // The section-level InfoHint is gone: the header keeps only the title
    // and the period hint; per-card definitions stay on the cards.
    expect(
      screen.queryByRole('button', {
        name: 'Sobre o Resumo financeiro',
      }),
    ).not.toBeInTheDocument()
    expect(screen.getByText(/Período:/)).toBeInTheDocument()
    expect(
      screen.queryByText(
        'Saldo Atual Total soma o saldo corrente das Fontes ativas.',
      ),
    ).not.toBeInTheDocument()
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
    expect(
      await screen.findByRole('heading', {
        level: 3,
        name: 'Previsto × Realizado',
      }),
    ).toBeInTheDocument()
  })

  it('shows Alertas prioritários section', async () => {
    seed()
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    expect(
      await screen.findByRole('heading', {
        level: 3,
        name: 'Alertas prioritários',
      }),
    ).toBeInTheDocument()
  })

  describe('Alertas prioritários', () => {
    function alertsSection() {
      const heading = screen.getByRole('heading', {
        name: 'Alertas prioritários',
      })
      return heading.closest('section')!
    }

    function alertsSummary() {
      return alertsSection().querySelector('summary')!
    }

    function seedEnvelopeOverages() {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 200_000,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
        makeEnvelope({ id: 'leisure', name: 'Lazer', plannedAmount: 10_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-market',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 60_000,
          date: '2026-12-06',
        }),
        makeTransaction({
          id: 'expense-leisure',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'leisure',
          amount: 35_000,
          date: '2026-12-07',
        }),
      ])
    }

    function seedSourceDeficits() {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 30_000,
          minimumBalance: 50_000,
        }),
        makeSource({
          id: 'banco',
          name: 'Banco',
          initialBalance: 10_000,
          minimumBalance: 25_000,
        }),
      ])
    }

    function seedMixedAlerts() {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 50_000,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
        makeEnvelope({ id: 'leisure', name: 'Lazer', plannedAmount: 10_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-market',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 60_000,
          date: '2026-12-06',
        }),
        makeTransaction({
          id: 'expense-leisure',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'leisure',
          amount: 35_000,
          date: '2026-12-07',
        }),
      ])
    }

    it('shows a neutral 0 alertas ativos badge and no summary hint when there are no alerts', async () => {
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const summary = alertsSummary()
      const badge = within(summary).getByText('0 alertas ativos')
      expect(badge).toHaveClass('bg-slate-100', 'text-slate-600')
      expect(summary.querySelector('p')).toBeNull()
      expect(
        within(alertsSection()).getByText(
          'Nenhum alerta: tudo dentro do plano.',
        ),
      ).toBeInTheDocument()
    })

    it('shows 1 alerta ativo in rose tone when there is a single alert', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 200_000,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-market',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 60_000,
          date: '2026-12-06',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const badge = within(alertsSummary()).getByText('1 alerta ativo')
      expect(badge).toHaveClass('bg-rose-50', 'text-rose-800')
    })

    it('shows plural N alertas ativos in rose tone when there are multiple alerts', async () => {
      seedEnvelopeOverages()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const badge = within(alertsSummary()).getByText('2 alertas ativos')
      expect(badge).toHaveClass('bg-rose-50', 'text-rose-800')
    })

    it('shows the summary hint with both categories separated by · and a trailing period', async () => {
      seedMixedAlerts()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      expect(
        within(alertsSummary()).getByText(
          '2 envelopes estourados · 1 fonte abaixo do mínimo.',
        ),
      ).toBeInTheDocument()
    })

    it('shows only the envelopes category in singular in the summary hint', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 200_000,
          minimumBalance: 0,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-market',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 60_000,
          date: '2026-12-06',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const hint = within(alertsSummary()).getByText('1 envelope estourado.')
      expect(hint).toBeInTheDocument()
      expect(hint.textContent).not.toMatch(/fonte/i)
    })

    it('shows only the sources category in plural in the summary hint', async () => {
      seedSourceDeficits()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const hint = within(alertsSummary()).getByText(
        '2 fontes abaixo do mínimo.',
      )
      expect(hint).toBeInTheDocument()
      expect(hint.textContent).not.toMatch(/envelope/i)
    })

    it('shows only the sources category in singular in the summary hint', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 30_000,
          minimumBalance: 50_000,
        }),
      ])
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const hint = within(alertsSummary()).getByText(
        '1 fonte abaixo do mínimo.',
      )
      expect(hint).toBeInTheDocument()
      expect(hint.textContent).not.toMatch(/envelope/i)
    })

    it('shows category titles with counts in rose-700', async () => {
      seedMixedAlerts()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const envelopesTitle = screen.getByRole('heading', {
        level: 4,
        name: 'Envelopes estourados (2)',
      })
      const sourcesTitle = screen.getByRole('heading', {
        level: 4,
        name: 'Fontes abaixo do mínimo (1)',
      })
      expect(envelopesTitle).toHaveClass('text-rose-700')
      expect(sourcesTitle).toHaveClass('text-rose-700')
    })

    it('renders alert tables with correct columns, figures and ordering', async () => {
      seedMixedAlerts()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const section = alertsSection()

      // Tabela de Envelopes estourados (first table)
      const tables = within(section).getAllByRole('table')
      expect(tables).toHaveLength(2)
      const envelopeTable = tables[0]!
      const envelopeHeaders = within(envelopeTable).getAllByRole('columnheader')
      expect(envelopeHeaders.map((h) => h.textContent)).toEqual([
        'Envelope',
        'Gasto',
        'Previsto',
        'Estouro',
      ])
      for (const header of envelopeHeaders) {
        expect(header).toHaveAttribute('scope', 'col')
        expect(header).toHaveClass(
          'text-xs',
          'font-semibold',
          'tracking-wide',
          'text-slate-500',
          'whitespace-nowrap',
        )
      }

      const envelopeRows = within(envelopeTable).getAllByRole('row')
      // header + 2 data rows
      expect(envelopeRows).toHaveLength(3)

      // Lazer (mais grave)
      const leisureRow = envelopeRows[1]!
      const leisureCells = within(leisureRow).getAllByRole('cell')
      expect(leisureCells).toHaveLength(4)
      expect(leisureCells[0]).toHaveTextContent('Lazer')
      expect(leisureCells[1]).toHaveTextContent(brl(35_000))
      expect(leisureCells[2]).toHaveTextContent(brl(10_000))
      expect(leisureCells[3]).toHaveTextContent(brl(25_000))
      expect(leisureCells[3]).toHaveClass(
        'text-rose-700',
        'font-semibold',
        'tabular-nums',
      )

      // Mercado (menos grave)
      const mercadoRow = envelopeRows[2]!
      const mercadoCells = within(mercadoRow).getAllByRole('cell')
      expect(mercadoCells).toHaveLength(4)
      expect(mercadoCells[0]).toHaveTextContent('Mercado')
      expect(mercadoCells[1]).toHaveTextContent(brl(60_000))
      expect(mercadoCells[2]).toHaveTextContent(brl(50_000))
      expect(mercadoCells[3]).toHaveTextContent(brl(10_000))
      expect(mercadoCells[3]).toHaveClass(
        'text-rose-700',
        'font-semibold',
        'tabular-nums',
      )

      // Tabela de Fontes abaixo do mínimo (second table)
      const sourceTable = tables[1]!
      const sourceHeaders = within(sourceTable).getAllByRole('columnheader')
      expect(sourceHeaders.map((h) => h.textContent)).toEqual([
        'Fonte',
        'Saldo atual',
        'Saldo mínimo',
        'Abaixo do mínimo',
      ])
      for (const header of sourceHeaders) {
        expect(header).toHaveAttribute('scope', 'col')
        expect(header).toHaveClass(
          'text-xs',
          'font-semibold',
          'tracking-wide',
          'text-slate-500',
          'whitespace-nowrap',
        )
      }

      const sourceRows = within(sourceTable).getAllByRole('row')
      expect(sourceRows).toHaveLength(2)

      // Carteira
      const carteiraRow = sourceRows[1]!
      const carteiraCells = within(carteiraRow).getAllByRole('cell')
      expect(carteiraCells).toHaveLength(4)
      expect(carteiraCells[0]).toHaveTextContent('Carteira')
      expect(carteiraCells[1]).toHaveTextContent(brl(5_000))
      expect(carteiraCells[2]).toHaveTextContent(brl(50_000))
      expect(carteiraCells[3]).toHaveTextContent(brl(45_000))
      expect(carteiraCells[3]).toHaveClass(
        'text-rose-700',
        'font-semibold',
        'tabular-nums',
      )

      // Layout compartilhado entre as duas mini-tabelas: layout fixo a
      // partir de sm, com as três colunas numéricas em igual largura,
      // enquanto o mobile mantém layout auto no contêiner overflow-x-auto.
      for (const table of [envelopeTable, sourceTable]) {
        expect(table).toHaveClass(
          'min-w-full',
          'text-sm',
          'sm:table-fixed',
          'sm:w-full',
        )
        const cols = table.querySelectorAll('colgroup col')
        expect(cols).toHaveLength(4)
        for (const col of Array.from(cols).slice(1)) {
          expect(col).toHaveClass('sm:w-40')
        }
      }

      // Sem bolinha decorativa, sem · no corpo das tabelas, sem rótulos repetidos ("gasto:", "saldo atual:", etc.)
      // O separador · vive apenas no hint do Disclosure (summary), não no corpo
      const envelopeTableText = envelopeTable.textContent ?? ''
      const sourceTableText = sourceTable.textContent ?? ''
      expect(envelopeTableText).not.toMatch(/ · /)
      expect(sourceTableText).not.toMatch(/ · /)
      expect(envelopeTableText).not.toContain('gasto:')
      expect(envelopeTableText).not.toContain('valor previsto:')
      expect(sourceTableText).not.toContain('saldo atual:')
      expect(sourceTableText).not.toContain('saldo mínimo:')

      // Contêineres de rolagem horizontal
      const scrollContainers = section.querySelectorAll('.overflow-x-auto')
      expect(scrollContainers.length).toBe(2)
    })

    it('keeps the negative sign only on a negative Saldo Atual and not on the deficit', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 50_000,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 100_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'expense-market',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 20_000,
          date: '2026-12-06',
        }),
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const section = alertsSection()

      // Only source deficits table exists (no envelope overages)
      const tables = within(section).getAllByRole('table')
      expect(tables).toHaveLength(1)
      const sourceTable = tables[0]!
      const sourceRows = within(sourceTable).getAllByRole('row')
      // header + 1 data row
      expect(sourceRows).toHaveLength(2)

      const carteiraRow = sourceRows[1]!
      const cells = within(carteiraRow).getAllByRole('cell')
      expect(cells).toHaveLength(4)

      // Saldo Atual shows negative sign
      expect(cells[1]).toHaveTextContent(brl(-20_000))

      // Déficit is positive (no negative sign)
      expect(cells[3]).toHaveTextContent(brl(70_000))
      expect(cells[3]!.textContent).not.toContain(`-${brl(70_000)}`)
      expect(cells[3]).toHaveClass(
        'text-rose-700',
        'font-semibold',
        'tabular-nums',
      )

      // Sem bolinha decorativa, sem · no corpo, sem rótulos repetidos
      const segmentText = section.textContent ?? ''
      expect(segmentText).not.toMatch(/ · /)
      expect(segmentText).not.toContain('saldo atual:')
      expect(segmentText).not.toContain('saldo mínimo:')
    })

    it('separates the two alert categories with a subtle top border only when both exist', async () => {
      seedMixedAlerts()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const envelopesTitle = screen.getByRole('heading', {
        level: 4,
        name: 'Envelopes estourados (2)',
      })
      const sourcesTitle = screen.getByRole('heading', {
        level: 4,
        name: 'Fontes abaixo do mínimo (1)',
      })

      expect(envelopesTitle.parentElement).not.toHaveClass('border-t')
      expect(sourcesTitle.parentElement).toHaveClass(
        'border-t',
        'border-slate-200',
        'pt-4',
      )
    })

    it('collapses each alert category independently from its title, keeping the count visible', async () => {
      seedMixedAlerts()
      const user = userEvent.setup()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const section = alertsSection()

      const envelopeToggle = within(section).getByRole('button', {
        name: 'Envelopes estourados (2)',
      })
      const sourceToggle = within(section).getByRole('button', {
        name: 'Fontes abaixo do mínimo (1)',
      })
      expect(envelopeToggle).toHaveAttribute('aria-expanded', 'true')
      expect(sourceToggle).toHaveAttribute('aria-expanded', 'true')

      await user.click(envelopeToggle)
      expect(envelopeToggle).toHaveAttribute('aria-expanded', 'false')
      expect(
        within(section).queryByRole('table', {
          name: 'Envelopes estourados',
        }),
      ).not.toBeInTheDocument()
      // Count stays visible and the sibling table remains open.
      expect(
        screen.getByRole('heading', {
          level: 4,
          name: 'Envelopes estourados (2)',
        }),
      ).toBeInTheDocument()
      expect(
        within(section).getByRole('table', {
          name: 'Fontes abaixo do mínimo',
        }),
      ).toBeInTheDocument()

      await user.click(sourceToggle)
      expect(sourceToggle).toHaveAttribute('aria-expanded', 'false')
      expect(
        within(section).queryByRole('table', {
          name: 'Fontes abaixo do mínimo',
        }),
      ).not.toBeInTheDocument()

      await user.click(envelopeToggle)
      expect(envelopeToggle).toHaveAttribute('aria-expanded', 'true')
      expect(
        within(section).getByRole('table', {
          name: 'Envelopes estourados',
        }),
      ).toBeInTheDocument()
    })

    it('remains collapsible through the Disclosure toggle', async () => {
      seedMixedAlerts()
      const user = userEvent.setup()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const details = alertsSection().querySelector('details')!
      const summary = alertsSummary()
      expect(details).toHaveAttribute('open')

      await user.click(within(summary).getByText('Ocultar'))
      expect(details).not.toHaveAttribute('open')

      await user.click(within(summary).getByText('Mostrar'))
      expect(details).toHaveAttribute('open')
    })
  })

  describe('Distribuição section', () => {
    it('shows a single Distribuição section replacing the two allocation sections', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      // Single Distribuição section exists
      expect(
        await screen.findByRole('heading', { level: 3, name: 'Distribuição' }),
      ).toBeInTheDocument()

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

    it('shows selector with Fontes de Saldo → Receitas → Envelopes, initial cut Fontes de Saldo', async () => {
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

      // Three buttons: Fontes de Saldo, Receitas, Envelopes
      const fontesBtn = within(selectorGroup).getByRole('button', {
        name: 'Fontes de saldo',
      })
      const receitasBtn = within(selectorGroup).getByRole('button', {
        name: 'Receitas',
      })
      const envelopesBtn = within(selectorGroup).getByRole('button', {
        name: 'Envelopes',
      })

      // Initial cut is Fontes de Saldo (aria-pressed)
      expect(fontesBtn).toHaveAttribute('aria-pressed', 'true')
      expect(receitasBtn).toHaveAttribute('aria-pressed', 'false')
      expect(envelopesBtn).toHaveAttribute('aria-pressed', 'false')
    })

    it('shows two-line description in hint with line break preserved for Fontes de Saldo', async () => {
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
        'Fontes de Saldo ativas: participação de cada uma no saldo positivo total.',
      )
      // The hint element has whitespace-pre-line for visual line break
      expect(hint.closest('p')).toHaveClass('whitespace-pre-line')
    })

    it('shows total in donut center and participation with 1 decimal for Fontes de Saldo', async () => {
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
      ])

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Donut with aria-label for Fontes de Saldo
      const donut = distSection.getByRole('img', {
        name: /Distribuição do Saldo Atual por Fonte de Saldo/,
      })
      expect(donut).toBeInTheDocument()

      // Total in center (inside the donut) = sum of positive balances
      // Carteira: 100_000 + 40_000 = 140_000, Banco: 50_000
      const donutCenter = within(donut)
      expect(donutCenter.getByText('Total')).toBeInTheDocument()
      expect(donutCenter.getByText(brl(190_000))).toBeInTheDocument()

      // Participation with 1 decimal (140,000 / 190,000 = 73,7%)
      expect(distSection.getByText('73,7%')).toBeInTheDocument()
    })

    describe('Fontes de Saldo cut', () => {
      it('shows donut only for positive balances, total = sum of positives', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'pos1',
            name: 'Positiva 1',
            initialBalance: 100_000,
            minimumBalance: 20_000,
          }),
          makeSource({
            id: 'pos2',
            name: 'Positiva 2',
            initialBalance: 50_000,
            minimumBalance: 10_000,
          }),
          makeSource({
            id: 'zero',
            name: 'Zerada',
            initialBalance: 0,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        // Donut total = 150_000 (sum of positives)
        const donut = distSection.getByRole('img', {
          name: /Distribuição do Saldo Atual por Fonte de Saldo/,
        })
        const donutCenter = within(donut)
        expect(donutCenter.getByText(brl(150_000))).toBeInTheDocument()

        // Only positive sources in the donut slices (2 items)
        const slices = distSection.getAllByRole('img')
        expect(slices).toHaveLength(1) // only the donut itself

        // List shows positive, zero and negative balances, ordered by currentBalance desc
        const listItems = distSection.getAllByRole('listitem')
        expect(listItems).toHaveLength(4)
        // Order: Positiva 1 (100k), Positiva 2 (50k), Zerada (0), Negativa (-30k)
        expect(listItems[0]).toHaveTextContent('Positiva 1')
        expect(listItems[1]).toHaveTextContent('Positiva 2')
        expect(listItems[2]).toHaveTextContent('Zerada')
        expect(listItems[3]).toHaveTextContent('Negativa')
      })

      it('shows zero-balance sources in list but not in donut', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'pos',
            name: 'Positiva',
            initialBalance: 100_000,
            minimumBalance: 20_000,
          }),
          makeSource({
            id: 'zero',
            name: 'Zerada',
            initialBalance: 0,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        expect(distSection.getByText('Zerada')).toBeInTheDocument()
        expect(distSection.getByText('Positiva')).toBeInTheDocument()
        expect(distSection.getByText('Negativa')).toBeInTheDocument()
        // Donut total remains the sum of positives only
        const donut = distSection.getByRole('img', {
          name: /Distribuição do Saldo Atual por Fonte de Saldo/,
        })
        expect(within(donut).getByText(brl(100_000))).toBeInTheDocument()
        expect(
          distSection.getByText(
            `Fora do gráfico: ${brl(30_000)} em saldo negativo.`,
          ),
        ).toBeInTheDocument()
      })

      it('shows participation with 1 decimal for positives, "—" for zero and negative', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'pos',
            name: 'Positiva',
            initialBalance: 100_000,
            minimumBalance: 20_000,
          }),
          makeSource({
            id: 'zero',
            name: 'Zerada',
            initialBalance: 0,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        // Positiva: 100_000 / 100_000 = 100,0%
        expect(distSection.getByText('100,0%')).toBeInTheDocument()
        // Zerada e Negativa mostram "—" para participação
        expect(distSection.getByText('Zerada')).toBeInTheDocument()
        const participations = distSection.getAllByText('—')
        expect(participations).toHaveLength(2)
      })

      it('shows markers with precedence: Saldo negativo > Abaixo do mínimo', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000, // distance = -40_000 (below minimum)
          }),
          makeSource({
            id: 'below',
            name: 'Abaixo do Mínimo',
            initialBalance: 5_000,
            minimumBalance: 20_000, // distance = -15_000 (below minimum)
          }),
          makeSource({
            id: 'ok',
            name: 'Ok',
            initialBalance: 50_000,
            minimumBalance: 20_000, // distance = 30_000 (above minimum)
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        // Negativa has "Saldo negativo" (precedence over "Abaixo do mínimo")
        const negativaItem = distSection.getByText('Negativa').closest('li')
        expect(
          within(negativaItem!).getByText('Saldo negativo'),
        ).toBeInTheDocument()
        expect(within(negativaItem!).getByText('Saldo negativo')).toHaveClass(
          'text-rose-600',
        )
        expect(
          within(negativaItem!).queryByText('Abaixo do mínimo'),
        ).not.toBeInTheDocument()

        // Abaixo do Mínimo has "Abaixo do mínimo" (positive balance but below minimum)
        const belowItem = distSection
          .getByText('Abaixo do Mínimo')
          .closest('li')
        expect(
          within(belowItem!).getByText('Abaixo do mínimo'),
        ).toBeInTheDocument()
        expect(within(belowItem!).getByText('Abaixo do mínimo')).toHaveClass(
          'text-rose-600',
        )

        // Ok has no marker
        const okItem = distSection.getByText('Ok').closest('li')
        expect(
          within(okItem!).queryByText('Saldo negativo'),
        ).not.toBeInTheDocument()
        expect(
          within(okItem!).queryByText('Abaixo do mínimo'),
        ).not.toBeInTheDocument()
      })

      it('shows exclusion line only when there are negative balances', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'neg1',
            name: 'Negativa 1',
            initialBalance: -30_000,
            minimumBalance: 10_000,
          }),
          makeSource({
            id: 'neg2',
            name: 'Negativa 2',
            initialBalance: -20_000,
            minimumBalance: 5_000,
          }),
          makeSource({
            id: 'pos',
            name: 'Positiva',
            initialBalance: 100_000,
            minimumBalance: 20_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        // Exclusion line: sum of absolute negatives = 50_000
        expect(
          distSection.getByText(
            `Fora do gráfico: ${brl(50_000)} em saldo negativo.`,
          ),
        ).toBeInTheDocument()
        expect(
          distSection.getByText(
            `Fora do gráfico: ${brl(50_000)} em saldo negativo.`,
          ),
        ).toHaveClass('text-slate-500')
      })

      it('centers the donut under the selector and starts the list after it, with exclusion line below the list', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'pos',
            name: 'Positiva',
            initialBalance: 100_000,
            minimumBalance: 20_000,
          }),
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000,
          }),
        ])

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        const donut = distSection.getByRole('img', {
          name: /Distribuição do Saldo Atual por Fonte de Saldo/,
        })
        const list = distSection.getByRole('list')
        const exclusion = distSection.getByText(
          `Fora do gráfico: ${brl(30_000)} em saldo negativo.`,
        )

        // Donut band and the list column share a two-column grid from sm
        const listColumn = list.parentElement!
        const gridContainer = listColumn.parentElement!
        expect(gridContainer).toHaveClass(
          'grid',
          'sm:grid-cols-[auto_minmax(0,1fr)]',
          'sm:gap-x-10',
        )
        expect(gridContainer).toContainElement(donut)
        expect(listColumn).not.toContainElement(donut)

        // Selector and donut stack in the first column, donut centered in it
        const selector = distSection.getByRole('group', {
          name: 'Recorte da distribuição',
        })
        const donutColumn = selector.parentElement!.parentElement!
        expect(gridContainer).toContainElement(donutColumn)
        expect(donutColumn).toHaveClass(
          'flex',
          'flex-col',
          'items-center',
          'sm:col-start-1',
          'sm:row-start-1',
        )
        expect(donutColumn).toContainElement(selector)
        expect(selector.parentElement).toHaveClass(
          'self-start',
          'sm:self-center',
        )

        // List sits in the second column, starting at the selector row
        expect(listColumn).toHaveClass(
          'sm:col-start-2',
          'sm:row-start-1',
          'sm:pt-1.5',
        )
        expect(
          selector.compareDocumentPosition(listColumn) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()

        // Exclusion line stays inside the list column, after the <ul>
        expect(listColumn).toContainElement(exclusion)
        expect(
          list.compareDocumentPosition(exclusion) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      })

      it('does not show exclusion line when no negative balances', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'pos1',
            name: 'Positiva 1',
            initialBalance: 100_000,
            minimumBalance: 20_000,
          }),
          makeSource({
            id: 'pos2',
            name: 'Positiva 2',
            initialBalance: 50_000,
            minimumBalance: 10_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        expect(
          distSection.queryByText(/Fora do gráfico/),
        ).not.toBeInTheDocument()
      })

      it('uses the same color for each Fontes slice and its list row', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'a',
            name: 'Alpha',
            initialBalance: 100_000,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'b',
            name: 'Beta',
            initialBalance: -50_000,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'c',
            name: 'Gamma',
            initialBalance: 50_000,
            minimumBalance: 0,
          }),
        ])

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        const donut = distSection.getByRole('img', {
          name: /Distribuição do Saldo Atual por Fonte de Saldo/,
        })
        const gradient = donut.style.background
        expect(gradient).toContain('conic-gradient(')

        const dotColor = (item: HTMLElement) => {
          const dot = item.querySelector('[aria-hidden="true"]') as HTMLElement
          return dot.style.backgroundColor
        }

        // Order desc: Alpha (+100k), Gamma (+50k), Beta (-50k)
        const listItems = distSection.getAllByRole('listitem')
        expect(listItems[0]).toHaveTextContent('Alpha')
        expect(listItems[1]).toHaveTextContent('Gamma')
        expect(listItems[2]).toHaveTextContent('Beta')

        const colorAlpha = dotColor(listItems[0]!)
        const colorGamma = dotColor(listItems[1]!)
        const colorBeta = dotColor(listItems[2]!)

        expect(gradient).toContain(colorAlpha)
        expect(gradient).toContain(colorGamma)
        expect(gradient).not.toContain(colorBeta)
        expect(colorAlpha).not.toBe(colorBeta)
        expect(colorGamma).not.toBe(colorBeta)
      })

      it('uses the vivid emerald, sky, amber, violet, cyan, orange palette without red or pink', async () => {
        sourceRepository.seed([
          makeSource({ id: 'a', name: 'Alpha', initialBalance: 100_000 }),
          makeSource({ id: 'b', name: 'Beta', initialBalance: 80_000 }),
          makeSource({ id: 'c', name: 'Gamma', initialBalance: 60_000 }),
          makeSource({ id: 'd', name: 'Delta', initialBalance: 40_000 }),
          makeSource({ id: 'e', name: 'Epsilon', initialBalance: 30_000 }),
          makeSource({ id: 'f', name: 'Zeta', initialBalance: 20_000 }),
        ])

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        const listItems = distSection.getAllByRole('listitem')
        const dotColor = (item: HTMLElement) =>
          (item.querySelector('[aria-hidden="true"]') as HTMLElement).style
            .backgroundColor

        expect(dotColor(listItems[0]!)).toBe('rgb(16, 185, 129)') // emerald-500
        expect(dotColor(listItems[1]!)).toBe('rgb(14, 165, 233)') // sky-500
        expect(dotColor(listItems[2]!)).toBe('rgb(245, 158, 11)') // amber-500
        expect(dotColor(listItems[3]!)).toBe('rgb(139, 92, 246)') // violet-500
        expect(dotColor(listItems[4]!)).toBe('rgb(6, 182, 212)') // cyan-500
        expect(dotColor(listItems[5]!)).toBe('rgb(249, 115, 22)') // orange-500
      })

      it('shows empty state when no active sources', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'carteira',
            name: 'Carteira',
            initialBalance: 0,
            minimumBalance: 0,
            isArchived: true, // Archived, so no active sources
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        expect(
          distSection.getByText('Nenhuma Fonte de Saldo ativa.'),
        ).toBeInTheDocument()
      })

      it('shows empty donut message when no positive balances but list remains', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'zero',
            name: 'Zerada',
            initialBalance: 0,
            minimumBalance: 10_000,
          }),
          makeSource({
            id: 'neg',
            name: 'Negativa',
            initialBalance: -30_000,
            minimumBalance: 10_000,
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

        render(<DashboardPage service={service} />)

        await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

        const distSection = within(
          await screen.findByRole('region', { name: 'Distribuição' }),
        )

        // Donut shows empty message
        expect(
          distSection.getByText(
            'Nenhuma Fonte de Saldo ativa tem saldo positivo.',
          ),
        ).toBeInTheDocument()
        // Non-positive sources stay in the list (zero with marker, negative with exclusion line)
        const listItems = distSection.getAllByRole('listitem')
        expect(listItems).toHaveLength(2)
        const zerada = distSection.getByText('Zerada').closest('li')
        expect(within(zerada!).getByText('Abaixo do mínimo')).toHaveClass(
          'text-rose-600',
        )
        expect(distSection.getByText('Negativa')).toBeInTheDocument()
        // Exclusion line shown
        expect(
          distSection.getByText(
            `Fora do gráfico: ${brl(30_000)} em saldo negativo.`,
          ),
        ).toBeInTheDocument()
      })

      it('orders sources by currentBalance desc then alphabetical pt-BR', async () => {
        sourceRepository.seed([
          makeSource({
            id: 'a',
            name: 'Alpha',
            initialBalance: 30_000,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'b',
            name: 'Beta',
            initialBalance: 50_000,
            minimumBalance: 0,
          }),
          makeSource({
            id: 'c',
            name: 'Gamma',
            initialBalance: 50_000,
            minimumBalance: 0,
          }), // tie with Beta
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

      it('list has max-h-[48rem] and overflow-y-auto', async () => {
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

    it('shows column header Item/Valor/Participação above the list when there are rows', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      const item = distSection.getByText('Item')
      const value = distSection.getByText('Valor')
      const participation = distSection.getByText('Participação')
      const list = distSection.getByRole('list')

      for (const header of [item, value, participation]) {
        expect(
          header.compareDocumentPosition(list) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }

      // Header and rows share the same spaced numeric columns
      const headerRow = item.parentElement!
      const firstRow = distSection.getAllByRole('listitem')[0]!
      expect(headerRow).toHaveClass(
        'grid-cols-[0.625rem_minmax(0,1fr)_auto]',
        'sm:grid-cols-[0.625rem_minmax(0,1fr)_auto_6rem]',
        'gap-x-4',
        'text-xs',
        'font-semibold',
        'tracking-wide',
        'text-slate-500',
      )
      for (const header of [item, value, participation]) {
        expect(header).toHaveClass('whitespace-nowrap')
      }
      expect(firstRow).toHaveClass(
        'grid-cols-[0.625rem_minmax(0,1fr)_auto]',
        'sm:grid-cols-[0.625rem_minmax(0,1fr)_auto_6rem]',
        'gap-x-4',
      )
      expect(value).toHaveClass('text-right')
      expect(participation).toHaveClass('text-right')

      // Tipografia de célula compartilhada com as tabelas de Alertas: nome
      // em font-medium text-slate-900; valor e participação com os mesmos
      // alinhamento, cor, peso e algarismos tabulares.
      const firstRowName = within(firstRow).getByText('Carteira')
      expect(firstRowName).toHaveClass('font-medium', 'text-slate-900')
      const firstRowValue = within(firstRow).getByText(brl(10_000))
      expect(firstRowValue).toHaveClass(
        'text-right',
        'tabular-nums',
        'text-slate-600',
        'whitespace-nowrap',
      )
      const firstRowParticipation = within(firstRow).getByText('100,0%')
      expect(firstRowParticipation).toHaveClass(
        'text-right',
        'tabular-nums',
        'text-slate-600',
        'whitespace-nowrap',
      )
    })

    it('paginates 10 items per page per cut and resets to page 1 when switching tabs', async () => {
      sourceRepository.seed(
        Array.from({ length: 12 }, (_, index) =>
          makeSource({
            id: `src-${index + 1}`,
            name: `Fonte ${String(index + 1).padStart(2, '0')}`,
            initialBalance: 10_000,
            minimumBalance: 0,
          }),
        ),
      )
      incomeRepository.seed(
        Array.from({ length: 12 }, (_, index) =>
          makeIncomeCategory({
            id: `inc-${index + 1}`,
            name: `Receita ${String(index + 1).padStart(2, '0')}`,
            plannedAmount: 10_000,
          }),
        ),
      )

      const user = userEvent.setup()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Page 1: 10 rows, summary counts all 12 items
      expect(distSection.getAllByRole('listitem')).toHaveLength(10)
      expect(distSection.getByText('Mostrando 1–10 de 12')).toBeInTheDocument()
      expect(distSection.getByText('Fonte 01')).toBeInTheDocument()
      expect(distSection.queryByText('Fonte 11')).not.toBeInTheDocument()

      // Next page shows the remaining 2 rows
      await user.click(
        distSection.getByRole('button', { name: 'Próxima página' }),
      )
      expect(distSection.getAllByRole('listitem')).toHaveLength(2)
      expect(distSection.getByText('Mostrando 11–12 de 12')).toBeInTheDocument()
      expect(distSection.getByText('Fonte 11')).toBeInTheDocument()
      expect(distSection.queryByText('Fonte 01')).not.toBeInTheDocument()

      // Previous page returns to page 1
      await user.click(
        distSection.getByRole('button', { name: 'Página anterior' }),
      )
      expect(distSection.getAllByRole('listitem')).toHaveLength(10)
      expect(distSection.getByText('Mostrando 1–10 de 12')).toBeInTheDocument()

      // Go to page 2 again, then switch tab: page resets to 1
      await user.click(
        distSection.getByRole('button', { name: 'Próxima página' }),
      )
      expect(distSection.getByText('Mostrando 11–12 de 12')).toBeInTheDocument()

      await user.click(distSection.getByRole('button', { name: 'Receitas' }))
      expect(distSection.getAllByRole('listitem')).toHaveLength(10)
      expect(distSection.getByText('Mostrando 1–10 de 12')).toBeInTheDocument()
      expect(distSection.getByText('Receita 01')).toBeInTheDocument()
    })

    it('summarizes the total in the donut aria-label and uses a neutral overflow color without repeating palette colors', async () => {
      sourceRepository.seed(
        Array.from({ length: 12 }, (_, index) =>
          makeSource({
            id: `src-${index + 1}`,
            name: `Fonte ${String(index + 1).padStart(2, '0')}`,
            initialBalance: 10_000 - index * 100,
            minimumBalance: 0,
          }),
        ),
      )

      const user = userEvent.setup()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )
      const donut = distSection.getByRole('img', {
        name: /Distribuição do Saldo Atual por Fonte de Saldo/,
      })
      expect(donut).toHaveAccessibleName(/— total R\$\s1\.134,00$/)

      const dotColor = (item: HTMLElement) =>
        (item.querySelector('[aria-hidden="true"]') as HTMLElement).style
          .backgroundColor
      const neutral = 'rgb(100, 116, 139)'

      const firstPage = distSection.getAllByRole('listitem')
      const firstPageColors = firstPage.map(dotColor)
      expect(new Set(firstPageColors).size).toBe(10)
      expect(firstPageColors).not.toContain(neutral)

      await user.click(
        distSection.getByRole('button', { name: 'Próxima página' }),
      )
      const secondPage = distSection.getAllByRole('listitem')
      expect(secondPage).toHaveLength(2)
      expect(secondPage.map(dotColor)).toEqual([neutral, neutral])
      expect(donut.style.background).toContain(neutral)
    })

    it('hides page navigation buttons when all items fit on a single page', async () => {
      sourceRepository.seed(
        Array.from({ length: 10 }, (_, index) =>
          makeSource({
            id: `src-${index + 1}`,
            name: `Fonte ${String(index + 1).padStart(2, '0')}`,
            initialBalance: 10_000,
            minimumBalance: 0,
          }),
        ),
      )

      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      expect(distSection.getAllByRole('listitem')).toHaveLength(10)
      expect(distSection.getByText('Mostrando 1–10 de 10')).toBeInTheDocument()
      expect(
        distSection.queryByRole('navigation', {
          name: 'Paginação da lista de Distribuição',
        }),
      ).not.toBeInTheDocument()
      expect(
        distSection.queryByRole('button', { name: 'Próxima página' }),
      ).not.toBeInTheDocument()
      expect(
        distSection.queryByRole('button', { name: 'Página 1' }),
      ).not.toBeInTheDocument()
    })

    it('shows two-line description in hint for Receitas cut', async () => {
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

      // Description updated for Receitas
      const distRegion = await screen.findByRole('region', {
        name: 'Distribuição',
      })
      const disclosure = distRegion.closest('details')
      const hint = within(disclosure!).getByText(
        /Como o total está distribuído entre os itens ativos/,
      )
      expect(hint.textContent).toContain(
        'Como o total está distribuído entre os itens ativos.',
      )
      expect(hint.textContent).toContain(
        'Receitas ativas: participação de cada Receita no total previsto.',
      )

      // Donut aria-label updated
      expect(
        distSection.getByRole('img', {
          name: /Distribuição do Valor Previsto por Receita/,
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

    it('shows two-line description in hint for Envelopes cut', async () => {
      seed()
      render(<DashboardPage service={service} />)

      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

      const distSection = within(
        await screen.findByRole('region', { name: 'Distribuição' }),
      )

      // Switch to Envelopes
      const envelopesBtn = distSection.getByRole('button', {
        name: 'Envelopes',
      })
      const user = userEvent.setup()
      await user.click(envelopesBtn)

      // Description updated for Envelopes
      const distRegion = await screen.findByRole('region', {
        name: 'Distribuição',
      })
      const disclosure = distRegion.closest('details')
      const hint = within(disclosure!).getByText(
        /Como o total está distribuído entre os itens ativos/,
      )
      expect(hint.textContent).toContain(
        'Como o total está distribuído entre os itens ativos.',
      )
      expect(hint.textContent).toContain(
        'Envelopes ativos: participação de cada Envelope no total previsto.',
      )

      // Donut aria-label updated
      expect(
        distSection.getByRole('img', {
          name: /Distribuição do Valor Previsto por Envelope/,
        }),
      ).toBeInTheDocument()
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

      // Switch to Envelopes
      const envelopesBtn = distSection.getByRole('button', {
        name: 'Envelopes',
      })
      const user = userEvent.setup()
      await user.click(envelopesBtn)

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

      const envelopesBtn = distSection.getByRole('button', {
        name: 'Envelopes',
      })
      const user = userEvent.setup()
      await user.click(envelopesBtn)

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

      // Switch to Envelopes
      const envelopesBtn = distSection.getByRole('button', {
        name: 'Envelopes',
      })
      const user = userEvent.setup()
      await user.click(envelopesBtn)

      // Estourou marker in rose-600
      const estourou = distSection.getByText('Estourou')
      expect(estourou).toBeInTheDocument()
      expect(estourou).toHaveClass('text-rose-600')

      // Slice color/value/participation unchanged - check in the list item
      const list = distSection.getByRole('list')
      expect(within(list).getByText(brl(50_000))).toBeInTheDocument()
      expect(distSection.getByText('100,0%')).toBeInTheDocument()
    })

    it('orders items by value descending then alphabetical pt-BR for Envelopes', async () => {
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

      // Switch to Envelopes
      const envelopesBtn = distSection.getByRole('button', {
        name: 'Envelopes',
      })
      const user = userEvent.setup()
      await user.click(envelopesBtn)

      // Order: Beta (50k), Gamma (50k, alphabetical), Alpha (30k)
      const listItems = distSection.getAllByRole('listitem')
      expect(listItems[0]).toHaveTextContent('Beta')
      expect(listItems[1]).toHaveTextContent('Gamma')
      expect(listItems[2]).toHaveTextContent('Alpha')
    })

    it('orders items by value descending then alphabetical pt-BR for Receitas', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      incomeRepository.seed([
        makeIncomeCategory({ id: 'a', name: 'Alpha', plannedAmount: 30_000 }),
        makeIncomeCategory({ id: 'b', name: 'Beta', plannedAmount: 50_000 }),
        makeIncomeCategory({ id: 'c', name: 'Gamma', plannedAmount: 50_000 }), // tie with Beta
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

      // Order: Beta (50k), Gamma (50k, alphabetical), Alpha (30k)
      const listItems = distSection.getAllByRole('listitem')
      expect(listItems[0]).toHaveTextContent('Beta')
      expect(listItems[1]).toHaveTextContent('Gamma')
      expect(listItems[2]).toHaveTextContent('Alpha')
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
    const overIndicator = await screen.findByText('Excedente')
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

    expect(scope.getByText('40,0%')).toHaveClass('text-slate-600')
    expect(scope.getByText('100,0%+')).toHaveClass('text-emerald-700')
    expect(scope.getByText('120,0%')).toHaveClass('text-rose-600')
    expect(scope.getByText('50,0%')).toHaveClass('text-slate-600')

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
    expect(scope.getByText('0,0%')).toHaveClass('text-slate-600')
  })

  it('shows a neutral empty state when there is no data yet', async () => {
    render(<DashboardPage service={service} />)

    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    // The alerts section exists (empty state is inside the section)
    expect(
      screen.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('card-Saldo atual total')).getByText(brl(0)),
    ).toBeInTheDocument()
  })

  describe('Paginação compacta (decisão #31)', () => {
    function seedManyIncomes(
      count: number,
      zeroCount = 0,
      extraTransactions: readonly FinancialTransaction[] = [],
    ) {
      sourceRepository.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 0,
          minimumBalance: 0,
        }),
      ])
      incomeRepository.seed([
        ...Array.from({ length: count }, (_, i) =>
          makeIncomeCategory({
            id: `inc-${i}`,
            name: `Receita ${String(i + 1).padStart(2, '0')}`,
            plannedAmount: 100_000,
          }),
        ),
        ...Array.from({ length: zeroCount }, (_, i) =>
          makeIncomeCategory({
            id: `zero-${i}`,
            name: `Zerada ${i + 1}`,
            plannedAmount: 100_000,
          }),
        ),
      ])
      transactionRepository.seed([
        ...Array.from({ length: count }, (_, i) =>
          makeTransaction({
            id: `inc-tx-${i}`,
            type: 'INCOME',
            sourceId: 'carteira',
            incomeCategoryId: `inc-${i}`,
            amount: 10_000,
            date: '2026-12-05',
          }),
        ),
        ...extraTransactions,
      ])
    }

    it('exibe cabeçalho por coluna com subtítulo e totalizador do conjunto geral', async () => {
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
          id: 'vendas',
          name: 'Vendas',
          plannedAmount: 50_000,
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 60_000 }),
      ])
      transactionRepository.seed([
        makeTransaction({
          id: 'salary-tx',
          type: 'INCOME',
          sourceId: 'carteira',
          incomeCategoryId: 'salary',
          amount: 40_000,
          date: '2026-12-05',
        }),
        makeTransaction({
          id: 'market-tx',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 20_000,
          date: '2026-12-06',
        }),
      ])

      const user = userEvent.setup()
      render(<DashboardPage service={service} />)

      const section = await screen.findByRole('region', {
        name: /Previsto × Realizado/,
      })
      const scope = within(section)

      // Subtítulos por coluna
      expect(
        scope.getByText('Planejado vs. realizado de cada receita no período.'),
      ).toBeInTheDocument()
      expect(
        scope.getByText(
          'Planejado vs. gasto efetivo de cada envelope no período.',
        ),
      ).toBeInTheDocument()

      // Totalizadores do conjunto geral (Vendas fica oculta pelo filtro, mas
      // entra no total previsto)
      expect(
        scope.getByText(`Previsto ${brl(150_000)} · Realizado ${brl(40_000)}`),
      ).toBeInTheDocument()
      expect(
        scope.getByText(`Previsto ${brl(60_000)} · Gasto ${brl(20_000)}`),
      ).toBeInTheDocument()

      // Divisor no desktop da coluna Envelopes
      const divider = Array.from(section.querySelectorAll('div')).find((div) =>
        div.className.includes('lg:border-l'),
      ) as HTMLElement | undefined
      expect(divider).toBeDefined()
      expect(divider!.className).toContain('lg:border-slate-200')
      expect(divider!.className).toContain('lg:pl-6')
      expect(
        within(divider!).queryByRole('heading', { name: 'Envelopes' }),
      ).toBeInTheDocument()

      // O totalizador não muda ao alternar o filtro
      await user.click(
        scope.getByRole('checkbox', { name: 'Ocultar sem realização' }),
      )
      expect(
        scope.getByText(`Previsto ${brl(150_000)} · Realizado ${brl(40_000)}`),
      ).toBeInTheDocument()
      expect(
        scope.getByText(`Previsto ${brl(60_000)} · Gasto ${brl(20_000)}`),
      ).toBeInTheDocument()
    })

    it('pagina as colunas em 10 itens por página, com estados independentes', async () => {
      seedManyIncomes(15, 0, [
        makeTransaction({
          id: 'market-tx',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 5_000,
          date: '2026-12-06',
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 10_000 }),
      ])

      render(<DashboardPage service={service} />)

      const section = await screen.findByRole('region', {
        name: /Previsto × Realizado/,
      })
      const scope = within(section)

      const lists = scope.getAllByRole('list')
      // Primeira lista (Receitas): 10 de 15 itens; segunda (Envelopes): 1
      expect(lists[0]!.querySelectorAll('li')).toHaveLength(10)
      expect(lists[1]!.querySelectorAll('li')).toHaveLength(1)
      expect(scope.getByText('Mostrando 1–10 de 15')).toBeInTheDocument()
      expect(scope.getByText('Mostrando 1–1 de 1')).toBeInTheDocument()

      const user = userEvent.setup()
      await user.click(scope.getByRole('button', { name: 'Página 2' }))
      expect(scope.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()
      // A coluna Envelopes mantém o próprio estado de página
      expect(scope.getByText('Mostrando 1–1 de 1')).toBeInTheDocument()
    })

    it('volta à página 1 ao alternar o filtro "Ocultar sem realização"', async () => {
      seedManyIncomes(15, 5)

      render(<DashboardPage service={service} />)

      const section = await screen.findByRole('region', {
        name: /Previsto × Realizado/,
      })
      const scope = within(section)

      // Filtro ON (padrão): 15 itens visíveis -> 2 páginas
      expect(scope.getByText('Mostrando 1–10 de 15')).toBeInTheDocument()
      const user = userEvent.setup()
      await user.click(scope.getByRole('button', { name: 'Página 2' }))
      expect(scope.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()

      // Filtro OFF: 20 itens visíveis; o remount volta à página 1
      await user.click(
        scope.getByRole('checkbox', { name: 'Ocultar sem realização' }),
      )
      expect(scope.getByText('Mostrando 1–10 de 20')).toBeInTheDocument()

      // Totalizador segue sendo o conjunto geral (20 itens)
      expect(
        scope.getByText(
          `Previsto ${brl(2_000_000)} · Realizado ${brl(150_000)}`,
        ),
      ).toBeInTheDocument()
    })

    it('os toggles das colunas Receitas e Envelopes têm estados independentes', async () => {
      seedManyIncomes(15, 0, [
        makeTransaction({
          id: 'market-tx',
          type: 'EXPENSE',
          sourceId: 'carteira',
          envelopeId: 'market',
          amount: 5_000,
          date: '2026-12-06',
        }),
      ])
      envelopeRepository.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 10_000 }),
      ])

      render(<DashboardPage service={service} />)

      const section = await screen.findByRole('region', {
        name: /Previsto × Realizado/,
      })
      const scope = within(section)
      const user = userEvent.setup()

      // Recolher Receitas: a lista some; Envelopes continua expandida
      await user.click(scope.getByRole('button', { name: 'Receitas' }))
      expect(document.getElementById('progress-receitas-list')).toHaveAttribute(
        'hidden',
      )
      expect(
        document.getElementById('progress-envelopes-list'),
      ).not.toHaveAttribute('hidden')
      // Totalizador de Receitas permanece visível com a coluna recolhida
      expect(
        scope.getByText(
          `Previsto ${brl(1_500_000)} · Realizado ${brl(150_000)}`,
        ),
      ).toBeVisible()

      // Recolher Envelopes: as duas colunas ficam recolhidas, independentes
      await user.click(scope.getByRole('button', { name: 'Envelopes' }))
      expect(
        document.getElementById('progress-envelopes-list'),
      ).toHaveAttribute('hidden')
      expect(document.getElementById('progress-receitas-list')).toHaveAttribute(
        'hidden',
      )
    })

    it('alternar o filtro "Ocultar sem realização" reabre os toggles e volta à página 1', async () => {
      seedManyIncomes(15, 5)

      render(<DashboardPage service={service} />)

      const section = await screen.findByRole('region', {
        name: /Previsto × Realizado/,
      })
      const scope = within(section)
      const user = userEvent.setup()

      // Filtro ON (padrão): 15 itens visíveis -> navega à página 2
      await user.click(scope.getByRole('button', { name: 'Página 2' }))
      expect(scope.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()

      // Recolher a coluna Receitas
      await user.click(scope.getByRole('button', { name: 'Receitas' }))
      expect(document.getElementById('progress-receitas-list')).toHaveAttribute(
        'hidden',
      )

      // Filtro OFF: remount por key -> 20 itens visíveis, página 1,
      // toggle reaberto
      await user.click(
        scope.getByRole('checkbox', { name: 'Ocultar sem realização' }),
      )
      expect(scope.getByText('Mostrando 1–10 de 20')).toBeInTheDocument()
      expect(scope.getByRole('button', { name: 'Receitas' })).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      expect(
        document.getElementById('progress-receitas-list'),
      ).not.toHaveAttribute('hidden')
    })

    it('pagina as subseções de Alertas prioritários, com estados independentes', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'abaixo-1',
          name: 'Reserva A',
          initialBalance: 0,
          minimumBalance: 20_000,
        }),
        makeSource({
          id: 'abaixo-2',
          name: 'Reserva B',
          initialBalance: 0,
          minimumBalance: 30_000,
        }),
      ])
      envelopeRepository.seed(
        Array.from({ length: 12 }, (_, i) =>
          makeEnvelope({
            id: `ov-${i}`,
            name: `Envelope ${i + 1}`,
            plannedAmount: 10_000,
          }),
        ),
      )
      transactionRepository.seed(
        Array.from({ length: 12 }, (_, i) =>
          makeTransaction({
            id: `ov-tx-${i}`,
            type: 'EXPENSE',
            sourceId: 'abaixo-1',
            envelopeId: `ov-${i}`,
            amount: 15_000,
            date: '2026-12-06',
          }),
        ),
      )

      render(<DashboardPage service={service} />)

      const alerts = await screen.findByRole('region', {
        name: /Alertas prioritários/,
      })
      const scope = within(alerts)

      // Tabela de estourados paginada: 10 linhas + cabeçalho
      const envelopesTable = scope.getByRole('table', {
        name: 'Envelopes estourados',
      })
      expect(within(envelopesTable).getAllByRole('row')).toHaveLength(11)
      expect(scope.getByText('Mostrando 1–10 de 12')).toBeInTheDocument()

      // Subseção de fontes: 2 linhas + cabeçalho, sem navegação
      const sourcesTable = scope.getByRole('table', {
        name: 'Fontes abaixo do mínimo',
      })
      expect(within(sourcesTable).getAllByRole('row')).toHaveLength(3)
      expect(scope.getByText('Mostrando 1–2 de 2')).toBeInTheDocument()

      const user = userEvent.setup()
      await user.click(scope.getByRole('button', { name: 'Página 2' }))
      expect(scope.getByText('Mostrando 11–12 de 12')).toBeInTheDocument()
      // A subseção de fontes mantém o próprio estado
      expect(scope.getByText('Mostrando 1–2 de 2')).toBeInTheDocument()
    })

    it('preserva a página ao recolher e reabrir uma subseção de Alertas', async () => {
      sourceRepository.seed([
        makeSource({
          id: 'abaixo-1',
          name: 'Reserva A',
          initialBalance: 0,
          minimumBalance: 20_000,
        }),
      ])
      envelopeRepository.seed(
        Array.from({ length: 12 }, (_, i) =>
          makeEnvelope({
            id: `ov-${i}`,
            name: `Envelope ${i + 1}`,
            plannedAmount: 10_000,
          }),
        ),
      )
      transactionRepository.seed(
        Array.from({ length: 12 }, (_, i) =>
          makeTransaction({
            id: `ov-tx-${i}`,
            type: 'EXPENSE',
            sourceId: 'abaixo-1',
            envelopeId: `ov-${i}`,
            amount: 15_000,
            date: '2026-12-06',
          }),
        ),
      )

      render(<DashboardPage service={service} />)

      const alerts = await screen.findByRole('region', {
        name: /Alertas prioritários/,
      })
      const scope = within(alerts)
      const user = userEvent.setup()

      await user.click(scope.getByRole('button', { name: 'Página 2' }))
      expect(scope.getByText('Mostrando 11–12 de 12')).toBeInTheDocument()

      // Recolher: a faixa some junto com a tabela (container fica hidden)
      const toggle = scope.getByRole('button', {
        name: 'Envelopes estourados (12)',
      })
      await user.click(toggle)
      expect(document.getElementById('alerts-envelopes-table')).toHaveAttribute(
        'hidden',
      )

      // Reabrir: volta à última página
      await user.click(toggle)
      expect(
        document.getElementById('alerts-envelopes-table'),
      ).not.toHaveAttribute('hidden')
      expect(scope.getByText('Mostrando 11–12 de 12')).toBeInTheDocument()
      expect(scope.getByRole('button', { name: 'Página 2' })).toHaveAttribute(
        'aria-current',
        'page',
      )
    })
  })

  describe('Seções do Dashboard (Decisão #32)', () => {
    let scrollIntoView: ReturnType<typeof vi.fn>
    let scrollTo: ReturnType<typeof vi.fn>

    beforeEach(() => {
      scrollIntoView = vi.fn()
      scrollTo = vi.fn()
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        writable: true,
        value: scrollIntoView,
      })
      Object.defineProperty(window, 'scrollTo', {
        configurable: true,
        writable: true,
        value: scrollTo,
      })
    })

    afterEach(restoreSectionPageMocks)

    it('renderiza um único SectionNavigator com as quatro seções, ícones inline e wrapper compartilhado', async () => {
      seed()
      render(<DashboardPage service={service} />)
      const heading = await screen.findByRole('heading', {
        level: 2,
        name: 'Dashboard',
      })

      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })
      expect(
        screen.getAllByRole('navigation', { name: /Seções/ }),
      ).toHaveLength(1)
      const links = within(nav).getAllByRole('link')
      expect(links.map((link) => link.textContent)).toEqual([
        'Resumo financeiro',
        'Previsto × Realizado',
        'Distribuição',
        'Alertas prioritários',
      ])
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        '#financial-summary',
        '#previsto-realizado',
        '#distribution',
        '#alerts',
      ])
      for (const link of links) {
        const icon = link.querySelector('svg')
        expect(icon).not.toBeNull()
        expect(icon).toHaveAttribute('aria-hidden', 'true')
        expect(icon).toHaveAttribute('focusable', 'false')
        expect(icon).toHaveAttribute('viewBox', '0 0 24 24')
        expect(icon).toHaveAttribute('fill', 'none')
        expect(icon).toHaveAttribute('stroke', 'currentColor')
        expect(icon).toHaveAttribute('stroke-width', '2')
      }

      const wrapper = heading.closest('.space-y-8')
      expect(wrapper).not.toBeNull()
      expect(wrapper).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
      expect(SECTION_PAGE_CLASS).toBe('space-y-8 pb-24 min-[1872px]:pb-0')
      const titleRow = heading.parentElement!
      expect(titleRow).toHaveClass('flex', 'items-center', 'gap-2')
      expect(
        within(titleRow).getByRole('button', { name: 'Sobre o Dashboard' }),
      ).toBeInTheDocument()
      expect(heading.closest('details')).toBeNull()

      for (const id of [
        'financial-summary',
        'previsto-realizado',
        'distribution',
        'alerts',
      ]) {
        const section = document.querySelector(
          `[data-section-id="${id}"]`,
        ) as HTMLElement
        expect(section).not.toBeNull()
        expect(section.style.scrollMarginTop).toBe(SECTION_SCROLL_MARGIN_TOP)
      }
    })

    it('mantém o wrapper de página em space-y-8 e adiciona uma camada aninhada space-y-10 entre os cartões de seção', async () => {
      seed()
      render(<DashboardPage service={service} />)
      const heading = await screen.findByRole('heading', {
        level: 2,
        name: 'Dashboard',
      })
      const outer = heading.closest('.space-y-8') as HTMLElement
      expect(outer).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
      const breathing = outer.querySelector('.space-y-10')
      expect(breathing).not.toBeNull()
      for (const id of [
        'financial-summary',
        'previsto-realizado',
        'distribution',
        'alerts',
      ]) {
        expect(
          breathing!.querySelector(`[data-section-id="${id}"]`),
        ).not.toBeNull()
      }
      expect(breathing!.contains(heading)).toBe(false)
    })

    it('primeiro item rola ao topo, abre o Disclosure fechado e não chama scrollIntoView', async () => {
      const user = userEvent.setup()
      render(<DashboardPage service={service} />)
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })
      const firstLink = within(nav).getByRole('link', {
        name: 'Resumo financeiro',
      })
      const details = document.querySelector(
        '[data-section-id="financial-summary"] details',
      ) as HTMLDetailsElement
      await user.click(details.querySelector('summary')!)
      expect(details).not.toHaveAttribute('open')

      await user.click(firstLink)

      expect(details).toHaveAttribute('open')
      expect(scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: 'smooth',
      })
      expect(scrollIntoView).not.toHaveBeenCalled()
      expect(window.location.hash).toBe('')
      expect(firstLink).toHaveAttribute('aria-current', 'location')
    })

    it('primeiro item respeita prefers-reduced-motion', async () => {
      setReducedMotion(true)
      const user = userEvent.setup()
      render(<DashboardPage service={service} />)
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })

      await user.click(
        within(nav).getByRole('link', { name: 'Resumo financeiro' }),
      )

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
      expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('demais itens abrem o Disclosure alvo e rolam com scrollIntoView até o título', async () => {
      const user = userEvent.setup()
      render(<DashboardPage service={service} />)
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })

      const cases = [
        ['Previsto × Realizado', 'previsto-realizado'],
        ['Distribuição', 'distribution'],
        ['Alertas prioritários', 'alerts'],
      ] as const

      for (const [label, id] of cases) {
        const details = document.querySelector(
          `[data-section-id="${id}"] details`,
        ) as HTMLDetailsElement
        await user.click(details.querySelector('summary')!)
        expect(details).not.toHaveAttribute('open')
        scrollIntoView.mockClear()

        await user.click(within(nav).getByRole('link', { name: label }))

        expect(details).toHaveAttribute('open')
        expect(scrollIntoView).toHaveBeenCalledWith({
          behavior: 'smooth',
          block: 'start',
        })
      }
    })

    it('mantém a seção ativa no cabeçalho (inclusive a 1ª no topo) e republica ao navegar', async () => {
      const user = userEvent.setup()
      const setActiveSection = vi.fn()
      render(
        <AppHeaderContext.Provider
          value={{
            headerOffset: 64,
            activeSection: null,
            setActiveSection,
          }}
        >
          <DashboardPage service={service} />
        </AppHeaderContext.Provider>,
      )
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })

      // A 1ª seção é publicada no topo absoluto.
      await waitFor(() => {
        expect(setActiveSection).toHaveBeenCalledWith({
          id: 'financial-summary',
          label: 'Resumo financeiro',
        })
      })

      await user.click(
        within(nav).getByRole('link', { name: 'Previsto × Realizado' }),
      )
      expect(setActiveSection).toHaveBeenCalledWith({
        id: 'previsto-realizado',
        label: 'Previsto × Realizado',
      })

      await user.click(
        within(nav).getByRole('link', { name: 'Resumo financeiro' }),
      )
      await waitFor(() => {
        expect(setActiveSection).toHaveBeenLastCalledWith({
          id: 'financial-summary',
          label: 'Resumo financeiro',
        })
      })
    })

    it('limpa o indicador contextual ao desmontar a aba', async () => {
      const user = userEvent.setup()
      const setActiveSection = vi.fn()
      const { unmount } = render(
        <AppHeaderContext.Provider
          value={{
            headerOffset: 64,
            activeSection: null,
            setActiveSection,
          }}
        >
          <DashboardPage service={service} />
        </AppHeaderContext.Provider>,
      )
      await screen.findByRole('heading', { level: 2, name: 'Dashboard' })
      const nav = screen.getByRole('navigation', {
        name: 'Seções do Dashboard',
      })

      await user.click(
        within(nav).getByRole('link', { name: 'Alertas prioritários' }),
      )
      expect(setActiveSection).toHaveBeenCalledWith({
        id: 'alerts',
        label: 'Alertas prioritários',
      })

      unmount()
      expect(setActiveSection).toHaveBeenLastCalledWith(null)
    })

    it('aplica a folga final dinâmica em Alertas prioritários e recalcula em resize', async () => {
      const layout: SectionLayoutMock = {
        lastSectionId: 'alerts',
        lastSectionTop: 500,
        naturalContentBottom: 700,
      }
      installLayoutMock(layout)
      setWindowHeight(800)
      render(
        <AppHeaderContext.Provider
          value={{
            headerOffset: 72,
            activeSection: null,
            setActiveSection: vi.fn(),
          }}
        >
          <main>
            <DashboardPage service={service} />
          </main>
        </AppHeaderContext.Provider>,
      )

      const alertsSection = (await waitFor(() => {
        const section = document.querySelector(
          '[data-section-id="alerts"]',
        ) as HTMLElement | null
        expect(section).not.toBeNull()
        return section
      })) as HTMLElement
      // Alvo = 72 + 24 = 96; rolagem necessária = 500 - 96 = 404; com
      // viewport 800 e conteúdo natural 700 faltam 404 + 800 - 700 = 504px.
      await waitFor(() => {
        expect(alertsSection.style.marginBottom).toBe('504px')
      })
      expect(alertsSection.style.minHeight).toBe('')
      expect(alertsSection.className).not.toContain('min-h')
      for (const id of [
        'financial-summary',
        'previsto-realizado',
        'distribution',
      ]) {
        expect(
          (document.querySelector(`[data-section-id="${id}"]`) as HTMLElement)
            .style.marginBottom,
        ).toBe('')
      }

      // Conteúdo cresce: faltam 404 + 800 - 1000 = 204px.
      layout.naturalContentBottom = 1000
      fireEvent(window, new Event('resize'))
      await waitFor(() => {
        expect(alertsSection.style.marginBottom).toBe('204px')
      })

      // Conteúdo natural já basta para rolar até o alvo: folga volta a 0.
      layout.naturalContentBottom = 3000
      fireEvent(window, new Event('resize'))
      await waitFor(() => {
        expect(alertsSection.style.marginBottom).toBe('')
      })
    })

    it('não renderiza índice de seções durante carregamento nem em erro', async () => {
      const pendingService = {
        getDashboard: vi.fn().mockReturnValue(new Promise(() => {})),
      } as unknown as DashboardService
      const { unmount } = render(<DashboardPage service={pendingService} />)
      expect(screen.getByText('Carregando…')).toBeInTheDocument()
      expect(
        screen.queryByRole('navigation', { name: 'Seções do Dashboard' }),
      ).not.toBeInTheDocument()
      unmount()

      const failingService = {
        getDashboard: vi
          .fn()
          .mockRejectedValue(new Error('Falha ao carregar o Dashboard')),
      } as unknown as DashboardService
      render(<DashboardPage service={failingService} />)
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Falha ao carregar o Dashboard',
      )
      expect(
        screen.queryByRole('navigation', { name: 'Seções do Dashboard' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Dashboard' }),
      ).not.toBeInTheDocument()
    })
  })
})

describe('Dashboard no tema escuro (#180) — contrato de classes', () => {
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

  function seedDarkScenario() {
    sourceRepository.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 200_000,
      }),
      makeSource({
        id: 'neg',
        name: 'Negativa',
        initialBalance: -10_000,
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

  it('centro do donut em superfície escura com rótulo e total legíveis', async () => {
    seedDarkScenario()
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const distSection = within(
      screen.getByRole('region', { name: 'Distribuição' }),
    )
    const donut = distSection.getByRole('img', {
      name: /Distribuição do Saldo Atual por Fonte de Saldo/,
    })
    const totalLabel = within(donut).getByText('Total')
    const center = totalLabel.parentElement!
    expect(center).toHaveClass('bg-white', 'dark:bg-[#1E293B]')
    expect(totalLabel).toHaveClass('text-slate-500', 'dark:text-[#94A3B8]')
    expect(within(donut).getByText(brl(80_000))).toHaveClass(
      'text-slate-900',
      'dark:text-[#F8FAFC]',
    )
  })

  it('preserva a paleta fixa dos dados no gráfico (sem override no escuro)', async () => {
    seedDarkScenario()
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const distSection = within(
      screen.getByRole('region', { name: 'Distribuição' }),
    )
    const items = distSection.getAllByRole('listitem')
    const swatch = items[0]!.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(swatch.style.backgroundColor).toBe('rgb(16, 185, 129)') // emerald-500
    expect(swatch.className).not.toMatch(/dark:/)
    const donut = distSection.getByRole('img', {
      name: /Distribuição do Saldo Atual por Fonte de Saldo/,
    })
    expect(donut.style.background).not.toContain('rgb(244, 63, 94)')
    expect(donut.style.background).not.toContain('rgb(251, 113, 133)')
  })

  it('marcadores de estado (Saldo negativo / Abaixo do mínimo) em rose legível no escuro', async () => {
    seedDarkScenario()
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const distSection = within(
      screen.getByRole('region', { name: 'Distribuição' }),
    )
    const negativa = distSection.getByText('Negativa').closest('li')!
    const negativo = within(negativa).getByText('Saldo negativo')
    expect(negativo).toHaveClass('text-rose-600', 'dark:text-[#FB7185]')

    const carteira = distSection.getByText('Carteira').closest('li')!
    const abaixo = within(carteira).getByText('Abaixo do mínimo')
    expect(abaixo).toHaveClass('text-rose-600', 'dark:text-[#FB7185]')
  })

  it('mini-tabelas de alertas: divisores #334155, cabeçalho slate suave e sinal rose #FB7185', async () => {
    seedDarkScenario()
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const alerts = within(
      screen
        .getByRole('heading', { name: 'Alertas prioritários' })
        .closest('section')!,
    )
    const tables = alerts.getAllByRole('table')
    expect(tables).toHaveLength(2)

    for (const table of tables) {
      const body = table.querySelector('tbody')!
      expect(body).toHaveClass('divide-slate-100', 'dark:divide-[#334155]')
      const header = table.querySelector('th')!
      expect(header).toHaveClass('text-slate-500', 'dark:text-[#94A3B8]')
      const alertCell = table.querySelector('td.text-rose-700')!
      expect(alertCell).toHaveClass(
        'text-rose-700',
        'dark:text-[#FB7185]',
        'tabular-nums',
      )
    }
  })

  it('cartões de resumo, barra de progresso e filtro do Previsto × Realizado coerentes no escuro', async () => {
    seedDarkScenario()
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const card = screen.getByTestId('card-Saldo atual total')
    expect(card).toHaveClass('dark:bg-[#1E293B]')

    const section = within(
      screen.getByRole('region', { name: /Previsto × Realizado/ }),
    )
    const checkbox = section.getByRole('checkbox', {
      name: 'Ocultar sem realização',
    })
    expect(checkbox).toHaveClass(
      'dark:border-[#334155]',
      'dark:text-[#34D399]',
      'dark:focus:ring-[#34D399]',
    )

    const progressBars = section.getAllByRole('progressbar')
    expect(progressBars.length).toBeGreaterThan(0)
    for (const progress of progressBars) {
      expect(progress).toHaveClass('bg-slate-200', 'dark:bg-[#334155]')
    }
    expect(section.getByText('120,0%')).toHaveClass(
      'text-rose-600',
      'dark:text-[#FB7185]',
    )
  })

  it('estados vazios do Dashboard permanecem legíveis no escuro', async () => {
    render(<DashboardPage service={service} />)
    await screen.findByRole('heading', { level: 2, name: 'Dashboard' })

    const alerts = within(
      screen
        .getByRole('heading', { name: 'Alertas prioritários' })
        .closest('section')!,
    )
    expect(
      alerts.getByText('Nenhum alerta: tudo dentro do plano.'),
    ).toHaveClass('text-slate-500', 'dark:text-[#94A3B8]')

    const progress = within(
      screen.getByRole('region', { name: /Previsto × Realizado/ }),
    )
    expect(
      progress.getAllByText('Nenhuma Receita ativa neste período.')[0],
    ).toHaveClass('text-slate-600', 'dark:text-[#E2E8F0]')

    const dist = within(screen.getByRole('region', { name: 'Distribuição' }))
    expect(dist.getByText('Nenhuma Fonte de Saldo ativa.')).toHaveClass(
      'text-slate-500',
      'dark:text-[#94A3B8]',
    )
  })
})
