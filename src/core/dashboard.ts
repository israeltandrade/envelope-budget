import type { Cents } from '../domain/money'
import type { BalanceSourceSummary } from './balance'
import type { BudgetPlanSummary } from './plan'

/** Alerta prioritário do Dashboard: **Envelope** em **Estouro**. */
export interface EnvelopeOverageAlert {
  envelopeId: string
  name: string
  /** **Valor Previsto** do **Envelope** (teto orçado). */
  plannedAmount: Cents
  /** **Gasto** realizado no **Envelope** no **Período**. */
  spent: Cents
  /** Quanto o **Gasto** ultrapassou o **Valor Previsto** (nunca negativo). */
  overBudget: Cents
}

/** Alerta prioritário do Dashboard: **Fonte de Saldo** abaixo do **Saldo Mínimo**. */
export interface SourceDeficitAlert {
  sourceId: string
  name: string
  /** **Saldo Atual** da **Fonte de Saldo** (pode ser zero ou negativo). */
  currentBalance: Cents
  /** **Saldo Mínimo** desejado da **Fonte de Saldo**. */
  minimumBalance: Cents
  /** Quanto o saldo atual fica abaixo do **Saldo Mínimo** (déficit, nunca negativo). */
  deficit: Cents
}

/** Item da Distribuição para **Fontes de Saldo** (recorte Fontes). */
export interface BalanceSourceDistributionItem {
  /** Identificador único da Fonte de Saldo. */
  sourceId: string
  /** Nome da Fonte de Saldo. */
  name: string
  /** **Saldo Atual** da Fonte de Saldo (pode ser zero ou negativo). */
  currentBalance: Cents
  /** Distância ao **Saldo Mínimo** (pode ser negativo). */
  distanceToMinimum: Cents
}

/** Item unificado da **Distribuição** (qualquer recorte). */
export interface DistributionItem {
  /** Identificador único do item. */
  id: string
  /** Nome do item. */
  name: string
  /** Valor bruto (positivo para fatia no donut; zero/negativo apenas na lista). */
  value: Cents
  /** **Participação** no total do recorte (0–100, 1 casa decimal). */
  participation: number
  /** Marcador semântico para a UI. */
  marker: 'negative' | 'below-minimum' | 'overflow' | 'none'
  /** Se `true`, o item entra na rosca (valor > 0 no recorte ativo). */
  inDonut: boolean
}

/** Recorte da Distribuição. */
export type DistributionCut = 'sources' | 'envelopes' | 'incomes'

/** Line of the "Previsto × Realizado" chart: one active Envelope. */
export interface EnvelopeProgress {
  envelopeId: string
  name: string
  /** **Valor Previsto** (teto). */
  planned: Cents
  /** **Gasto** realizado no período. */
  spent: Cents
  /** **Estouro**: o **Gasto** ultrapassou o **Valor Previsto**. */
  overBudget: boolean
}

/** Line of the "Previsto × Realizado" chart: one active Receita. */
export interface IncomeProgress {
  incomeId: string
  name: string
  /** **Valor Previsto** do período. */
  planned: Cents
  /** **Realizado** do período. */
  realized: Cents
  /** O **Realizado** ultrapassou o **Valor Previsto**. */
  overPlanned: boolean
}

export interface DashboardSummary {
  /** **Período** corrente que enquadra os cartões de plano (ADR-0005). */
  period: string
  /** Saldo Atual Total: soma cumulativa dos saldos das Fontes ativas. */
  totalCurrentBalance: Cents
  /** **Folga** total: Saldo Atual Total menos a soma dos Saldos Mínimos; negativa é déficit. */
  totalFolga: Cents
  /** Realizado do **Período** corrente (cartão de Entradas). */
  totalRealizedIncome: Cents
  /** Previsto do **Período** corrente (cartão de Entradas). */
  totalPlannedIncome: Cents
  /** Disponível do **Período**: previsto menos gasto dos Envelopes (cartão de Envelopes). */
  totalAvailableEnvelopes: Cents
  /** Orçado do **Período** corrente (cartão de Envelopes). */
  totalPlannedEnvelopes: Cents
  /** **Balanço Planejado** do **Período** corrente. */
  plannedBalance: Cents
  /** **Gastos Realizados** do **Período** corrente (soma dos gastos dos Envelopes). */
  totalSpentEnvelopes: Cents
  /** **Balanço Realizado** do **Período** corrente (renda realizada menos gastos realizados). */
  realizedBalance: Cents
  /** Active Envelopes for the "Previsto × Realizado" chart. */
  envelopes: EnvelopeProgress[]
  /** Active Receitas for the "Previsto × Realizado" chart. */
  incomes: IncomeProgress[]
  /** **Envelopes** ativos em **Estouro**, do mais grave ao menos grave. */
  envelopeOverages: EnvelopeOverageAlert[]
  /** **Fontes de Saldo** ativas abaixo do **Saldo Mínimo**, da mais grave à menos grave. */
  sourceDeficits: SourceDeficitAlert[]
  /** **Fontes de Saldo** ativas (não arquivadas) para o recorte Fontes da Distribuição.
   * Ordenadas por Saldo Atual decrescente (empate alfabético pt-BR).
   * Inclui saldos positivos, zero e negativos.
   */
  sources: BalanceSourceDistributionItem[]
}

/**
 * Pure dashboard calculations (ADR-0002). Composes the cumulative source
 * summaries with the period-scoped BudgetPlanSummary into the card
 * figures and the priority alerts. Only active items are considered;
 * the input summaries already follow the services' active-view default.
 */
export function summarizeDashboard(
  sourceSummaries: readonly BalanceSourceSummary[],
  plan: BudgetPlanSummary,
): DashboardSummary {
  const activeSources = sourceSummaries.filter(
    ({ source }) => !source.isArchived,
  )
  const totalCurrentBalance = activeSources.reduce(
    (total, summary) => total + summary.currentBalance,
    0,
  )
  const totalMinimumBalance = activeSources.reduce(
    (total, summary) => total + summary.source.minimumBalance,
    0,
  )

  const envelopeOverages = plan.envelopes
    .filter((line) => !line.item.isArchived && line.overBudget > 0)
    .sort(
      (a, b) =>
        b.overBudget - a.overBudget ||
        a.item.name.localeCompare(b.item.name, 'pt-BR'),
    )
    .map((line) => ({
      envelopeId: line.item.id,
      name: line.item.name,
      plannedAmount: line.item.plannedAmount,
      spent: line.spent,
      overBudget: line.overBudget,
    }))

  const sourceDeficits = activeSources
    .filter((summary) => summary.distanceToMinimum < 0)
    .sort(
      (a, b) =>
        a.distanceToMinimum - b.distanceToMinimum ||
        a.source.name.localeCompare(b.source.name, 'pt-BR'),
    )
    .map((summary) => ({
      sourceId: summary.source.id,
      name: summary.source.name,
      currentBalance: summary.currentBalance,
      minimumBalance: summary.source.minimumBalance,
      deficit: -summary.distanceToMinimum,
    }))

  // Fontes de Saldo para o recorte Fontes da Distribuição
  // Ordenadas por Saldo Atual decrescente (empate alfabético pt-BR)
  const sources = activeSources
    .map((summary) => ({
      sourceId: summary.source.id,
      name: summary.source.name,
      currentBalance: summary.currentBalance,
      distanceToMinimum: summary.distanceToMinimum,
    }))
    .sort(
      (a, b) =>
        b.currentBalance - a.currentBalance ||
        a.name.localeCompare(b.name, 'pt-BR'),
    )

  return {
    period: plan.period,
    totalCurrentBalance,
    totalFolga: totalCurrentBalance - totalMinimumBalance,
    totalRealizedIncome: plan.totalRealizedIncome,
    totalPlannedIncome: plan.totalPlannedIncome,
    totalAvailableEnvelopes:
      plan.totalPlannedEnvelopes - plan.totalSpentEnvelopes,
    totalPlannedEnvelopes: plan.totalPlannedEnvelopes,
    plannedBalance: plan.plannedBalance,
    totalSpentEnvelopes: plan.totalSpentEnvelopes,
    realizedBalance: plan.realizedBalance,
    envelopes: plan.envelopes
      .filter((line) => !line.item.isArchived)
      .map((line) => ({
        envelopeId: line.item.id,
        name: line.item.name,
        planned: line.item.plannedAmount,
        spent: line.spent,
        // The Estouro fact is computed once, in the core (ADR-0002):
        // a line is over its ceiling when the plan line is already over.
        overBudget: line.overBudget > 0,
      })),
    incomes: plan.incomeCategories
      .filter((line) => !line.item.isArchived)
      .map((line) => ({
        incomeId: line.item.id,
        name: line.item.name,
        planned: line.item.plannedAmount,
        realized: line.realized,
        overPlanned: line.realized > line.item.plannedAmount,
      })),
    envelopeOverages,
    sourceDeficits,
    sources,
  }
}

/**
 * Gera os itens da **Distribuição** para um recorte (Fontes/Envelopes/Receitas).
 * Núcleo puro (ADR-0002): sem React, sem I/O, só cálculo.
 *
 * @param sources Fontes de Saldo já ordenadas (currentBalance desc, name pt-BR)
 * @param envelopes Envelopes ativos do plano (planned, spent, overBudget)
 * @param incomes Receitas ativas do plano (planned, realized, overPlanned)
 * @param cut Recorte ativo: 'sources' | 'envelopes' | 'incomes'
 * @returns Itens de Distribuição prontos para UI (donut + lista)
 */
export function summarizeDistribution(
  sources: readonly BalanceSourceDistributionItem[],
  envelopes: readonly EnvelopeProgress[],
  incomes: readonly IncomeProgress[],
  cut: DistributionCut,
): readonly DistributionItem[] {
  const items: DistributionItem[] = []

  if (cut === 'sources') {
    const positiveSources = sources.filter((s) => s.currentBalance > 0)
    const totalPositive = positiveSources.reduce(
      (sum, s) => sum + s.currentBalance,
      0,
    )

    // Itens no donut (saldos positivos). Abaixo do mínimo ainda entra no donut,
    // mas recebe o marcador discreto na lista.
    for (const s of positiveSources) {
      const participation =
        totalPositive > 0 ? (s.currentBalance / totalPositive) * 100 : 0
      items.push({
        id: s.sourceId,
        name: s.name,
        value: s.currentBalance,
        participation: Math.round(participation * 10) / 10,
        marker: s.distanceToMinimum < 0 ? 'below-minimum' : 'none',
        inDonut: true,
      })
    }

    // Fontes não positivas (zero ou negativas) ficam apenas na lista, com
    // participação "—" e marcador por precedência: negativo > abaixo do mínimo.
    const nonPositiveSources = sources.filter((s) => s.currentBalance <= 0)
    for (const s of nonPositiveSources) {
      const marker: DistributionItem['marker'] =
        s.currentBalance < 0
          ? 'negative'
          : s.distanceToMinimum < 0
            ? 'below-minimum'
            : 'none'
      items.push({
        id: s.sourceId,
        name: s.name,
        value: s.currentBalance,
        participation: 0,
        marker,
        inDonut: false,
      })
    }
  } else if (cut === 'envelopes') {
    const plannedEnvelopes = envelopes.filter((e) => e.planned > 0)
    const totalPlanned = plannedEnvelopes.reduce((sum, e) => sum + e.planned, 0)

    for (const e of plannedEnvelopes) {
      const participation =
        totalPlanned > 0 ? (e.planned / totalPlanned) * 100 : 0
      const marker: DistributionItem['marker'] = e.overBudget
        ? 'overflow'
        : 'none'
      items.push({
        id: e.envelopeId,
        name: e.name,
        value: e.planned,
        participation: Math.round(participation * 10) / 10,
        marker,
        inDonut: true,
      })
    }
    // envelopes com planned === 0 são omitidos completamente
  } else if (cut === 'incomes') {
    const plannedIncomes = incomes.filter((i) => i.planned > 0)
    const totalPlanned = plannedIncomes.reduce((sum, i) => sum + i.planned, 0)

    for (const i of plannedIncomes) {
      const participation =
        totalPlanned > 0 ? (i.planned / totalPlanned) * 100 : 0
      items.push({
        id: i.incomeId,
        name: i.name,
        value: i.planned,
        participation: Math.round(participation * 10) / 10,
        marker: 'none',
        inDonut: true,
      })
    }
    // receitas com planned === 0 são omitidas completamente
  }

  // Ordenação estável: valor decrescente, empate alfabético pt-BR.
  return [...items].sort(
    (a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'),
  )
}
