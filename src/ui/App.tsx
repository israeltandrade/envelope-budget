import { useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { BalanceSourcesPage } from './BalanceSourcesPage'
import { ExtratoPage } from './ExtratoPage'
import { MovementsPage } from './MovementsPage'
import { PlanPage } from './PlanPage'

type TabId = 'sources' | 'movements' | 'envelopes' | 'extrato' | 'dashboard'

interface Tab {
  id: TabId
  label: string
}

const TABS: readonly Tab[] = [
  { id: 'sources', label: 'Fontes de Saldo' },
  { id: 'movements', label: 'Movimentações' },
  { id: 'envelopes', label: 'Envelopes & Orçamento' },
  { id: 'extrato', label: 'Extrato' },
  { id: 'dashboard', label: 'Dashboard' },
]

interface AppProps {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
}

function Placeholder({ title }: { title: string }) {
  return (
    <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-500">
        Esta área será construída nas próximas fatias do MVP.
      </p>
    </section>
  )
}

export function App({ service, movementsService, planService }: AppProps) {
  const [activeTab, setActiveTab] = useState<TabId>('sources')

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Envelope Budget
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Finanças por envelopes
            </h1>
          </div>

          <nav aria-label="Áreas do aplicativo">
            <ul className="flex flex-wrap gap-2">
              {TABS.map((tab) => {
                const isActive = tab.id === activeTab
                return (
                  <li key={tab.id}>
                    <button
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => setActiveTab(tab.id)}
                      className={
                        isActive
                          ? 'rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white'
                          : 'rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100'
                      }
                    >
                      {tab.label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {activeTab === 'sources' && <BalanceSourcesPage service={service} />}
        {activeTab === 'movements' && (
          <MovementsPage
            service={movementsService}
            sourcesService={service}
            planService={planService}
            onOpenPlan={() => setActiveTab('envelopes')}
          />
        )}
        {activeTab === 'envelopes' && <PlanPage service={planService} />}
        {activeTab === 'extrato' && (
          <ExtratoPage
            service={movementsService}
            sourcesService={service}
            planService={planService}
          />
        )}
        {activeTab === 'dashboard' && <Placeholder title="Dashboard" />}
      </main>
    </div>
  )
}
