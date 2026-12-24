import { useMemo, useRef, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { BackupService } from '../application/backup-service'
import type { DashboardService } from '../application/dashboard-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import {
  AppHeaderContext,
  useAppHeaderOffset,
  type ActivePageSection,
  type AppHeaderContextValue,
} from './appHeader'
import { BackupPage } from './BackupPage'
import { DashboardPage } from './DashboardPage'
import { MovementsPage } from './MovementsPage'
import { PlanPage } from './PlanPage'

type TabId = 'plan' | 'movements' | 'dashboard' | 'backup'

interface Tab {
  id: TabId
  label: string
}

const TABS: readonly Tab[] = [
  { id: 'plan', label: 'Fontes e planejamento' },
  { id: 'movements', label: 'Movimentações' },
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
  const [activeTab, setActiveTab] = useState<TabId>('plan')
  const [activeSection, setActiveSection] = useState<ActivePageSection | null>(
    null,
  )
  const headerRef = useRef<HTMLElement>(null)
  const headerOffset = useAppHeaderOffset(headerRef)
  const headerContext = useMemo<AppHeaderContextValue>(
    () => ({ headerOffset, activeSection, setActiveSection }),
    [headerOffset, activeSection],
  )

  return (
    <AppHeaderContext.Provider value={headerContext}>
      <div className="min-h-screen">
        <header
          ref={headerRef}
          className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/95 backdrop-blur"
        >
          <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-3 px-4">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                Envelope Budget
              </p>
              <div className="flex min-w-0 items-center gap-4">
                <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Finanças por envelopes
                </h1>
                {activeSection !== null && (
                  <span className="flex shrink-0 translate-y-[2px] items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600">
                    <span aria-hidden="true" className="text-slate-400">
                      ›
                    </span>
                    <span className="translate-y-[1px] leading-none">
                      {activeSection.label}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <nav aria-label="Áreas do aplicativo" className="min-w-0">
              <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {TABS.map((tab) => {
                  const isActive = tab.id === activeTab
                  return (
                    <li key={tab.id} className="shrink-0">
                      <button
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => {
                          if (tab.id !== activeTab) setActiveSection(null)
                          setActiveTab(tab.id)
                        }}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${
                          isActive
                            ? 'bg-slate-900 font-semibold text-white'
                            : 'font-medium text-slate-600 transition hover:bg-slate-100'
                        }`}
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

        <main className="mx-auto max-w-[1360px] px-4 py-8">
          {activeTab === 'plan' && (
            <PlanPage
              service={planService}
              sourcesService={service}
              deletionService={deletionService}
            />
          )}
          {activeTab === 'movements' && (
            <MovementsPage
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
    </AppHeaderContext.Provider>
  )
}
