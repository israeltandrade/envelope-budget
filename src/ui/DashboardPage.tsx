import { useState } from 'react'
import type { DashboardService } from '../application/dashboard-service'
import { formatBRL, type Cents } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { formatPercent } from '../domain/percent'
import { isExcedente } from '../core/plan'
import { Disclosure } from './Disclosure'
import { DistributionChart, type DistributionItem } from './DistributionChart'
import { InfoHint } from './InfoHint'
import { progressTone } from './progressTone'
import { useEntityList } from './useEntityList'
import { deficitToneClass, signToneClass } from './signTone'
import type { BalanceSourceDistributionItem } from '../core/dashboard'

interface ProgressBarProps {
  /** Valor previsto (orçamento/teto) */
  planned: Cents
  /** Valor realizado (gasto ou entrada realizada) */
  realized: Cents
  /** Tipo do item: 'income' (receita) ou 'envelope' */
  kind: 'income' | 'envelope'
}

/**
 * Barra única de progresso percentual (realizado vs. previsto).
 * - Preenche até min(pct, 100%); o percentual exato é sempre exibido ao lado.
 * - Escala única: < 50% azul, 50–75% amarelo, > 75–100% verde progressivo.
 * - Caso especial: Envelope acima de 100% fica vermelho (Estouro); Receita acima
 *   de 100% fica esmeralda escuro (Excedente é o espelho positivo do Estouro).
 * - Previsto === 0 com realizado > 0: barra cheia com "100,0%+".
 * - Previsto === 0 e realizado === 0: barra vazia com "—".
 */
function ProgressBar({ planned, realized, kind }: ProgressBarProps) {
  // Cálculo seguro do percentual (sem NaN/Infinity)
  let pct: number
  let displayPct: string
  let isOver = false
  let noPlanned = false
  let noData = false

  if (planned === 0) {
    if (realized === 0) {
      pct = 0
      displayPct = '—'
      noData = true
    } else {
      // Realizado sem previsão: indica realização sem base de comparação
      pct = 100
      displayPct = '100,0%+'
      isOver = true
      noPlanned = true
    }
  } else {
    pct = (Number(realized) / Number(planned)) * 100
    displayPct = formatPercent(pct / 100)
    isOver = pct > 100
  }

  const fillWidth = `${Math.min(pct, 100)}%`
  const tone = progressTone(pct, kind, isOver)
  const pctTextClass = noData
    ? 'text-slate-500'
    : noPlanned
      ? `${tone.text} font-bold`
      : tone.text

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2 text-xs">
      <span className="h-2 overflow-hidden rounded-full bg-slate-200">
        <span
          aria-hidden="true"
          className={`block h-full rounded-full ${tone.bar}`}
          style={{ width: fillWidth }}
        />
      </span>
      <span className={`tabular-nums ${pctTextClass} whitespace-nowrap`}>
        {displayPct}
      </span>
    </div>
  )
}

/**
 * Detailed list for Fontes de Saldo distribution cut.
 * Shows ALL active sources ordered by currentBalance desc (tie pt-BR).
 * - Positive balances: show participation % (1 decimal)
 * - Zero/negative balances: show participation as "—"
 * - Markers: "Saldo negativo" (currentBalance < 0, takes precedence)
 *   then "Abaixo do mínimo" (distanceToMinimum < 0)
 * - Exclusion line: "Fora do gráfico: R$ X em saldo negativo." when any negative
 */
interface SourcesDistributionListProps {
  dashboard: {
    sources: BalanceSourceDistributionItem[]
  }
  distributionTotal: Cents
}

function SourcesDistributionList({
  dashboard,
  distributionTotal,
}: SourcesDistributionListProps) {
  const { sources } = dashboard
  const negativeSources = sources.filter((s) => s.currentBalance < 0)
  const hasNegativeBalances = negativeSources.length > 0
  const sumNegativeAbs = negativeSources.reduce(
    (sum, s) => sum + Math.abs(s.currentBalance),
    0,
  )

  // All active sources, ordered by currentBalance desc then name pt-BR
  const sortedSources = [...sources].sort(
    (a, b) =>
      b.currentBalance - a.currentBalance ||
      a.name.localeCompare(b.name, 'pt-BR'),
  )

  if (sources.length === 0) {
    return (
      <p className="mt-4 text-sm text-slate-500 whitespace-pre-line">
        Nenhuma Fonte de Saldo ativa.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
      {/* The donut is already rendered by DistributionChart, we just need the list */}
      <ul className="space-y-2 max-h-[48rem] overflow-y-auto">
        {sortedSources.map((source, index) => {
          const isNegative = source.currentBalance < 0
          const isBelowMinimum = source.distanceToMinimum < 0
          const showNegativeMarker = isNegative
          const showBelowMinimumMarker = !isNegative && isBelowMinimum

          // Participation: only for positive balances
          const participation =
            source.currentBalance > 0 && distributionTotal > 0
              ? formatPercent(source.currentBalance / distributionTotal)
              : '—'

          // Marker with precedence: "Saldo negativo" > "Abaixo do mínimo"
          let marker: React.ReactNode | undefined
          let markerClass: string | undefined
          if (showNegativeMarker) {
            marker = 'Saldo negativo'
            markerClass = 'text-rose-600'
          } else if (showBelowMinimumMarker) {
            marker = 'Abaixo do mínimo'
            markerClass = 'text-rose-600'
          }

          // Color based on position in sorted list (same as DistributionChart)
          const DISTRIBUTION_COLORS = [
            '#0f172a',
            '#0ea5e9',
            '#10b981',
            '#f59e0b',
            '#8b5cf6',
            '#ec4899',
            '#14b8a6',
            '#f97316',
            '#6366f1',
            '#84cc16',
          ] as const
          const color = DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length]!

          return (
            <li
              key={source.sourceId}
              className="flex items-center gap-2 text-sm"
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="min-w-0 flex-1 truncate text-slate-700">
                {source.name}
                {marker && (
                  <span className={`ml-2 text-xs ${markerClass}`}>
                    {marker}
                  </span>
                )}
              </span>
              <span className="tabular-nums text-slate-600 whitespace-nowrap">
                {formatBRL(source.currentBalance)}
              </span>
              <span className="w-16 text-right tabular-nums text-slate-500 whitespace-nowrap">
                {participation}
              </span>
            </li>
          )
        })}
      </ul>
      {hasNegativeBalances && (
        <p className="text-sm text-slate-500 mt-2">
          Fora do gráfico: {formatBRL(sumNegativeAbs)} em saldo negativo.
        </p>
      )}
    </div>
  )
}

interface DashboardPageProps {
  service: DashboardService
}

export function DashboardPage({ service }: DashboardPageProps) {
  // Estado do filtro "Ocultar sem realização" — deve vir antes de early returns
  const [hideZeroRealized, setHideZeroRealized] = useState(true)
  // Estado do recorte da Distribuição — deve vir antes de early returns
  // Ordem final: Fontes de Saldo → Receitas → Envelopes (Fontes é o padrão)
  const [distributionCut, setDistributionCut] = useState<
    'sources' | 'incomes' | 'envelopes'
  >('sources')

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

  const hasAlerts =
    dashboard.envelopeOverages.length > 0 || dashboard.sourceDeficits.length > 0
  const overItems = {
    envelopes: new Set(
      dashboard.envelopes.filter((e) => e.overBudget).map((e) => e.envelopeId),
    ),
    incomes: new Set(
      dashboard.incomes.filter((i) => i.overPlanned).map((i) => i.incomeId),
    ),
  }

  // Filtra e ordena alfabeticamente (para Previsto × Realizado)
  const filteredIncomes = dashboard.incomes
    .filter((income) => !hideZeroRealized || income.realized !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const filteredEnvelopes = dashboard.envelopes
    .filter((envelope) => !hideZeroRealized || envelope.spent !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  // Build distribution items for the active cut
  const buildDistributionItems = (): DistributionItem[] => {
    if (distributionCut === 'sources') {
      // Fontes de Saldo: only positive currentBalance generates a slice
      const sources =
        (
          dashboard as typeof dashboard & {
            sources: BalanceSourceDistributionItem[]
          }
        ).sources ?? []
      const positiveSources = sources.filter((s) => s.currentBalance > 0)
      return positiveSources
        .map((s) => ({
          id: s.sourceId,
          name: s.name,
          value: s.currentBalance,
        }))
        .sort(
          (a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'),
        )
    } else if (distributionCut === 'envelopes') {
      const itemsWithValue = dashboard.envelopes
        .filter((e) => e.planned > 0)
        .map((e) => ({
          id: e.envelopeId,
          name: e.name,
          value: e.planned,
          marker: overItems.envelopes.has(e.envelopeId)
            ? ('Estourou' as const)
            : undefined,
          markerClass: overItems.envelopes.has(e.envelopeId)
            ? 'text-rose-600'
            : undefined,
        }))
      // Sort by value desc, then name pt-BR
      return itemsWithValue.sort(
        (a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'),
      )
    } else {
      const itemsWithValue = dashboard.incomes
        .filter((i) => i.planned > 0)
        .map((i) => ({
          id: i.incomeId,
          name: i.name,
          value: i.planned,
        }))
      // Sort by value desc, then name pt-BR
      return itemsWithValue.sort(
        (a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'),
      )
    }
  }

  const distributionItems = buildDistributionItems()
  const distributionTotal = distributionItems.reduce(
    (sum, item) => sum + item.value,
    0,
  )
  const distributionDonutAriaLabel =
    distributionCut === 'sources'
      ? 'Distribuição do Saldo Atual por Fonte de Saldo'
      : distributionCut === 'envelopes'
        ? 'Distribuição do Valor Previsto por Envelope'
        : 'Distribuição do Valor Previsto por Receita'
  const distributionEmptyMessage =
    distributionCut === 'sources'
      ? (
          dashboard as typeof dashboard & {
            sources: BalanceSourceDistributionItem[]
          }
        ).sources?.length === 0
        ? 'Nenhuma Fonte de Saldo ativa.'
        : 'Nenhuma Fonte de Saldo ativa tem saldo positivo.'
      : distributionCut === 'envelopes'
        ? dashboard.envelopes.length === 0
          ? 'Nenhum Envelope ativo neste período.'
          : 'Nenhum Envelope ativo tem Valor Previsto neste período.'
        : dashboard.incomes.length === 0
          ? 'Nenhuma Receita ativa neste período.'
          : 'Nenhuma Receita ativa tem Valor Previsto neste período.'

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Dashboard
        </h2>
      </div>

      {/* Resumo financeiro como seção recolhível com grid 3x3 */}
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
              Balanço Planejado é o diferença entre receitas e envelopes
              previstos.
            </p>
            <p>
              Receitas realizadas são as entradas que efetivamente ocorreram.
            </p>
            <p>Gastos realizados são os saídas registradas nos envelopes.</p>
            <p>
              Balanço Realizado é a diferença entre receitas e gastos
              realizados.
            </p>
          </InfoHint>
        }
      >
        <section
          aria-label="Resumo financeiro"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-5"
        >
          {/* Linha 1 (Caixa) */}
          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Saldo Atual Total"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saldo Atual Total
            </dt>
            <dd
              className={`mt-1 text-2xl font-bold tabular-nums ${signToneClass(dashboard.totalCurrentBalance)}`}
            >
              {formatBRL(dashboard.totalCurrentBalance)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Soma das Fontes de Saldo ativas
            </p>
          </article>

          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Folga vs. Saldo Mínimo"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Folga vs. Saldo Mínimo
            </dt>
            <dd
              className={`mt-1 text-2xl font-bold tabular-nums ${deficitToneClass(dashboard.totalFolga)}`}
            >
              {formatBRL(dashboard.totalFolga)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Margem acima da reserva mínima
            </p>
          </article>

          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Disponível dos Envelopes"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Disponível dos Envelopes
            </dt>
            <dd
              className={`mt-1 text-2xl font-bold tabular-nums ${deficitToneClass(dashboard.totalAvailableEnvelopes)}`}
            >
              {formatBRL(dashboard.totalAvailableEnvelopes)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Restante livre para alocar nos envelopes
            </p>
          </article>

          {/* Linha 2 (Plano) */}
          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Receitas previstas"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Receitas previstas
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {formatBRL(dashboard.totalPlannedIncome)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Entradas planejadas para o período
            </p>
          </article>

          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Envelopes previstos"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Envelopes previstos
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {formatBRL(dashboard.totalPlannedEnvelopes)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Meta de alocação nos envelopes no período
            </p>
          </article>

          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Balanço Planejado"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Balanço Planejado
            </dt>
            <dd
              className={`mt-1 text-2xl font-bold tabular-nums ${signToneClass(dashboard.plannedBalance)}`}
            >
              {formatBRL(dashboard.plannedBalance)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Capacidade planejada de poupança
            </p>
          </article>

          {/* Linha 3 (Realizado) */}
          <article
            className="rounded-xl bg-emerald-50 p-4"
            data-testid="card-Receitas realizadas"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Receitas realizadas
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
              {formatBRL(dashboard.totalRealizedIncome)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Entradas confirmadas no período
            </p>
          </article>

          <article
            className="rounded-xl bg-rose-50 p-4"
            data-testid="card-Gastos realizados"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-rose-700">
              Gastos realizados
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
              {formatBRL(dashboard.totalSpentEnvelopes)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              Saídas efetivadas nos envelopes no período
            </p>
          </article>

          <article
            className="rounded-xl bg-slate-50 p-4"
            data-testid="card-Balanço Realizado"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Balanço Realizado
            </dt>
            <dd
              className={`mt-1 text-2xl font-bold tabular-nums ${signToneClass(dashboard.realizedBalance)}`}
            >
              {formatBRL(dashboard.realizedBalance)}
            </dd>
            <p className="mt-1 text-xs text-slate-500">Sobra real no período</p>
          </article>
        </section>
      </Disclosure>

      {/* Previsto × Realizado com Disclosure */}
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
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Receitas
              </h4>

              {filteredIncomes.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  {dashboard.incomes.length === 0
                    ? 'Nenhuma Receita ativa neste período.'
                    : hideZeroRealized
                      ? 'Todas as receitas têm realizado zerado no período.'
                      : 'Nenhuma Receita ativa neste período.'}
                </p>
              ) : (
                <div className="mt-3 space-y-5 max-h-[48rem] overflow-y-auto pr-1">
                  {filteredIncomes.map((income) => {
                    const isOver = isExcedente(income.planned, income.realized)
                    return (
                      <div key={income.incomeId}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span
                            className={`font-medium truncate ${isOver ? 'text-emerald-700 font-bold' : 'text-slate-900'}`}
                          >
                            {income.name}
                            {isOver && (
                              <span className="ml-2 text-xs text-emerald-700 whitespace-nowrap">
                                (acima do previsto)
                              </span>
                            )}
                          </span>
                          <span
                            className={`tabular-nums whitespace-nowrap ${isOver ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}
                          >
                            {formatBRL(income.realized)} de{' '}
                            {formatBRL(income.planned)}
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <ProgressBar
                            planned={income.planned}
                            realized={income.realized}
                            kind="income"
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Envelopes
              </h4>

              {filteredEnvelopes.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  {dashboard.envelopes.length === 0
                    ? 'Nenhum Envelope ativo neste período.'
                    : hideZeroRealized
                      ? 'Todos os envelopes têm gasto zerado no período.'
                      : 'Nenhum Envelope ativo neste período.'}
                </p>
              ) : (
                <div className="mt-3 space-y-5 max-h-[48rem] overflow-y-auto pr-1">
                  {filteredEnvelopes.map((envelope) => (
                    <div key={envelope.envelopeId}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span
                          className={`font-medium truncate ${envelope.overBudget ? 'text-rose-600 font-bold' : 'text-slate-900'}`}
                        >
                          {envelope.name}
                          {envelope.overBudget && (
                            <span className="ml-2 text-xs text-rose-600 whitespace-nowrap">
                              (acima do orçamento)
                            </span>
                          )}
                        </span>
                        <span
                          className={`tabular-nums whitespace-nowrap ${envelope.overBudget ? 'text-rose-600 font-bold' : 'text-slate-500'}`}
                        >
                          {formatBRL(envelope.spent)} de{' '}
                          {formatBRL(envelope.planned)}
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <ProgressBar
                          planned={envelope.planned}
                          realized={envelope.spent}
                          kind="envelope"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </Disclosure>

      {/* Distribuição com Disclosure */}
      <Disclosure
        id="distribution"
        title="Distribuição"
        hint={
          `Como o total está distribuído entre os itens ativos.\n` +
          (distributionCut === 'sources'
            ? 'Fontes de Saldo ativas: participação de cada uma no saldo positivo total.'
            : distributionCut === 'envelopes'
              ? 'Envelopes ativos: participação de cada Envelope no total previsto.'
              : 'Receitas ativas: participação de cada Receita no total previsto.')
        }
        defaultOpen
        ariaLabel="Distribuição"
      >
        <div className="p-5">
          {/* Seletor de recorte */}
          <fieldset
            aria-label="Recorte da distribuição"
            className="inline-flex rounded-lg bg-slate-100 p-1 mb-4 border-0"
          >
            <button
              type="button"
              aria-pressed={distributionCut === 'sources'}
              onClick={() => setDistributionCut('sources')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                distributionCut === 'sources'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fontes de Saldo
            </button>
            <button
              type="button"
              aria-pressed={distributionCut === 'incomes'}
              onClick={() => setDistributionCut('incomes')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                distributionCut === 'incomes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Receitas
            </button>
            <button
              type="button"
              aria-pressed={distributionCut === 'envelopes'}
              onClick={() => setDistributionCut('envelopes')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                distributionCut === 'envelopes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Envelopes
            </button>
          </fieldset>

          {distributionCut === 'sources' ? (
            <>
              <DistributionChart
                items={distributionItems}
                total={distributionTotal}
                donutAriaLabel={distributionDonutAriaLabel}
                emptyMessage={distributionEmptyMessage}
                hideList
              />
              {(
                dashboard as typeof dashboard & {
                  sources: BalanceSourceDistributionItem[]
                }
              ).sources?.length ? (
                <SourcesDistributionList
                  dashboard={
                    dashboard as typeof dashboard & {
                      sources: BalanceSourceDistributionItem[]
                    }
                  }
                  distributionTotal={distributionTotal}
                />
              ) : null}
            </>
          ) : (
            <DistributionChart
              items={distributionItems}
              total={distributionTotal}
              donutAriaLabel={distributionDonutAriaLabel}
              emptyMessage={distributionEmptyMessage}
            />
          )}
        </div>
      </Disclosure>

      {/* Alertas prioritários com Disclosure */}
      <Disclosure
        id="alerts"
        title="Alertas prioritários"
        hint="Envelopes estourados e Fontes abaixo do mínimo."
      >
        <div className="p-5">
          {!hasAlerts ? (
            <p className="mt-3 text-sm text-slate-500">
              Nenhum alerta: tudo dentro do plano.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {dashboard.envelopeOverages.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-rose-700">
                    Envelopes estourados
                  </h4>
                  <ul className="mt-2 space-y-1">
                    {dashboard.envelopeOverages.map((alert) => (
                      <li
                        key={alert.envelopeId}
                        className="text-sm text-rose-700"
                      >
                        {alert.name} —{' '}
                        <span className="font-semibold tabular-nums">
                          {formatBRL(alert.overBudget)}
                        </span>{' '}
                        acima do orçamento
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {dashboard.sourceDeficits.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-rose-700">
                    Fontes abaixo do mínimo
                  </h4>
                  <ul className="mt-2 space-y-1">
                    {dashboard.sourceDeficits.map((alert) => (
                      <li
                        key={alert.sourceId}
                        className="text-sm text-rose-700"
                      >
                        {alert.name} —{' '}
                        <span className="font-semibold tabular-nums">
                          {formatBRL(alert.deficit)}
                        </span>{' '}
                        abaixo do mínimo
                      </li>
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
