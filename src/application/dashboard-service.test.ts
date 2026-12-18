import { beforeEach, describe, expect, it } from 'vitest'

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
import { BalanceSourcesService } from './balance-sources-service'
import { DashboardService } from './dashboard-service'
import { PlanService } from './plan-service'
import type { BalanceSourceDistributionItem } from '../core/dashboard'

describe('DashboardService (Seam A)', () => {
  let sources: InMemoryBalanceSourceRepository
  let incomeCategories: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopes: InMemoryPlannedItemRepository<ExpenseEnvelope>
  let transactions: InMemoryTransactionRepository
  let service: DashboardService

  beforeEach(() => {
    let nextId = 0
    sources = new InMemoryBalanceSourceRepository()
    incomeCategories = new InMemoryPlannedItemRepository()
    envelopes = new InMemoryPlannedItemRepository()
    transactions = new InMemoryTransactionRepository()
    service = new DashboardService(
      new BalanceSourcesService(sources, transactions, {
        generateId: () => {
          nextId += 1
          return `generated-${nextId}`
        },
      }),
      new PlanService(incomeCategories, envelopes, transactions, {
        generateId: () => {
          nextId += 1
          return `generated-${nextId}`
        },
        now: () => new Date(2026, 11, 9),
      }),
    )
  })

  it('computes card figures and priority alerts from the live data', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 30_000,
        minimumBalance: 50_000,
      }),
    ])
    incomeCategories.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 100_000,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
    ])
    transactions.seed([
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

    const dashboard = await service.getDashboard()

    expect(dashboard).toEqual({
      period: '2026-12',
      // 30_000 + 40_000 − 60_000
      totalCurrentBalance: 10_000,
      // 10_000 − 50_000
      totalFolga: -40_000,
      totalRealizedIncome: 40_000,
      totalPlannedIncome: 100_000,
      // 50_000 − 60_000
      totalAvailableEnvelopes: -10_000,
      totalPlannedEnvelopes: 50_000,
      // 100_000 − 50_000
      plannedBalance: 50_000,
      totalSpentEnvelopes: 60_000,
      realizedBalance: -20_000, // 40_000 - 60_000
      envelopes: [
        {
          envelopeId: 'market',
          name: 'Mercado',
          planned: 50_000,
          spent: 60_000,
          overBudget: true,
        },
      ],
      incomes: [
        {
          incomeId: 'salary',
          name: 'Salário',
          planned: 100_000,
          realized: 40_000,
          overPlanned: false,
        },
      ],
      envelopeOverages: [
        {
          envelopeId: 'market',
          name: 'Mercado',
          plannedAmount: 50_000,
          spent: 60_000,
          overBudget: 10_000,
        },
      ],
      sourceDeficits: [
        {
          sourceId: 'carteira',
          name: 'Carteira',
          currentBalance: 10_000,
          minimumBalance: 50_000,
          deficit: 40_000,
        },
      ],
      sources: [
        {
          sourceId: 'carteira',
          name: 'Carteira',
          currentBalance: 10_000,
          distanceToMinimum: -40_000,
        },
      ],
    })
  })

  it('excludes archived Movimentações from the cards and the alerts', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 30_000,
        minimumBalance: 50_000,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'expense',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'market',
        amount: 40_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        id: 'archived-expense',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'market',
        amount: 99_000,
        date: '2026-12-07',
        isArchived: true,
      }),
    ])

    const dashboard = await service.getDashboard()

    // Only the active movement counts: 30_000 − 40_000 = -10_000
    expect(dashboard.totalCurrentBalance).toBe(-10_000)
    expect(dashboard.totalAvailableEnvelopes).toBe(10_000)
    expect(dashboard.envelopeOverages).toEqual([])
    // -10_000 − 50_000 (Saldo Mínimo) = -60_000
    expect(dashboard.sourceDeficits).toEqual([
      {
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: -10_000,
        minimumBalance: 50_000,
        deficit: 60_000,
      },
    ])
  })

  it('excludes archived Fontes and Envelopes from the totals and the alerts', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 30_000,
        minimumBalance: 50_000,
      }),
      makeSource({
        id: 'pote',
        name: 'Pote',
        initialBalance: 500_000,
        minimumBalance: 0,
        isArchived: true,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      makeEnvelope({
        id: 'old',
        name: 'Antigo',
        plannedAmount: 10_000,
        isArchived: true,
      }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'archived-over',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'old',
        amount: 99_000,
        date: '2026-12-07',
      }),
    ])

    const dashboard = await service.getDashboard()

    // The archived Pote's 500_000 stays out of the balance card.
    expect(dashboard.totalCurrentBalance).toBe(30_000 - 99_000)
    // Gasto against the archived "Antigo" envelope no longer belongs to the
    // active plan: it is excluded from the totals and from the alerts.
    expect(dashboard.totalPlannedEnvelopes).toBe(50_000)
    expect(dashboard.totalAvailableEnvelopes).toBe(50_000)
    expect(dashboard.envelopeOverages).toEqual([])
    // Carteira: -69_000 - 50_000 (Saldo Mínimo) = -119_000
    expect(dashboard.sourceDeficits).toEqual([
      {
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: -69_000,
        minimumBalance: 50_000,
        deficit: 119_000,
      },
    ])
  })

  it('keeps the two data scopes: other months feed the balance but not the plan', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 0,
        minimumBalance: 0,
      }),
    ])
    incomeCategories.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 100_000,
      }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'last-month',
        type: 'INCOME',
        sourceId: 'carteira',
        incomeCategoryId: 'salary',
        amount: 80_000,
        date: '2026-11-15',
      }),
    ])

    const dashboard = await service.getDashboard()

    // Cumulative cash state includes November…
    expect(dashboard.totalCurrentBalance).toBe(80_000)
    // …but the December plan sees no realized income.
    expect(dashboard.totalRealizedIncome).toBe(0)
    expect(dashboard.period).toBe('2026-12')
  })

  it('orders alerts by severity, most severe first', async () => {
    sources.seed([
      makeSource({
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 0,
        minimumBalance: 50_000,
      }),
      makeSource({
        id: 'banco',
        name: 'Banco',
        initialBalance: 0,
        minimumBalance: 30_000,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'a', name: 'Aluguel', plannedAmount: 30_000 }),
      makeEnvelope({ id: 'z', name: 'Zoológico', plannedAmount: 10_000 }),
      makeEnvelope({ id: 's', name: 'Saúde', plannedAmount: 20_000 }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'e1',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'a',
        amount: 40_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        id: 'e2',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 'z',
        amount: 30_000,
        date: '2026-12-06',
      }),
      makeTransaction({
        id: 'e3',
        type: 'EXPENSE',
        sourceId: 'carteira',
        envelopeId: 's',
        amount: 25_000,
        date: '2026-12-06',
      }),
    ])

    const dashboard = await service.getDashboard()

    // Aluguel over by 10_000, Zoológico over by 20_000, Saúde over by 5_000
    expect(dashboard.envelopeOverages.map((a) => a.envelopeId)).toEqual([
      'z',
      'a',
      's',
    ])
    // Carteira: 0 − 95_000 (spent) − 50_000 (mínimo) = déficit 145_000;
    // Banco: déficit 30_000
    expect(dashboard.sourceDeficits.map((a) => a.sourceId)).toEqual([
      'carteira',
      'banco',
    ])
  })

  describe('sources (Fontes de Saldo for Distribuição)', () => {
    it('exposes active sources with currentBalance and distanceToMinimum ordered by currentBalance desc', async () => {
      sources.seed([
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
        makeSource({
          id: 'pote',
          name: 'Pote',
          initialBalance: 30_000,
          minimumBalance: 5_000,
        }),
      ])
      incomeCategories.seed([
        makeIncomeCategory({
          id: 'salary',
          name: 'Salário',
          plannedAmount: 100_000,
        }),
      ])
      envelopes.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])
      transactions.seed([
        makeTransaction({
          id: 'income',
          type: 'INCOME',
          sourceId: 'carteira',
          incomeCategoryId: 'salary',
          amount: 40_000,
          date: '2026-12-05',
        }),
      ])

      const dashboard = await service.getDashboard()

      expect(dashboard.sources).toHaveLength(3)
      // Carteira: 100_000 + 40_000 = 140_000, distance = 140_000 - 20_000 = 120_000
      // Banco: 50_000, distance = 50_000 - 10_000 = 40_000
      // Pote: 30_000, distance = 30_000 - 5_000 = 25_000
      expect(
        dashboard.sources.map((s: BalanceSourceDistributionItem) => s.sourceId),
      ).toEqual(['carteira', 'banco', 'pote'])
      expect(dashboard.sources[0]).toEqual({
        sourceId: 'carteira',
        name: 'Carteira',
        currentBalance: 140_000,
        distanceToMinimum: 120_000,
      })
      expect(dashboard.sources[1]).toEqual({
        sourceId: 'banco',
        name: 'Banco',
        currentBalance: 50_000,
        distanceToMinimum: 40_000,
      })
      expect(dashboard.sources[2]).toEqual({
        sourceId: 'pote',
        name: 'Pote',
        currentBalance: 30_000,
        distanceToMinimum: 25_000,
      })
    })

    it('includes sources with zero or negative currentBalance', async () => {
      sources.seed([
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
          initialBalance: -50_000,
          minimumBalance: 10_000,
        }),
      ])
      incomeCategories.seed([
        makeIncomeCategory({
          id: 'salary',
          name: 'Salário',
          plannedAmount: 100_000,
        }),
      ])
      envelopes.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])

      const dashboard = await service.getDashboard()

      expect(dashboard.sources).toHaveLength(3)
      expect(
        dashboard.sources.map((s: BalanceSourceDistributionItem) => s.name),
      ).toEqual(['Positiva', 'Zerada', 'Negativa'])
      expect(
        dashboard.sources.find((s) => s.sourceId === 'neg')!.currentBalance,
      ).toBe(-50_000)
      expect(
        dashboard.sources.find((s) => s.sourceId === 'neg')!.distanceToMinimum,
      ).toBe(-60_000)
    })

    it('excludes archived sources', async () => {
      sources.seed([
        makeSource({
          id: 'carteira',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 20_000,
        }),
        makeSource({
          id: 'pote',
          name: 'Pote',
          initialBalance: 500_000,
          minimumBalance: 0,
          isArchived: true,
        }),
      ])
      incomeCategories.seed([
        makeIncomeCategory({
          id: 'salary',
          name: 'Salário',
          plannedAmount: 100_000,
        }),
      ])
      envelopes.seed([
        makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 50_000 }),
      ])

      const dashboard = await service.getDashboard()

      expect(dashboard.sources).toHaveLength(1)
      const firstSource = dashboard.sources[0]
      expect(firstSource).toBeDefined()
      expect(firstSource!.sourceId).toBe('carteira')
    })
  })
})
