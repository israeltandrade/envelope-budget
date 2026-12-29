import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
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
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import {
  ProgressListSection,
  type ProgressListTotals,
} from './ProgressListSection'
import { useFocusedSectionId } from './useFocusIsolation'
import { useFocusMode } from './focusMode'
import {
  ArrowLeftRight,
  ChartColumn,
  ChartPie,
  TriangleAlert,
} from './SectionIcons'
import {
  SectionNavigator,
  type SectionNavigatorHandle,
  type SectionNavigatorItem,
} from './SectionNavigator'
import { SectionWithArrows } from './SectionWithArrows'
import {
  SECTION_PAGE_CLASS,
  SECTION_PAGE_CLASS_SHORT,
} from './sectionNavigation'
import { useEntityList } from './useEntityList'
import { useFocusAnchor } from './useFocusAnchor'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useSectionPage } from './useSectionPage'
import { useViewportProfile } from './useViewportProfile'
import { deficitToneClass, signToneClass } from './signTone'
import {
  ALERT_NUMERIC_COL_CLASS,
  ALERT_TABLE_CLASS,
  TABLE_HEADER_LABEL_CLASS,
} from './tableStyles'

interface DashboardPageProps {
  service: DashboardService
}

const DASHBOARD_SECTIONS: readonly SectionNavigatorItem[] = [
  {
    id: 'financial-summary',
    label: 'Resumo financeiro',
    icon: ChartColumn,
  },
  {
    id: 'previsto-realizado',
    label: 'Previsto × Realizado',
    icon: ArrowLeftRight,
  },
  { id: 'distribution', label: 'Distribuição', icon: ChartPie },
  { id: 'alerts', label: 'Alertas prioritários', icon: TriangleAlert },
]

const SUMMARY_SPECS: readonly SummaryCardSpec[] = [
  {
    key: 'totalCurrentBalance',
    label: 'Saldo atual total',
    value: (s: DashboardSummary) => s.totalCurrentBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.totalCurrentBalance),
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Soma das Fontes de Saldo ativas',
  },
  {
    key: 'totalFolga',
    label: 'Folga vs. saldo mínimo',
    value: (s: DashboardSummary) => s.totalFolga,
    toneClass: (s: DashboardSummary) => deficitToneClass(s.totalFolga),
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Margem acima da reserva mínima',
  },
  {
    key: 'totalAvailableEnvelopes',
    label: 'Disponível dos envelopes',
    value: (s: DashboardSummary) => s.totalAvailableEnvelopes,
    toneClass: (s: DashboardSummary) =>
      deficitToneClass(s.totalAvailableEnvelopes),
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Restante livre para alocar nos envelopes',
  },
  {
    key: 'totalPlannedIncome',
    label: 'Receitas previstas',
    value: (s: DashboardSummary) => s.totalPlannedIncome,
    toneClass: () => 'text-slate-900 dark:text-[#F8FAFC]',
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Entradas planejadas para o período',
  },
  {
    key: 'totalPlannedEnvelopes',
    label: 'Envelopes previstos',
    value: (s: DashboardSummary) => s.totalPlannedEnvelopes,
    toneClass: () => 'text-slate-900 dark:text-[#F8FAFC]',
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Meta de alocação nos envelopes no período',
  },
  {
    key: 'plannedBalance',
    label: 'Balanço planejado',
    value: (s: DashboardSummary) => s.plannedBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.plannedBalance),
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
    description: () => 'Capacidade planejada de poupança',
  },
  {
    key: 'totalRealizedIncome',
    label: 'Receitas realizadas',
    value: (s: DashboardSummary) => s.totalRealizedIncome,
    toneClass: () => 'text-emerald-700 dark:text-[#34D399]',
    bgClass: 'bg-emerald-50 dark:bg-[#34D399]/10',
    description: () => 'Entradas confirmadas no período',
  },
  {
    key: 'totalSpentEnvelopes',
    label: 'Gastos realizados',
    value: (s: DashboardSummary) => s.totalSpentEnvelopes,
    toneClass: () => 'text-rose-700 dark:text-[#FB7185]',
    bgClass: 'bg-rose-50 dark:bg-[#FB7185]/10',
    description: () => 'Saídas efetivadas nos envelopes no período',
  },
  {
    key: 'realizedBalance',
    label: 'Balanço realizado',
    value: (s: DashboardSummary) => s.realizedBalance,
    toneClass: (s: DashboardSummary) => signToneClass(s.realizedBalance),
    bgClass: 'bg-slate-50 dark:bg-[#1E293B]',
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
    label: 'Fontes de saldo',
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

interface AlertGroupProps {
  title: string
  controlsId: string
  bordered?: boolean
  children: ReactNode
  /**
   * Compact paginator rendered below the table, outside the `overflow-x-auto`
   * container (decisão #31). It is hidden along with the table when the
   * group is collapsed and keeps its page state (the group stays mounted).
   */
  pagination?: ReactNode
}

/**
 * One category of the priority alerts. The heading itself is the discreet
 * collapse control: the title and its count stay visible while the table is
 * collapsed (unlike the heavier Disclosure pill used for whole sections).
 */
function AlertGroup({
  title,
  controlsId,
  bordered = false,
  children,
  pagination,
}: AlertGroupProps) {
  const [open, setOpen] = useState(true)

  return (
    <div
      className={
        bordered
          ? 'border-t border-slate-200 dark:border-[#334155] pt-4'
          : undefined
      }
    >
      <h4 className="text-sm font-semibold tracking-wide text-rose-700 dark:text-[#FB7185] tabular-nums">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={controlsId}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex items-center gap-1.5 rounded text-left transition hover:text-rose-800 dark:hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#FB7185] dark:focus-visible:ring-offset-[#0B1120]"
        >
          {title}
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </h4>
      <div id={controlsId} hidden={!open} className="mt-2">
        <div className="overflow-x-auto">{children}</div>
        {pagination}
      </div>
    </div>
  )
}

export function DashboardPage({ service }: DashboardPageProps) {
  const { isShort } = useViewportProfile()
  const [hideZeroRealized, setHideZeroRealized] = useState(true)
  const [distributionCut, setDistributionCut] =
    useState<DistributionCut>('sources')

  const {
    data: summary,
    isLoading,
    loadError,
  } = useEntityList(() => service.getDashboard(), [service])

  // A medição da folga final só entra em vigor com o conteúdo real montado:
  // durante carregamento/erro a página nem é renderizada (sem alvo no DOM),
  // então desabilitamos a medição; quando o conteúdo real monta, o alvo
  // derivado de DASHBOARD_SECTIONS muda de null para o último id e o efeito
  // mede o DOM real (com ResizeObserver para alterações de altura).
  const dashboardSectionIds = useMemo(
    () => DASHBOARD_SECTIONS.map((section) => section.id),
    [],
  )
  // Isolamento do Modo foco (T2): apenas a seção focada fica visível como
  // conteúdo principal; as demais permanecem no DOM, ocultas sem
  // `display:none`. Sem provider de Modo foco, `focusedSectionId` é null.
  const focusedSectionId = useFocusedSectionId(dashboardSectionIds)
  const { focusMode } = useFocusMode()

  const { pageRef, trailingStyleFor, trailingBlockStyleFor } = useSectionPage({
    sections: DASHBOARD_SECTIONS,
    measure: summary !== null && loadError === null,
    focusedSectionId,
  })
  useFocusAnchor({
    focusedSectionId,
    firstSectionId: DASHBOARD_SECTIONS[0]?.id ?? null,
  })

  // Transição de fade entre seções (T3): estados espelhados do
  // SectionNavigator para aplicar opacidade nos Disclosures durante a troca.
  const [fadePhase, setFadePhase] = useState<'idle' | 'out' | 'in'>('idle')
  const [exitingSectionId, setExitingSectionId] = useState<string | null>(null)
  const [enteringSectionId, setEnteringSectionId] = useState<string | null>(
    null,
  )
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    DASHBOARD_SECTIONS[0]?.id ?? null,
  )
  const sectionNavigatorRef = useRef<SectionNavigatorHandle>(null)

  const handleFadeChange = useCallback(
    ({
      phase,
      exitingSectionId: exiting,
      enteringSectionId: entering,
    }: {
      phase: 'idle' | 'out' | 'in'
      exitingSectionId: string | null
      enteringSectionId: string | null
    }) => {
      // O fade entre seções só ocorre no Modo foco; em modo normal o
      // SectionNavigator não notifica fases e nada fica opaco.
      if (!focusMode) return
      setFadePhase(phase)
      setExitingSectionId(exiting)
      setEnteringSectionId(entering)
    },
    [focusMode],
  )

  const handleActiveChange = useCallback((activeId: string | null) => {
    setActiveSectionId(activeId)
  }, [])

  const sectionFadeStyle = useCallback(
    (id: string): CSSProperties => {
      // Em modo normal não há fade: nada fica com opacidade 0.
      if (!focusMode) return {}
      if (fadePhase === 'out' && exitingSectionId === id) {
        return { opacity: 0 }
      }
      if (fadePhase === 'in' && enteringSectionId === id) {
        return { opacity: 0 }
      }
      return {}
    },
    [fadePhase, exitingSectionId, enteringSectionId, focusMode],
  )

  const handleArrowNavigate = useCallback((id: string) => {
    sectionNavigatorRef.current?.navigateToSection(id)
  }, [])

  // Paginação compacta (decisão #31): estado de página independente por
  // subseção de Alertas — o toggle de recolher preserva a página.
  const alertPageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const overagePaged = usePagedRows(
    summary?.envelopeOverages ?? [],
    alertPageSize,
  )
  const deficitPaged = usePagedRows(
    summary?.sourceDeficits ?? [],
    alertPageSize,
  )

  if (isLoading && summary === null) {
    return (
      <p className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
        Carregando…
      </p>
    )
  }

  if (loadError !== null) {
    return (
      <p
        role="alert"
        className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-5 py-8 text-sm text-rose-700 dark:text-[#FB7185]"
      >
        {loadError}
      </p>
    )
  }

  const dashboard = summary
  if (dashboard === null) {
    return null
  }

  // Totalizadores do cabeçalho (decisão #31): soma do conjunto geral ativo —
  // invariável ao filtro "Ocultar sem realização" e à paginação.
  const incomeTotals: ProgressListTotals = dashboard.incomes.reduce(
    (acc, income) => ({
      planned: acc.planned + income.planned,
      realized: acc.realized + income.realized,
    }),
    { planned: 0, realized: 0 },
  )
  const envelopeTotals: ProgressListTotals = dashboard.envelopes.reduce(
    (acc, envelope) => ({
      planned: acc.planned + envelope.planned,
      realized: acc.realized + envelope.spent,
    }),
    { planned: 0, realized: 0 },
  )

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
    <>
      <SectionNavigator
        sections={DASHBOARD_SECTIONS}
        ariaLabel="Seções do Dashboard"
        ref={sectionNavigatorRef}
        onFadeChange={handleFadeChange}
        onActiveChange={handleActiveChange}
      />
      <div
        ref={pageRef}
        className={isShort ? SECTION_PAGE_CLASS_SHORT : SECTION_PAGE_CLASS}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2
              className={`text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]${focusMode && isShort ? ' sr-only' : ''}`}
            >
              Dashboard
            </h2>
            {!(focusMode && isShort) && (
              <InfoHint label="Sobre o Dashboard">
                <p>
                  Visão consolidada do período atual: saldo das fontes ativas,
                  valores planejados e realizados no mesmo recorte.
                </p>
                <p>
                  O balanço (planejado ou realizado) é a diferença entre
                  receitas e envelopes/gastos.
                </p>
                <p>Cada card traz a definição curta do próprio valor.</p>
              </InfoHint>
            )}
          </div>
        </div>

        <div className="space-y-10">
          {/* Resumo financeiro — FinancialSummarySection */}
          <SectionWithArrows
            sectionId="financial-summary"
            previous={undefined}
            next={DASHBOARD_SECTIONS[1]}
            isActive={activeSectionId === 'financial-summary'}
            hidden={
              focusedSectionId !== null &&
              focusedSectionId !== 'financial-summary'
            }
            style={trailingBlockStyleFor('financial-summary')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="financial-summary"
              title="Resumo financeiro"
              hint={`Período: ${formatPeriodLabel(dashboard.period)}`}
              defaultOpen
              visuallyHidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'financial-summary'
              }
              style={{
                ...trailingStyleFor('financial-summary'),
                ...sectionFadeStyle('financial-summary'),
              }}
            >
              <div className="p-5">
                <FinancialSummarySection
                  summary={dashboard}
                  specs={SUMMARY_SPECS}
                />
              </div>
            </Disclosure>
          </SectionWithArrows>

          {/* Previsto × Realizado — ProgressListSection */}
          <SectionWithArrows
            sectionId="previsto-realizado"
            previous={DASHBOARD_SECTIONS[0]}
            next={DASHBOARD_SECTIONS[2]}
            isActive={activeSectionId === 'previsto-realizado'}
            hidden={
              focusedSectionId !== null &&
              focusedSectionId !== 'previsto-realizado'
            }
            style={trailingBlockStyleFor('previsto-realizado')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="previsto-realizado"
              title="Previsto × Realizado"
              hint="Comparação entre valores planejados e realizados."
              visuallyHidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'previsto-realizado'
              }
              style={{
                ...trailingStyleFor('previsto-realizado'),
                ...sectionFadeStyle('previsto-realizado'),
              }}
              action={
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideZeroRealized}
                    onChange={(e) => setHideZeroRealized(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-[#334155] text-emerald-600 dark:text-[#34D399] focus:ring-emerald-500 dark:focus:ring-[#34D399]"
                    aria-label="Ocultar sem realização"
                  />
                  <span>Ocultar sem realização</span>
                </label>
              }
            >
              <div className="p-5">
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Decisão #31: alternar o filtro volta à página 1 (remount). */}
                  <ProgressListSection
                    key={hideZeroRealized ? 'filter-on' : 'filter-off'}
                    title="Receitas"
                    subtitle="Planejado vs. realizado de cada receita no período."
                    totals={incomeTotals}
                    realizedLabel="Realizado"
                    items={filteredIncomes.map((i) => ({
                      id: i.incomeId,
                      name: i.name,
                      planned: i.planned,
                      realized: i.realized,
                    }))}
                    emptyMessage={
                      dashboard.incomes.length === 0 || !hideZeroRealized
                        ? 'Nenhuma Receita ativa neste período.'
                        : 'Todas as receitas têm realizado zerado no período.'
                    }
                  />
                  <div className="lg:border-l lg:border-slate-200 dark:lg:border-[#334155] lg:pl-6">
                    <ProgressListSection
                      key={hideZeroRealized ? 'filter-on' : 'filter-off'}
                      title="Envelopes"
                      subtitle="Planejado vs. gasto efetivo de cada envelope no período."
                      totals={envelopeTotals}
                      realizedLabel="Gasto"
                      items={filteredEnvelopes.map((e) => ({
                        id: e.envelopeId,
                        name: e.name,
                        planned: e.planned,
                        realized: e.spent,
                      }))}
                      emptyMessage={
                        dashboard.envelopes.length === 0 || !hideZeroRealized
                          ? 'Nenhum Envelope ativo neste período.'
                          : 'Todos os envelopes têm gasto zerado no período.'
                      }
                    />
                  </div>
                </div>
              </div>
            </Disclosure>
          </SectionWithArrows>

          {/* Distribuição — DistributionChart with core data */}
          <SectionWithArrows
            sectionId="distribution"
            previous={DASHBOARD_SECTIONS[1]}
            next={DASHBOARD_SECTIONS[3]}
            isActive={activeSectionId === 'distribution'}
            hidden={
              focusedSectionId !== null && focusedSectionId !== 'distribution'
            }
            style={trailingBlockStyleFor('distribution')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="distribution"
              title="Distribuição"
              hint={`Como o total está distribuído entre os itens ativos.\n${cutConfig.hintLine}`}
              defaultOpen
              ariaLabel="Distribuição"
              visuallyHidden={
                focusedSectionId !== null && focusedSectionId !== 'distribution'
              }
              style={{
                ...trailingStyleFor('distribution'),
                ...sectionFadeStyle('distribution'),
              }}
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
                      className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-slate-100 dark:bg-[#1E293B] p-1 border-0"
                    >
                      {DISTRIBUTION_CUT_ORDER.map((cut) => {
                        const isActive = distributionCut === cut
                        return (
                          <button
                            key={cut}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => setDistributionCut(cut)}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] sm:px-3.5 ${
                              isActive
                                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-[#F8FAFC] shadow-sm'
                                : 'text-slate-600 dark:text-[#E2E8F0] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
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
          </SectionWithArrows>

          {/* Alertas prioritários */}
          <SectionWithArrows
            sectionId="alerts"
            previous={DASHBOARD_SECTIONS[2]}
            next={undefined}
            isActive={activeSectionId === 'alerts'}
            hidden={focusedSectionId !== null && focusedSectionId !== 'alerts'}
            style={trailingBlockStyleFor('alerts')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="alerts"
              title="Alertas prioritários"
              hint={alertSummary}
              style={{
                ...trailingStyleFor('alerts'),
                ...sectionFadeStyle('alerts'),
              }}
              visuallyHidden={
                focusedSectionId !== null && focusedSectionId !== 'alerts'
              }
              titleAdornment={
                <span
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                    hasAlerts
                      ? 'bg-rose-50 text-rose-800 dark:bg-[#FB7185]/10 dark:text-[#FB7185]'
                      : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#E2E8F0]'
                  }`}
                >
                  {formatAlertCount(
                    totalAlerts,
                    'alerta ativo',
                    'alertas ativos',
                  )}
                </span>
              }
            >
              <div className="p-5">
                {!hasAlerts ? (
                  <p className="mt-3 text-sm text-slate-500 dark:text-[#94A3B8]">
                    Nenhum alerta: tudo dentro do plano.
                  </p>
                ) : (
                  <div className="mt-3 space-y-4">
                    {envelopeOveragesCount > 0 && (
                      <AlertGroup
                        title={`Envelopes estourados (${envelopeOveragesCount})`}
                        controlsId="alerts-envelopes-table"
                        pagination={
                          <Pagination
                            compact
                            label="Paginação da tabela de Envelopes estourados"
                            page={overagePaged.currentPage}
                            totalPages={overagePaged.totalPages}
                            totalRows={envelopeOveragesCount}
                            pageStart={overagePaged.pageStart}
                            pageSize={alertPageSize}
                            onChange={overagePaged.setPage}
                          />
                        }
                      >
                        <table
                          className={ALERT_TABLE_CLASS}
                          aria-label="Envelopes estourados"
                        >
                          <colgroup>
                            <col />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                          </colgroup>
                          <thead>
                            <tr>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-left`}
                              >
                                Envelope
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Gasto
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Previsto
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Estouro
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-[#334155]">
                            {overagePaged.pageRows.map((alert) => (
                              <tr key={alert.envelopeId}>
                                <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-[#F8FAFC] break-words">
                                  {alert.name}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-[#E2E8F0]">
                                  {formatBRL(alert.spent)}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-[#E2E8F0]">
                                  {formatBRL(alert.plannedAmount)}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums text-rose-700 dark:text-[#FB7185]">
                                  {formatBRL(alert.overBudget)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </AlertGroup>
                    )}

                    {sourceDeficitsCount > 0 && (
                      <AlertGroup
                        title={`Fontes abaixo do mínimo (${sourceDeficitsCount})`}
                        controlsId="alerts-sources-table"
                        bordered={envelopeOveragesCount > 0}
                        pagination={
                          <Pagination
                            compact
                            label="Paginação da tabela de Fontes abaixo do mínimo"
                            page={deficitPaged.currentPage}
                            totalPages={deficitPaged.totalPages}
                            totalRows={sourceDeficitsCount}
                            pageStart={deficitPaged.pageStart}
                            pageSize={alertPageSize}
                            onChange={deficitPaged.setPage}
                          />
                        }
                      >
                        <table
                          className={ALERT_TABLE_CLASS}
                          aria-label="Fontes abaixo do mínimo"
                        >
                          <colgroup>
                            <col />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                            <col className={ALERT_NUMERIC_COL_CLASS} />
                          </colgroup>
                          <thead>
                            <tr>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-left`}
                              >
                                Fonte
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Saldo atual
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Saldo mínimo
                              </th>
                              <th
                                scope="col"
                                className={`${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-4 py-2 text-right`}
                              >
                                Abaixo do mínimo
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-[#334155]">
                            {deficitPaged.pageRows.map((alert) => (
                              <tr key={alert.sourceId}>
                                <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-[#F8FAFC] break-words">
                                  {alert.name}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-[#E2E8F0]">
                                  {formatBRL(alert.currentBalance)}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-[#E2E8F0]">
                                  {formatBRL(alert.minimumBalance)}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums text-rose-700 dark:text-[#FB7185]">
                                  {formatBRL(alert.deficit)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </AlertGroup>
                    )}
                  </div>
                )}
              </div>
            </Disclosure>
          </SectionWithArrows>
        </div>
      </div>
    </>
  )
}
