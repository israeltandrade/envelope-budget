import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FinancialSummarySection } from './FinancialSummarySection'
import type { DashboardSummary } from '../core/dashboard'
import { formatBRL } from '../domain/money'

const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

function makeSummary(
  overrides: Partial<DashboardSummary> = {},
): DashboardSummary {
  return {
    period: '2026-12',
    totalCurrentBalance: 230_000,
    totalFolga: 180_000,
    totalRealizedIncome: 200_000,
    totalPlannedIncome: 500_000,
    totalAvailableEnvelopes: 200_000,
    totalPlannedEnvelopes: 300_000,
    plannedBalance: 200_000,
    totalSpentEnvelopes: 100_000,
    realizedBalance: 100_000,
    envelopes: [],
    incomes: [],
    envelopeOverages: [],
    sourceDeficits: [],
    sources: [],
    ...overrides,
  }
}

describe('FinancialSummarySection', () => {
  const specs = [
    {
      key: 'plannedIncome',
      label: 'Receitas previstas',
      value: (s: DashboardSummary) => s.totalPlannedIncome,
      toneClass: () => 'text-emerald-600',
      bgClass: 'bg-emerald-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'realizedIncome',
      label: 'Receitas realizadas',
      value: (s: DashboardSummary) => s.totalRealizedIncome,
      toneClass: () => 'text-emerald-600',
      bgClass: 'bg-emerald-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'incomeProgress',
      label: '% Realizado receitas',
      value: (s: DashboardSummary) =>
        s.totalPlannedIncome > 0
          ? Math.round((s.totalRealizedIncome / s.totalPlannedIncome) * 1000) /
            10
          : 0,
      toneClass: (s: DashboardSummary) =>
        s.totalPlannedIncome > 0 && s.totalRealizedIncome > s.totalPlannedIncome
          ? 'text-rose-600'
          : 'text-emerald-600',
      bgClass: 'bg-emerald-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'plannedEnvelopes',
      label: 'Envelopes previstos',
      value: (s: DashboardSummary) => s.totalPlannedEnvelopes,
      toneClass: () => 'text-blue-600',
      bgClass: 'bg-blue-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'spentEnvelopes',
      label: 'Gasto realizado',
      value: (s: DashboardSummary) => s.totalSpentEnvelopes,
      toneClass: () => 'text-rose-600',
      bgClass: 'bg-rose-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'envelopeProgress',
      label: '% Consumo envelopes',
      value: (s: DashboardSummary) =>
        s.totalPlannedEnvelopes > 0
          ? Math.round(
              (s.totalSpentEnvelopes / s.totalPlannedEnvelopes) * 1000,
            ) / 10
          : 0,
      toneClass: (s: DashboardSummary) =>
        s.totalPlannedEnvelopes > 0 &&
        s.totalSpentEnvelopes > s.totalPlannedEnvelopes
          ? 'text-rose-600'
          : 'text-emerald-600',
      bgClass: 'bg-emerald-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'plannedBalance',
      label: 'Saldo planejado',
      value: (s: DashboardSummary) => s.plannedBalance,
      toneClass: (s: DashboardSummary) =>
        s.plannedBalance >= 0 ? 'text-emerald-600' : 'text-rose-600',
      bgClass: 'bg-slate-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'realizedBalance',
      label: 'Saldo realizado',
      value: (s: DashboardSummary) => s.realizedBalance,
      toneClass: (s: DashboardSummary) =>
        s.realizedBalance >= 0 ? 'text-emerald-600' : 'text-rose-600',
      bgClass: 'bg-slate-50',
      description: (s: DashboardSummary) => `Período: ${s.period}`,
    },
    {
      key: 'totalSources',
      label: 'Fontes de Saldo',
      value: (s: DashboardSummary) => s.totalCurrentBalance,
      toneClass: () => 'text-slate-600',
      bgClass: 'bg-slate-50',
      description: (s: DashboardSummary) =>
        `Total ativo: ${s.totalCurrentBalance}`,
    },
  ] as const

  it('renders 9 cards in a 3x3 grid', () => {
    const summary = makeSummary()
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(9)
    // Grid 3x3: verifica classes do container
    const grid = screen.getByTestId('financial-summary-grid')
    expect(grid).toHaveClass('grid-cols-1')
    expect(grid).toHaveClass('sm:grid-cols-2')
    expect(grid).toHaveClass('lg:grid-cols-3')
  })

  it('each card shows label, formatted value, and description', () => {
    const summary = makeSummary()
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    // Card 1: Receitas previstas
    const card1 = screen.getByText('Receitas previstas').closest('article')!
    expect(card1).toBeInTheDocument()
    expect(within(card1).getByText(brl(500_000))).toBeInTheDocument()
    // 8 cards have "Período: 2026-12", 1 (Fontes) has "Total ativo: ..."
    expect(screen.getAllByText('Período: 2026-12')).toHaveLength(8)
    expect(screen.getByText('Total ativo: 230000')).toBeInTheDocument()

    // Card 5: Gasto realizado (rose tone)
    const card5 = screen.getByText('Gasto realizado').closest('article')!
    expect(within(card5).getByText(brl(100_000))).toBeInTheDocument()
    expect(card5).toHaveClass('bg-rose-50')
  })

  it('applies toneClass and bgClass to each card', () => {
    const summary = makeSummary()
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    const cards = screen.getAllByRole('article')
    // Card 1 (emerald bg)
    expect(cards[0]).toHaveClass('bg-emerald-50')
    // Card 5 (rose bg)
    expect(cards[4]).toHaveClass('bg-rose-50')
    // Card 9 (slate bg)
    expect(cards[8]).toHaveClass('bg-slate-50')
  })

  it('formats percent values with 1 decimal for progress cards', () => {
    const summary = makeSummary({
      totalPlannedIncome: 500_000,
      totalRealizedIncome: 200_000, // 40.0%
      totalPlannedEnvelopes: 300_000,
      totalSpentEnvelopes: 100_000, // 33.3%
    })
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    expect(screen.getByText('40,0%')).toBeInTheDocument() // income progress
    expect(screen.getByText('33,3%')).toBeInTheDocument() // envelope progress
  })

  it('uses dynamic toneClass for progress cards (rose when over)', () => {
    const summary = makeSummary({
      totalPlannedIncome: 100_000,
      totalRealizedIncome: 120_000, // over
      totalPlannedEnvelopes: 100_000,
      totalSpentEnvelopes: 130_000, // over
    })
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    const cards = screen.getAllByRole('article')
    // Card 3 (income progress) should have rose tone
    expect(cards[2]!.querySelector('.text-rose-600')).toBeInTheDocument()
    // Card 6 (envelope progress) should have rose tone
    expect(cards[5]!.querySelector('.text-rose-600')).toBeInTheDocument()
  })

  it('shows slate tone for negative balances', () => {
    const summary = makeSummary({
      plannedBalance: -50_000,
      realizedBalance: -30_000,
    })
    render(<FinancialSummarySection summary={summary} specs={specs} />)

    const cards = screen.getAllByRole('article')
    // Card 7 (planned balance) - negative -> rose
    expect(cards[6]!.querySelector('.text-rose-600')).toBeInTheDocument()
    // Card 8 (realized balance) - negative -> rose
    expect(cards[7]!.querySelector('.text-rose-600')).toBeInTheDocument()
  })
})
