import { useEffect, useState } from 'react'

import type { DashboardService } from '../application/dashboard-service'
import type { DashboardSummary } from '../core/dashboard'
import { formatBRL, type Cents } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { AllocationChart } from './AllocationChart'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'

interface DashboardPageProps {
  service: DashboardService
}

/** Positivo é verde, negativo é vermelho, zero é neutro. */
function valueClass(value: Cents): string {
  if (value < 0) {
    return 'text-rose-600'
  }
  if (value > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-600'
}

/** Disponível zerado é envelope consumido, ainda não estourado. */
function availableClass(value: Cents): string {
  return value < 0 ? 'text-rose-600' : 'text-emerald-600'
}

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

/** Realizado x previsto: verde acima, vermelho abaixo, neutro na exatidão. */
function realizedClass(realized: Cents, planned: Cents): string {
  if (realized > planned) {
    return 'text-rose-600 font-bold'
  }
  return 'text-slate-600'
}

export function DashboardPage({ service }: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    service
      .getDashboard()
      .then((dashboard) => {
        if (!cancelled) {
          setSummary(dashboard)
          setLoadError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(error))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [service])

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
  const overItems = new Set(dashboard.envelopeOverages.map((o) => o.envelopeId))

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h2>
          <InfoHint label="Sobre o Dashboard">
            <p>Saldo Atual Total soma o saldo corrente das Fontes ativas.</p>
            <p>Folga é esse saldo menos a soma dos Saldos Mínimos.</p>
            <p>
              Entradas e Envelopes comparam o realizado de{' '}
              {formatPeriodLabel(dashboard.period)} com o previsto.
            </p>
            <p>
              Balanço Planejado é o previsto das Receitas menos o previsto dos
              Envelopes.
            </p>
            <p>
              Alocação dos Envelopes e das Receitas mostra o peso de cada item
              no total previsto ou realizado.
            </p>
            <p>
              Alertas destacam Envelopes estourados e Fontes abaixo do mínimo.
            </p>
          </InfoHint>
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Saldo Atual Total
          </dt>
          <dd
            className={`mt-1 text-2xl font-bold tabular-nums ${valueClass(dashboard.totalCurrentBalance)}`}
          >
            {formatBRL(dashboard.totalCurrentBalance)}
          </dd>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Folga vs. Saldo Mínimo
          </dt>
          <dd
            className={`mt-1 text-2xl font-bold tabular-nums ${valueClass(dashboard.totalFolga)}`}
          >
            {formatBRL(dashboard.totalFolga)}
          </dd>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Entradas (Realizado vs. Previsto)
          </dt>
          <dd
            className={`mt-1 text-2xl font-bold tabular-nums ${realizedClass(dashboard.totalRealizedIncome, dashboard.totalPlannedIncome)}`}
          >
            {formatBRL(dashboard.totalRealizedIncome)}
          </dd>
          <p className="mt-1 text-xs text-slate-500">
            Previsto: {formatBRL(dashboard.totalPlannedIncome)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Envelopes (Disponível vs. Orçado)
          </dt>
          <dd
            className={`mt-1 text-2xl font-bold tabular-nums ${availableClass(dashboard.totalAvailableEnvelopes)}`}
          >
            {formatBRL(dashboard.totalAvailableEnvelopes)}
          </dd>
          <p className="mt-1 text-xs text-slate-500">
            Orçado: {formatBRL(dashboard.totalPlannedEnvelopes)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Balanço Planejado
          </dt>
          <dd
            className={`mt-1 text-2xl font-bold tabular-nums ${valueClass(dashboard.plannedBalance)}`}
          >
            {formatBRL(dashboard.plannedBalance)}
          </dd>
        </div>
      </dl>

      <section
        aria-labelledby="dashboard-chart-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3
          id="dashboard-chart-title"
          className="text-lg font-semibold text-slate-900"
        >
          Previsto × Realizado
        </h3>

        <div className="mt-4 grid gap-6 lg:grid-cols-2">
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
                {dashboard.incomes.map((income) => (
                  <div key={income.incomeId}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span
                        className={`font-medium ${income.realized > income.planned ? 'text-rose-600 font-bold' : 'text-slate-900'}`}
                      >
                        {income.name}
                        {income.realized > income.planned && (
                          <span className="ml-2 text-xs text-rose-600">
                            (acima do previsto)
                          </span>
                        )}
                      </span>
                      <span
                        className={`tabular-nums ${income.realized > income.planned ? 'text-rose-600 font-bold' : 'text-slate-500'}`}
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
                        tone={income.realized > income.planned ? 'bad' : 'ok'}
                      />
                    </div>
                  </div>
                ))}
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
                        className={`font-medium ${envelope.spent > envelope.planned ? 'text-rose-600 font-bold' : 'text-slate-900'}`}
                      >
                        {envelope.name}
                        {envelope.spent > envelope.planned && (
                          <span className="ml-2 text-xs text-rose-600">
                            (acima do orçamento)
                          </span>
                        )}
                      </span>
                      <span
                        className={`tabular-nums ${envelope.spent > envelope.planned ? 'text-rose-600 font-bold' : 'text-slate-500'}`}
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
                        tone={envelope.spent > envelope.planned ? 'bad' : 'ok'}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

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
        overItems={overItems}
        overLabel="Estourou"
      />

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
        overItems={overItems}
        overLabel="Acima do previsto"
      />

      <section
        aria-labelledby="alerts-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3 id="alerts-title" className="text-lg font-semibold text-slate-900">
          Alertas prioritários
        </h3>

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
                    <li key={alert.sourceId} className="text-sm text-rose-700">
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
      </section>
    </div>
  )
}
