import type { DashboardService } from '../application/dashboard-service'
import { formatBRL, type Cents } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { isExcedente } from '../core/plan'
import { Disclosure } from './Disclosure'
import { AllocationChart } from './AllocationChart'
import { InfoHint } from './InfoHint'
import { useEntityList } from './useEntityList'
import { deficitToneClass, signToneClass } from './signTone'

interface BarProps {
  label: string
  value: Cents
  max: Cents
  tone: 'planned' | 'ok' | 'bad'
}

/** Plain horizontal bar (no chart library): value is always visible as text. */
function Bar({ label, value, max, tone }: BarProps) {
  const scale = max > 0 ? Number(value) / max : 0
  const width = `${Math.min(Math.max(scale, 0), 1) * 100}%`
  const toneClass =
    tone === 'planned'
      ? 'bg-slate-400'
      : tone === 'bad'
        ? 'bg-rose-500'
        : 'bg-emerald-500'

  return (
    <div className="grid grid-cols-[5rem_1fr_auto] items-center gap-2 text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-slate-200">
        <span
          aria-hidden="true"
          className={`block h-full rounded-full ${toneClass}`}
          style={{ width }}
        />
      </span>
      <span className="tabular-nums text-slate-600">{formatBRL(value)}</span>
    </div>
  )
}

interface DashboardPageProps {
  service: DashboardService
}

export function DashboardPage({ service }: DashboardPageProps) {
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
            <p className="mt-1 text-xs text-slate-500">
              Sobra real no período
            </p>
          </article>
        </section>
      </Disclosure>

      {/* Previsto × Realizado com Disclosure */}
      <Disclosure
        id="previsto-realizado"
        title="Previsto × Realizado"
        hint="Comparação entre valores planejados e realizados."
      >
        <div className="p-5">
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Receitas
              </h4>

              {dashboard.incomes.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Nenhuma Receita ativa neste período.
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  {dashboard.incomes.map((income) => {
                    const isOver = isExcedente(income.planned, income.realized)
                    return (
                      <div key={income.incomeId}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span
                            className={`font-medium ${isOver ? 'text-emerald-700 font-bold' : 'text-slate-900'}`}
                          >
                            {income.name}
                            {isOver && (
                              <span className="ml-2 text-xs text-emerald-700">
                                (acima do previsto)
                              </span>
                            )}
                          </span>
                          <span
                            className={`tabular-nums ${isOver ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}
                          >
                            {formatBRL(income.realized)} de{' '}
                            {formatBRL(income.planned)}
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1.5">
                          <Bar
                            label="Previsto"
                            value={income.planned}
                            max={Math.max(income.planned, income.realized, 1)}
                            tone="planned"
                          />
                          <Bar
                            label="Realizado"
                            value={income.realized}
                            max={Math.max(income.planned, income.realized, 1)}
                            tone={isOver ? 'ok' : 'ok'}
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

              {dashboard.envelopes.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Nenhum Envelope ativo neste período.
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  {dashboard.envelopes.map((envelope) => (
                    <div key={envelope.envelopeId}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span
                          className={`font-medium ${envelope.overBudget ? 'text-rose-600 font-bold' : 'text-slate-900'}`}
                        >
                          {envelope.name}
                          {envelope.overBudget && (
                            <span className="ml-2 text-xs text-rose-600">
                              (acima do orçamento)
                            </span>
                          )}
                        </span>
                        <span
                          className={`tabular-nums ${envelope.overBudget ? 'text-rose-600 font-bold' : 'text-slate-500'}`}
                        >
                          {formatBRL(envelope.spent)} de{' '}
                          {formatBRL(envelope.planned)}
                        </span>
                      </div>
                      <div className="mt-1.5 space-y-1.5">
                        <Bar
                          label="Previsto"
                          value={envelope.planned}
                          max={Math.max(envelope.planned, envelope.spent, 1)}
                          tone="planned"
                        />
                        <Bar
                          label="Gasto"
                          value={envelope.spent}
                          max={Math.max(envelope.planned, envelope.spent, 1)}
                          tone={envelope.overBudget ? 'bad' : 'ok'}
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
