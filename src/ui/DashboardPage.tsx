import { useState } from 'react'
import type { DashboardService } from '../application/dashboard-service'
import type { DashboardSummary } from '../core/dashboard'
import {
  summarizeDistribution,
  type DistributionCut,
  type DistributionItem as CoreDistributionItem,
} from '../core/dashboard'
import { formatBRL } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { Disclosure } from './Disclosure'
import { DistributionChart, type DistributionItem } from './DistributionChart'
import {
  FinancialSummarySection,
  type SummaryCardSpec,
} from './FinancialSummarySection'
import { InfoHint } from './InfoHint'
import { ProgressListSection } from './ProgressListSection'
import { useEntityList } from './useEntityList'
import { deficitToneClass, signToneClass } from './signTone'

interface DashboardPageProps {
  service: DashboardService
}

const SUMMARY_SPECS: readonly SummaryCardSpec[] = [
  {
    key: 'totalCurrentBalance',
    label: 'Saldo Atual Total',
    value: (s: DashboardSummary) => s.totalCurrentBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.totalCurrentBalance),
    bgClass: 'bg-slate-50',
    description: () => 'Soma das Fontes de Saldo ativas',
  },
  {
    key: 'totalFolga',
    label: 'Folga vs. Saldo Mínimo',
    value: (s: DashboardSummary) => s.totalFolga,
    toneClass: (s: DashboardSummary) => deficitToneClass(s.totalFolga),
    bgClass: 'bg-slate-50',
    description: () => 'Margem acima da reserva mínima',
  },
  {
    key: 'totalAvailableEnvelopes',
    label: 'Disponível dos Envelopes',
    value: (s: DashboardSummary) => s.totalAvailableEnvelopes,
    toneClass: (s: DashboardSummary) =>
      deficitToneClass(s.totalAvailableEnvelopes),
    bgClass: 'bg-slate-50',
    description: () => 'Restante livre para alocar nos envelopes',
  },
  {
    key: 'totalPlannedIncome',
    label: 'Receitas previstas',
    value: (s: DashboardSummary) => s.totalPlannedIncome,
    toneClass: () => 'text-slate-900',
    bgClass: 'bg-slate-50',
    description: () => 'Entradas planejadas para o período',
  },
  {
    key: 'totalPlannedEnvelopes',
    label: 'Envelopes previstos',
    value: (s: DashboardSummary) => s.totalPlannedEnvelopes,
    toneClass: () => 'text-slate-900',
    bgClass: 'bg-slate-50',
    description: () => 'Meta de alocação nos envelopes no período',
  },
  {
    key: 'plannedBalance',
    label: 'Balanço Planejado',
    value: (s: DashboardSummary) => s.plannedBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.plannedBalance),
    bgClass: 'bg-slate-50',
    description: () => 'Capacidade planejada de poupança',
  },
  {
    key: 'totalRealizedIncome',
    label: 'Receitas realizadas',
    value: (s: DashboardSummary) => s.totalRealizedIncome,
    toneClass: () => 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    description: () => 'Entradas confirmadas no período',
  },
  {
    key: 'totalSpentEnvelopes',
    label: 'Gastos realizados',
    value: (s: DashboardSummary) => s.totalSpentEnvelopes,
    toneClass: () => 'text-rose-700',
    bgClass: 'bg-rose-50',
    description: () => 'Saídas efetivadas nos envelopes no período',
  },
  {
    key: 'realizedBalance',
    label: 'Balanço Realizado',
    value: (s: DashboardSummary) => s.realizedBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.realizedBalance),
    bgClass: 'bg-slate-50',
    description: () => 'Sobra real no período',
  },
] as const

function mapCoreToUiItems(
  coreItems: readonly CoreDistributionItem[],
): DistributionItem[] {
  return coreItems.map((item) => ({
    id: item.id,
    name: item.name,
    value: item.value,
    marker: item.marker === 'none' ? undefined : item.marker,
  }))
}

interface DistributionCutConfig {
  label: string
  hintLine: string
  ariaLabel: string
  emptyMessage: (dashboard: DashboardSummary) => string
}

const DISTRIBUTION_CUT_ORDER: readonly DistributionCut[] = [
  'sources',
  'incomes',
  'envelopes',
]

const DISTRIBUTION_CUTS: Record<DistributionCut, DistributionCutConfig> = {
  sources: {
    label: 'Fontes de Saldo',
    hintLine:
      'Fontes de Saldo ativas: participação de cada uma no saldo positivo total.',
    ariaLabel: 'Distribuição do Saldo Atual por Fonte de Saldo',
    emptyMessage: (dashboard) =>
      dashboard.sources.length === 0
        ? 'Nenhuma Fonte de Saldo ativa.'
        : 'Nenhuma Fonte de Saldo ativa tem saldo positivo.',
  },
  incomes: {
    label: 'Receitas',
    hintLine:
      'Receitas ativas: participação de cada Receita no total previsto.',
    ariaLabel: 'Distribuição do Valor Previsto por Receita',
    emptyMessage: (dashboard) =>
      dashboard.incomes.length === 0
        ? 'Nenhuma Receita ativa neste período.'
        : 'Nenhuma Receita ativa tem Valor Previsto neste período.',
  },
  envelopes: {
    label: 'Envelopes',
    hintLine:
      'Envelopes ativos: participação de cada Envelope no total previsto.',
    ariaLabel: 'Distribuição do Valor Previsto por Envelope',
    emptyMessage: (dashboard) =>
      dashboard.envelopes.length === 0
        ? 'Nenhum Envelope ativo neste período.'
        : 'Nenhum Envelope ativo tem Valor Previsto neste período.',
  },
}

function formatAlertCount(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`
}

interface AlertCategorySummaryConfig {
  count: number
  singular: string
  plural: string
}

function buildAlertSummary(
  categories: readonly AlertCategorySummaryConfig[],
): string | undefined {
  const parts = categories
    .filter((category) => category.count > 0)
    .map((category) =>
      formatAlertCount(category.count, category.singular, category.plural),
    )
  return parts.length > 0 ? `${parts.join(' · ')}.` : undefined
}

interface AlertItemProps {
  name: string
  primaryLabel: string
  primaryValue: string
  difference: string
  differenceDescription: string
  reference: string
}

function AlertItem({
  name,
  primaryLabel,
  primaryValue,
  difference,
  differenceDescription,
  reference,
}: AlertItemProps) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-0.5 text-sm text-slate-600 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4">
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-700"
      />
      <span className="col-start-2 row-start-1 min-w-0 break-words">
        <span className="text-slate-700">{name}</span>
        {' — '}
        <span className="inline-block max-w-full break-words rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 tabular-nums text-rose-800">
          {primaryLabel}: {primaryValue}
        </span>
        {' · '}
      </span>
      <span className="col-start-2 row-start-2 whitespace-nowrap font-semibold tabular-nums text-rose-700 sm:col-start-3 sm:row-start-1 sm:text-right">
        {difference} {differenceDescription}
      </span>
      <span className="col-start-2 row-start-3 break-words text-slate-600 sm:row-start-2">
        {' '}
        {reference}
      </span>
    </li>
  )
}

export function DashboardPage({ service }: DashboardPageProps) {
  const [hideZeroRealized, setHideZeroRealized] = useState(true)
  const [distributionCut, setDistributionCut] =
    useState<DistributionCut>('sources')

  const {
    data: summary,
    isLoading,
    loadError,
  } = useEntityList(() => service.getDashboard(), [service])

  if (isLoading && summary === null) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-500">
        Carregando…
      </p>
    )
  }

  if (loadError !== null) {
    return (
      <p
        role="alert"
        className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-rose-700"
      >
        {loadError}
      </p>
    )
  }

  const dashboard = summary
  if (dashboard === null) {
    return null
  }

  const envelopeOveragesCount = dashboard.envelopeOverages.length
  const sourceDeficitsCount = dashboard.sourceDeficits.length
  const totalAlerts = envelopeOveragesCount + sourceDeficitsCount
  const hasAlerts = totalAlerts > 0
  const alertSummary = buildAlertSummary([
    {
      count: envelopeOveragesCount,
      singular: 'envelope estourado',
      plural: 'envelopes estourados',
    },
    {
      count: sourceDeficitsCount,
      singular: 'fonte abaixo do mínimo',
      plural: 'fontes abaixo do mínimo',
    },
  ])

  // Previsto × Realizado: filter and sort
  const filteredIncomes = dashboard.incomes
    .filter((income) => !hideZeroRealized || income.realized !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const filteredEnvelopes = dashboard.envelopes
    .filter((envelope) => !hideZeroRealized || envelope.spent !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  // Distribution items from core (pure calculation)
  const coreDistributionItems = summarizeDistribution(
    dashboard.sources,
    dashboard.envelopes,
    dashboard.incomes,
    distributionCut,
  )
  const distributionItems = mapCoreToUiItems(coreDistributionItems)
  const cutConfig = DISTRIBUTION_CUTS[distributionCut]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Dashboard
        </h2>
      </div>

      {/* Resumo financeiro — FinancialSummarySection */}
      <Disclosure
        id="financial-summary"
        title="Resumo financeiro"
        hint={`Período: ${formatPeriodLabel(dashboard.period)}`}
        defaultOpen
        titleAdornment={
          <InfoHint label="Sobre o Resumo financeiro">
            <p>Saldo Atual Total soma o saldo corrente das Fontes ativas.</p>
            <p>Folga é esse saldo menos a soma dos Saldos Mínimos.</p>
            <p>
              Disponível dos Envelopes é o que sobra para gastar após o
              planejamento.
            </p>
            <p>Receitas previstas são as entradas planejadas para o período.</p>
            <p>Envelopes previstos é o total orçado para gastos.</p>
            <p>
              Balanço Planejado é a diferença entre receitas e envelopes
              previstos.
            </p>
            <p>
              Receitas realizadas são as entradas que efetivamente ocorreram.
            </p>
            <p>Gastos realizados são as saídas registradas nos envelopes.</p>
            <p>
              Balanço Realizado é a diferença entre receitas e gastos
              realizados.
            </p>
          </InfoHint>
        }
      >
        <FinancialSummarySection summary={dashboard} specs={SUMMARY_SPECS} />
      </Disclosure>

      {/* Previsto × Realizado — ProgressListSection */}
      <Disclosure
        id="previsto-realizado"
        title="Previsto × Realizado"
        hint="Comparação entre valores planejados e realizados."
        action={
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={hideZeroRealized}
              onChange={(e) => setHideZeroRealized(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              aria-label="Ocultar sem realização"
            />
            <span>Ocultar sem realização</span>
          </label>
        }
      >
        <div className="p-5">
          <div className="grid gap-6 lg:grid-cols-2">
            <ProgressListSection
              title="Receitas"
              items={filteredIncomes.map((i) => ({
                id: i.incomeId,
                name: i.name,
                planned: i.planned,
                realized: i.realized,
              }))}
              hideZeroPlanned={false}
              emptyMessage={
                dashboard.incomes.length === 0 || !hideZeroRealized
                  ? 'Nenhuma Receita ativa neste período.'
                  : 'Todas as receitas têm realizado zerado no período.'
              }
            />
            <ProgressListSection
              title="Envelopes"
              items={filteredEnvelopes.map((e) => ({
                id: e.envelopeId,
                name: e.name,
                planned: e.planned,
                realized: e.spent,
              }))}
              hideZeroPlanned={false}
              emptyMessage={
                dashboard.envelopes.length === 0 || !hideZeroRealized
                  ? 'Nenhum Envelope ativo neste período.'
                  : 'Todos os envelopes têm gasto zerado no período.'
              }
            />
          </div>
        </div>
      </Disclosure>

      {/* Distribuição — DistributionChart with core data */}
      <Disclosure
        id="distribution"
        title="Distribuição"
        hint={`Como o total está distribuído entre os itens ativos.\n${cutConfig.hintLine}`}
        defaultOpen
        ariaLabel="Distribuição"
      >
        <div className="p-5">
          <DistributionChart
            key={distributionCut}
            items={distributionItems}
            donutAriaLabel={cutConfig.ariaLabel}
            emptyMessage={cutConfig.emptyMessage(dashboard)}
            controls={
              <fieldset
                aria-label="Recorte da distribuição"
                className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-slate-100 p-1 border-0"
              >
                {DISTRIBUTION_CUT_ORDER.map((cut) => {
                  const isActive = distributionCut === cut
                  return (
                    <button
                      key={cut}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setDistributionCut(cut)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 sm:px-3.5 ${
                        isActive
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {DISTRIBUTION_CUTS[cut].label}
                    </button>
                  )
                })}
              </fieldset>
            }
          />
        </div>
      </Disclosure>

      {/* Alertas prioritários */}
      <Disclosure
        id="alerts"
        title="Alertas prioritários"
        hint={alertSummary}
        titleAdornment={
          <span
            className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
              hasAlerts
                ? 'bg-rose-50 text-rose-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {formatAlertCount(totalAlerts, 'alerta ativo', 'alertas ativos')}
          </span>
        }
      >
        <div className="p-5">
          {!hasAlerts ? (
            <p className="mt-3 text-sm text-slate-500">
              Nenhum alerta: tudo dentro do plano.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {envelopeOveragesCount > 0 && (
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-rose-700 tabular-nums">
                    Envelopes estourados ({envelopeOveragesCount})
                  </h4>
                  <ul className="mt-2 space-y-1">
                    {dashboard.envelopeOverages.map((alert) => (
                      <AlertItem
                        key={alert.envelopeId}
                        name={alert.name}
                        primaryLabel="gasto"
                        primaryValue={formatBRL(alert.spent)}
                        difference={formatBRL(alert.overBudget)}
                        differenceDescription="acima do previsto"
                        reference={`(valor previsto: ${formatBRL(alert.plannedAmount)})`}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {sourceDeficitsCount > 0 && (
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-rose-700 tabular-nums">
                    Fontes abaixo do mínimo ({sourceDeficitsCount})
                  </h4>
                  <ul className="mt-2 space-y-1">
                    {dashboard.sourceDeficits.map((alert) => (
                      <AlertItem
                        key={alert.sourceId}
                        name={alert.name}
                        primaryLabel="saldo atual"
                        primaryValue={formatBRL(alert.currentBalance)}
                        difference={formatBRL(alert.deficit)}
                        differenceDescription="abaixo do mínimo"
                        reference={`(saldo mínimo: ${formatBRL(alert.minimumBalance)})`}
                      />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </Disclosure>
    </div>
  )
}
