import { useEffect, useState } from 'react'

import type { DashboardService } from '../application/dashboard-service'
import type { DashboardSummary } from '../core/dashboard'
import { formatBRL, type Cents } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import { errorMessage } from './errors'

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

/** Realizado x previsto: verde acima, vermelho abaixo, neutro na exatidão. */
function realizedClass(realized: Cents, planned: Cents): string {
  if (realized > planned) {
    return 'text-emerald-600'
  }
  if (realized < planned) {
    return 'text-rose-600'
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
    dashboard.envelopeOverages.length > 0 ||
    dashboard.sourceDeficits.length > 0

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Dashboard
        </h2>
        <p className="text-sm text-slate-500">
          Saldos de caixa acumulados das Fontes ativas; plano e realizado do
          período {formatPeriodLabel(dashboard.period)}.
        </p>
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
                    <li key={alert.envelopeId} className="text-sm text-rose-700">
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
