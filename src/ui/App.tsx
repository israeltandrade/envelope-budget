import { useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { BackupService } from '../application/backup-service'
import type { DashboardService } from '../application/dashboard-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { BalanceSourcesPage } from './BalanceSourcesPage'
import { BackupPage } from './BackupPage'
import { DashboardPage } from './DashboardPage'
import { ExtratoPage } from './ExtratoPage'
import { MovementsPage } from './MovementsPage'
import { PlanPage } from './PlanPage'

type TabId =
  | 'sources'
  | 'movements'
  | 'envelopes'
  | 'extrato'
  | 'dashboard'
  | 'backup'

interface Tab {
  id: TabId
  label: string
}

const TABS: readonly Tab[] = [
  { id: 'sources', label: 'Fontes de Saldo' },
  { id: 'envelopes', label: 'Receitas e Envelopes' },
  { id: 'movements', label: 'Movimentações' },
  { id: 'extrato', label: 'Extrato' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'backup', label: 'Backup' },
]

interface AppProps {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
}

export function App({
  service,
  movementsService,
  planService,
  dashboardService,
  deletionService,
  backupService,
}: AppProps) {
  const [activeTab, setActiveTab] = useState<TabId>('sources')

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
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
        {activeTab === 'sources' && (
          <BalanceSourcesPage
            service={service}
            deletionService={deletionService}
          />
        )}
        {activeTab === 'movements' && (
          <MovementsPage
            service={movementsService}
            sourcesService={service}
            planService={planService}
            onOpenExtrato={() => setActiveTab('extrato')}
          />
        )}
        {activeTab === 'envelopes' && (
          <PlanPage service={planService} deletionService={deletionService} />
        )}
        {activeTab === 'extrato' && (
          <ExtratoPage
            service={movementsService}
            sourcesService={service}
            planService={planService}
            deletionService={deletionService}
          />
        )}
        {activeTab === 'dashboard' && (
          <DashboardPage service={dashboardService} />
        )}
        {activeTab === 'backup' && <BackupPage service={backupService} />}
      </main>
    </div>
  )
}
