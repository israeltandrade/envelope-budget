import { useState } from 'react'
import type { DashboardService } from '../application/dashboard-service'
import { formatBRL, type Cents } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { formatPercent } from '../domain/percent'
import { isExcedente } from '../core/plan'
import { Disclosure } from './Disclosure'
import { AllocationChart } from './AllocationChart'
import { InfoHint } from './InfoHint'
import { useEntityList } from './useEntityList'
import { deficitToneClass, signToneClass } from './signTone'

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
 * - Gradação da barra: azul claro até 50%, amarelo entre 50% e 75%, verde acima de 75%.
 * - Caso especial: Envelope acima de 100% fica vermelho (Estouro); Receita acima
 *   de 100% fica verde forte (Excedente é o espelho positivo do Estouro).
 * - Previsto === 0 com realizado > 0: barra cheia com "100%+" (realização sem previsão).
 * - Previsto === 0 e realizado === 0: barra vazia com "—".
 */
function ProgressBar({ planned, realized, kind }: ProgressBarProps) {
  const isIncome = kind === 'income'

  // Cálculo seguro do percentual (sem NaN/Infinity)
  let pct: number
  let displayPct: string
  let isOver = false
  let noPlanned = false

  if (planned === 0) {
    if (realized === 0) {
      pct = 0
      displayPct = '—'
    } else {
      // Realizado sem previsão: indica realização sem base de comparação
      pct = 100
      displayPct = '100%+'
      isOver = true
      noPlanned = true
    }
  } else {
    pct = (Number(realized) / Number(planned)) * 100
    // formatPercent aceita frações > 1 e produz o valor exato com "%"
    // (ex.: 1.255 → "125,5%", 1.852 → "185,2%", 0.986 → "98,6%")
    displayPct = formatPercent(pct / 100)
    isOver = pct > 100
  }

  const fillWidth = `${Math.min(pct, 100)}%`

  // Gradação da cor da barra pelo progresso; estouro tem caso especial por tipo
  const barColorClass = isOver
    ? isIncome
      ? 'bg-emerald-600' // Excedente de Receita: meta cumprida/superada
      : 'bg-rose-600' // Estouro de Envelope: gasto acima do orçamento
    : pct > 75
      ? 'bg-emerald-500' // Acima de 75%: próximo/na meta
      : pct > 50
        ? 'bg-amber-400' // Entre 50% e 75%: atenção
        : 'bg-sky-400' // Até 50%: início do progresso

  // Texto do percentual: neutro no fluxo normal; destaque quando sem previsão
  // (o Estouro/Excedente já é comunicado pela cor da barra e pelo selo do título)
  const pctTextClass = noPlanned
    ? isIncome
      ? 'text-emerald-700 font-bold'
      : 'text-rose-600 font-bold'
    : 'text-slate-600'

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2 text-xs">
      <span className="h-2 overflow-hidden rounded-full bg-slate-200">
        <span
          aria-hidden="true"
          className={`block h-full rounded-full ${barColorClass}`}
          style={{ width: fillWidth }}
        />
      </span>
      <span className={`tabular-nums ${pctTextClass} whitespace-nowrap`}>
        {displayPct}
      </span>
    </div>
  )
}

interface DashboardPageProps {
  service: DashboardService
}

export function DashboardPage({ service }: DashboardPageProps) {
  // Estado do filtro "Ocultar sem realização" — deve vir antes de early returns
  const [hideZeroRealized, setHideZeroRealized] = useState(true)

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

  // Filtra e ordena alfabeticamente
  const filteredIncomes = dashboard.incomes
    .filter((income) => !hideZeroRealized || income.realized !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const filteredEnvelopes = dashboard.envelopes
    .filter((envelope) => !hideZeroRealized || envelope.spent !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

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

      {/* Alocação dos Envelopes com Disclosure */}
      <Disclosure
        id="envelope-allocation"
        title="Alocação dos Envelopes"
        hint="Participação de cada Envelope no total planejado."
      >
        <div className="p-5">
          <AllocationChart
            titleId="dashboard-allocation-title"
            title="Alocação dos Envelopes"
            description="Como o total está distribuído entre os Envelopes ativos."
            items={dashboard.envelopes.map((envelope) => ({
              id: envelope.envelopeId,
              name: envelope.name,
              planned: envelope.planned,
              realized: envelope.spent,
            }))}
            labels={{ planned: 'Previsto', realized: 'Gasto' }}
            empty={{
              planned: 'Nenhum valor previsto nos Envelopes ativos.',
              realized: 'Nenhum gasto registrado nos Envelopes ativos.',
            }}
            noun="Envelope"
            plural="dos Envelopes"
            realizedAriaNoun="gasta"
            overItems={overItems.envelopes}
            overLabel="Estourou"
          />
        </div>
      </Disclosure>

      {/* Alocação das Receitas com Disclosure */}
      <Disclosure
        id="income-allocation"
        title="Alocação das Receitas"
        hint="Participação de cada Receita no total planejado."
      >
        <div className="p-5">
          <AllocationChart
            titleId="dashboard-income-allocation-title"
            title="Alocação das Receitas"
            description="Como o total está distribuído entre as Receitas ativas."
            items={dashboard.incomes.map((income) => ({
              id: income.incomeId,
              name: income.name,
              planned: income.planned,
              realized: income.realized,
            }))}
            labels={{ planned: 'Previsto', realized: 'Realizado' }}
            empty={{
              planned: 'Nenhum valor previsto nas Receitas ativas.',
              realized: 'Nenhum valor realizado nas Receitas ativas.',
            }}
            noun="Receita"
            plural="das Receitas"
            realizedAriaNoun="realizada"
            overItems={overItems.incomes}
            overLabel="Acima do previsto"
          />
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
