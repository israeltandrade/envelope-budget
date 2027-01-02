import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { BackupService } from '../application/backup-service'
import type { DashboardService } from '../application/dashboard-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { ResetService } from '../application/reset-service'
import type { BackupFilePort, RuntimeInfoPort } from '../runtime/ports'
import {
  AppHeaderContext,
  useAppHeaderOffset,
  type ActivePageSection,
  type AppHeaderContextValue,
} from './appHeader'
import { FocusModeContext, type FocusModeContextValue } from './focusMode'
import { getCommandRegistry } from '../core/CommandRegistry'
import { useCommandRegistry } from './useCommandRegistry'
import {
  registerDefaultCommands,
  DefaultCommandIds,
} from '../core/defaultShortcuts'
import { ThemeProvider, useTheme } from './theme'
import { WHEEL_COOLDOWN_MS, resolveWheelAction } from './sectionNavigation'
import { BackupModal } from './BackupModal'
import { ResetModal } from './ResetModal'
import { PlanPage } from './PlanPage'
import { MovementsPage } from './MovementsPage'
import { DashboardPage } from './DashboardPage'
import type { ToolboxNotesService } from '../application/toolbox-notes-service'
import type { ToolboxNoteKind } from '../domain/toolbox-note'
import { ToolboxNotesContext } from './toolboxNotesContext'
import { Toolbox } from './Toolbox'
import { ToolboxCompacta } from './ToolboxCompacta'
import { CompactNoteDialog } from './CompactNoteDialog'
import {
  CompactToolboxContext,
  type CompactToolboxState,
} from './compactToolboxContext'
import type { NoteEditorContentHandle } from './NoteEditorContent'
import { useViewportProfile } from './useViewportProfile'
import { RuntimeInfoContext } from './runtimeInfoContext'

type TabId = 'plan' | 'movements' | 'dashboard'

interface Tab {
  id: TabId
  label: string
  /** A aba publica seções no `SectionNavigator`. */
  hasSections: boolean
}

const TABS: readonly Tab[] = [
  { id: 'plan', label: 'Fontes e planejamento', hasSections: true },
  { id: 'movements', label: 'Movimentações', hasSections: true },
  { id: 'dashboard', label: 'Dashboard', hasSections: true },
]

interface AppShortcutsProps {
  openBackup: () => void
  openReset: () => void
  toggleFocusMode: () => void
  toggleCompactNote: (note: ToolboxNoteKind) => void
}

/**
 * Instala o handler global de teclado do CommandRegistry e registra os
 * comandos padrão (Q9) com os callbacks da UI. Vive dentro do ThemeProvider
 * para que `Ctrl+D` use o toggle de tema real (fora do provider, `useTheme`
 * devolve o fallback no-op). O cleanup desregistra os comandos para que
 * remounts (StrictMode, testes) não disparem conflito de duplicidade.
 */
function AppShortcuts({
  openBackup,
  openReset,
  toggleFocusMode,
  toggleCompactNote,
}: AppShortcutsProps) {
  const { toggleTheme } = useTheme()
  useCommandRegistry()

  useEffect(() => {
    const registry = getCommandRegistry()
    registerDefaultCommands(
      {
        [DefaultCommandIds.BACKUP_OPEN]: openBackup,
        [DefaultCommandIds.RESET_OPEN]: openReset,
        [DefaultCommandIds.FOCUS_TOGGLE]: toggleFocusMode,
        [DefaultCommandIds.THEME_TOGGLE]: toggleTheme,
        [DefaultCommandIds.NOTE_GENERAL_OPEN]: () =>
          toggleCompactNote('general'),
        [DefaultCommandIds.NOTE_TAB_OPEN]: () => toggleCompactNote('tab'),
        [DefaultCommandIds.NOTE_SECTION_OPEN]: () =>
          toggleCompactNote('section'),
      },
      registry,
    )
    return () => {
      for (const id of Object.values(DefaultCommandIds)) {
        registry.unregister(id)
      }
    }
  }, [openBackup, openReset, toggleFocusMode, toggleTheme, toggleCompactNote])

  return null
}

interface AppProps {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
  resetService: ResetService
  toolboxNotesService: ToolboxNotesService
  /** Port de entrega de arquivos para o modal de backup. */
  backupFile: BackupFilePort
  /** Port de informações de runtime (triplo versionamento). */
  runtimeInfo: RuntimeInfoPort
}

/**
 * Revela a aba ativa em overflow horizontal da faixa de abas, sem tocar no
 * eixo vertical: `scrollIntoView({ block: 'nearest', inline: 'nearest' })`
 * só rola quando a aba ativa está fora da visão horizontal do `<ul>`.
 */
function revealActiveTab(nav: HTMLElement | null): void {
  if (nav === null) return
  const list = nav.querySelector<HTMLUListElement>('ul')
  if (list === null) return

  const activeButton = list.querySelector<HTMLButtonElement>(
    '[aria-current="page"]',
  )
  if (activeButton === null) return

  const listRect = list.getBoundingClientRect()
  const buttonRect = activeButton.getBoundingClientRect()

  const isLeftVisible = buttonRect.left >= listRect.left
  const isRightVisible = buttonRect.right <= listRect.right

  if (!isLeftVisible || !isRightVisible) {
    activeButton.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

export function App({
  service,
  movementsService,
  planService,
  dashboardService,
  deletionService,
  backupService,
  resetService,
  toolboxNotesService,
  backupFile,
  runtimeInfo,
}: AppProps) {
  const { isShort, isCompactToolbox } = useViewportProfile()
  const [activeTab, setActiveTab] = useState<TabId>('plan')
  const [isBackupOpen, setIsBackupOpen] = useState(false)
  const [isResetOpen, setIsResetOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<ActivePageSection | null>(
    null,
  )
  const [focusMode, setFocusMode] = useState(false)
  const [compactOpenNote, setCompactOpenNote] =
    useState<ToolboxNoteKind | null>(null)
  const [dataVersion, setDataVersion] = useState(0)
  const compactEditorRef = useRef<NoteEditorContentHandle>(null)

  const headerRef = useRef<HTMLElement>(null)
  const headerOffset = useAppHeaderOffset(headerRef)
  const tabsNavRef = useRef<HTMLElement | null>(null)
  const activeTabRef = useRef<TabId>(activeTab)
  const accumulatedRef = useRef(0)
  const cooldownRef = useRef(false)
  const cooldownTimeoutRef = useRef<number | null>(null)
  // Reveal é aplicado depois do commit, quando a nova aba já tem `aria-current`.
  const pendingRevealRef = useRef(false)

  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  // Revela a aba ativa em overflow horizontal só após a navegação por wheel
  // (nunca no mount nem em clique), quando o DOM já reflete a nova aba.
  // biome-ignore lint/correctness/useExhaustiveDependencies: precisamos reagir à mudança de activeTab
  useEffect(() => {
    if (!pendingRevealRef.current) return
    pendingRevealRef.current = false
    revealActiveTab(tabsNavRef.current)
  }, [activeTab])

  const startCooldown = useCallback(() => {
    cooldownRef.current = true
    if (cooldownTimeoutRef.current !== null) {
      window.clearTimeout(cooldownTimeoutRef.current)
    }
    cooldownTimeoutRef.current = window.setTimeout(() => {
      cooldownRef.current = false
      cooldownTimeoutRef.current = null
    }, WHEEL_COOLDOWN_MS)
  }, [])

  const clearCooldown = useCallback(() => {
    if (cooldownTimeoutRef.current !== null) {
      window.clearTimeout(cooldownTimeoutRef.current)
      cooldownTimeoutRef.current = null
    }
    cooldownRef.current = false
  }, [])

  // Única entrada de seleção (clique e wheel): zera a acumulação e limpa o
  // breadcrumb só quando a aba realmente muda (guarda Q4).
  const selectTab = useCallback((nextTab: TabId) => {
    if (nextTab !== activeTabRef.current) {
      setActiveSection(null)
    }
    activeTabRef.current = nextTab
    setActiveTab(nextTab)
    accumulatedRef.current = 0
  }, [])

  useEffect(() => {
    const nav = tabsNavRef.current
    if (nav === null) return

    const handleWheel = (event: WheelEvent) => {
      const currentIndex = TABS.findIndex(
        (tab) => tab.id === activeTabRef.current,
      )
      if (currentIndex < 0) return

      const action = resolveWheelAction({
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        viewportHeight: window.innerHeight,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        atStart: currentIndex <= 0,
        atEnd: currentIndex >= TABS.length - 1,
        cooldownActive: cooldownRef.current,
        scrollLocked: false,
        accumulated: accumulatedRef.current,
      })

      switch (action.type) {
        case 'ignore':
        case 'release':
          accumulatedRef.current = 0
          return
        case 'consume':
          accumulatedRef.current = 0
          event.preventDefault()
          // Renova o cooldown para absorver rebots/inércia encadeados.
          startCooldown()
          return
        case 'accumulate':
          accumulatedRef.current = action.accumulated
          event.preventDefault()
          return
        case 'navigate': {
          const targetIndex =
            action.direction === 'next'
              ? Math.min(currentIndex + action.steps, TABS.length - 1)
              : Math.max(currentIndex - action.steps, 0)
          const nextTab = TABS[targetIndex]?.id
          if (nextTab === undefined) return
          accumulatedRef.current = 0
          event.preventDefault()
          startCooldown()
          // Q2: revela a aba ativa em overflow horizontal no commit seguinte.
          pendingRevealRef.current = true
          selectTab(nextTab)
          return
        }
      }
    }

    nav.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      nav.removeEventListener('wheel', handleWheel)
      clearCooldown()
    }
  }, [clearCooldown, selectTab, startCooldown])

  const activeTabEntry = TABS.find((tab) => tab.id === activeTab) ?? TABS[0]!
  const activeTabLabel = activeTabEntry.label
  const activeTabHasSections = activeTabEntry.hasSections

  const closeCompactNote = useCallback(async () => {
    await compactEditorRef.current?.flush()
    setCompactOpenNote(null)
  }, [])

  const requestCloseCompactNote = useCallback(() => {
    void closeCompactNote()
  }, [closeCompactNote])

  const toggleCompactNote = useCallback(
    (note: ToolboxNoteKind) => {
      if (compactOpenNote === note) {
        void closeCompactNote()
        return
      }
      void (async () => {
        await compactEditorRef.current?.flush()
        setCompactOpenNote(note)
      })()
    },
    [compactOpenNote, closeCompactNote],
  )

  // Ao sair do perfil compacto, fecha a Nota compacta (com flush).
  useEffect(() => {
    if (!isCompactToolbox && compactOpenNote !== null) {
      void closeCompactNote()
    }
  }, [isCompactToolbox, compactOpenNote, closeCompactNote])

  const compactSectionAvailable = activeTabHasSections && activeSection !== null
  const compactVisibleNote =
    compactOpenNote === 'section' && !compactSectionAvailable
      ? null
      : compactOpenNote

  const openBackup = useCallback(() => setIsBackupOpen(true), [])
  const closeBackup = useCallback(() => setIsBackupOpen(false), [])
  const openReset = useCallback(() => setIsResetOpen(true), [])
  const closeReset = useCallback(() => setIsResetOpen(false), [])
  const toggleFocusMode = useCallback(
    () => setFocusMode((current) => !current),
    [],
  )
  const handleResetComplete = useCallback(() => {
    setDataVersion((version) => version + 1)
  }, [])

  const compactToolboxContext = useMemo<CompactToolboxState>(
    () => ({
      openNote: compactOpenNote,
      toggleNote: toggleCompactNote,
      closeNote: requestCloseCompactNote,
    }),
    [compactOpenNote, toggleCompactNote, requestCloseCompactNote],
  )

  const headerContext = useMemo<AppHeaderContextValue>(
    () => ({
      headerOffset,
      activeSection,
      setActiveSection,
      activeTabLabel,
      activeTabId: activeTab,
      openBackup,
      openReset,
    }),
    [
      headerOffset,
      activeSection,
      activeTabLabel,
      activeTab,
      openBackup,
      openReset,
    ],
  )
  const focusContext = useMemo<FocusModeContextValue>(
    () => ({ focusMode, setFocusMode }),
    [focusMode],
  )

  return (
    <ThemeProvider>
      <AppShortcuts
        openBackup={openBackup}
        openReset={openReset}
        toggleFocusMode={toggleFocusMode}
        toggleCompactNote={toggleCompactNote}
      />
      <FocusModeContext.Provider value={focusContext}>
        <AppHeaderContext.Provider value={headerContext}>
          <RuntimeInfoContext.Provider value={{ runtimeInfo }}>
            <ToolboxNotesContext.Provider value={toolboxNotesService}>
              <CompactToolboxContext.Provider value={compactToolboxContext}>
                <div className="min-h-screen">
                  <header
                    ref={headerRef}
                    className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-[#334155] bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur"
                  >
                    <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-3 px-4">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-[#94A3B8]">
                          Envelope Budget
                        </p>
                        <div className="flex min-w-0 items-center gap-4">
                          <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] sm:text-3xl">
                            Finanças por envelopes
                          </h1>
                          {activeSection !== null && (
                            <span className="flex shrink-0 translate-y-[2px] items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600 dark:text-[#94A3B8]">
                              <span
                                aria-hidden="true"
                                className="text-slate-400 dark:text-[#94A3B8]"
                              >
                                ›
                              </span>
                              <span className="translate-y-[1px] leading-none">
                                {activeSection.label}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <nav
                        ref={tabsNavRef}
                        aria-label="Áreas do aplicativo"
                        className="min-w-0"
                      >
                        <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {TABS.map((tab) => {
                            const isActive = tab.id === activeTab
                            return (
                              <li key={tab.id} className="shrink-0">
                                <button
                                  type="button"
                                  aria-current={isActive ? 'page' : undefined}
                                  onClick={() => selectTab(tab.id)}
                                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${
                                    isActive
                                      ? 'bg-slate-900 dark:bg-[#2563EB] font-semibold text-white dark:text-white'
                                      : 'font-medium text-slate-600 dark:text-[#94A3B8] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] dark:hover:text-[#E2E8F0]'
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

                  <ToolboxCompacta
                    activeTabLabel={activeTabLabel}
                    activeSectionLabel={activeSection?.label ?? null}
                  />

                  <main
                    className={`mx-auto max-w-[1360px] px-4 ${
                      isShort ? 'py-4' : 'py-8'
                    }`}
                  >
                    {activeTab === 'plan' && (
                      <PlanPage
                        key={dataVersion}
                        service={planService}
                        sourcesService={service}
                        deletionService={deletionService}
                      />
                    )}
                    {activeTab === 'movements' && (
                      <MovementsPage
                        key={dataVersion}
                        service={movementsService}
                        sourcesService={service}
                        planService={planService}
                        deletionService={deletionService}
                      />
                    )}
                    {activeTab === 'dashboard' && (
                      <DashboardPage
                        key={dataVersion}
                        service={dashboardService}
                      />
                    )}
                  </main>
                  <Toolbox
                    activeTabLabel={activeTabLabel}
                    activeSectionLabel={activeSection?.label ?? null}
                    activeTabId={activeTab}
                    activeSectionId={activeSection?.id ?? null}
                    hasSections={activeTabHasSections}
                    onOpenBackup={openBackup}
                    onOpenReset={openReset}
                  />
                  <BackupModal
                    service={backupService}
                    backupFile={backupFile}
                    isOpen={isBackupOpen}
                    onClose={closeBackup}
                  />
                  <ResetModal
                    service={resetService}
                    backupService={backupService}
                    backupFile={backupFile}
                    isOpen={isResetOpen}
                    onClose={closeReset}
                    onResetComplete={handleResetComplete}
                  />
                  <CompactNoteDialog
                    selectedNote={compactOpenNote}
                    visibleNote={compactVisibleNote}
                    activeTabLabel={activeTabLabel}
                    activeTabId={activeTab}
                    activeSectionLabel={activeSection?.label ?? null}
                    activeSectionId={activeSection?.id ?? null}
                    onClose={requestCloseCompactNote}
                    editorRef={compactEditorRef}
                  />
                </div>
              </CompactToolboxContext.Provider>
            </ToolboxNotesContext.Provider>
          </RuntimeInfoContext.Provider>
        </AppHeaderContext.Provider>
      </FocusModeContext.Provider>
    </ThemeProvider>
  )
}
