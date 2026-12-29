import type { DashboardSummary } from '../core/dashboard'
import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'

export interface SummaryCardSpec {
  key: string
  label: string
  value: (summary: DashboardSummary) => Cents
  toneClass: (summary: DashboardSummary) => string
  bgClass: string
  description: (summary: DashboardSummary) => string
}

interface FinancialSummarySectionProps {
  summary: DashboardSummary
  specs: readonly SummaryCardSpec[]
}

function formatValue(value: Cents, label: string): string {
  // Percent cards have labels containing '%'
  if (label.includes('%')) {
    return `${value.toFixed(1).replace('.', ',')}%`
  }
  return formatBRL(value).replace(/\u00a0/g, ' ')
}

export function FinancialSummarySection({
  summary,
  specs,
}: FinancialSummarySectionProps) {
  return (
    <section
      data-testid="financial-summary-grid"
      className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Resumo financeiro"
    >
      {specs.map((spec) => {
        const rawValue = spec.value(summary)
        const formattedValue = formatValue(rawValue, spec.label)
        const tone = spec.toneClass(summary)
        // Mapear key para o data-testid esperado pelos testes legados
        const testIdMap: Record<string, string> = {
          totalCurrentBalance: 'card-Saldo atual total',
          totalFolga: 'card-Folga vs. saldo mínimo',
          totalAvailableEnvelopes: 'card-Disponível dos envelopes',
          totalPlannedIncome: 'card-Receitas previstas',
          totalPlannedEnvelopes: 'card-Envelopes previstos',
          plannedBalance: 'card-Balanço planejado',
          totalRealizedIncome: 'card-Receitas realizadas',
          totalSpentEnvelopes: 'card-Gastos realizados',
          realizedBalance: 'card-Balanço realizado',
        }
        return (
          <article
            key={spec.key}
            data-testid={testIdMap[spec.key]}
            className={`${spec.bgClass} rounded-xl p-4 flex flex-col`}
          >
            <dt className="text-sm font-medium text-slate-600 dark:text-[#E2E8F0]">
              {spec.label}
            </dt>
            <dd className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>
              {formattedValue}
            </dd>
            <p className="mt-2 text-xs text-slate-600 dark:text-[#E2E8F0]">
              {spec.description(summary)}
            </p>
          </article>
        )
      })}
    </section>
  )
}
