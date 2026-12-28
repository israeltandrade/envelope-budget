import {
  forwardRef,
  useCallback,
  useEffect,
  useState,
  useImperativeHandle,
  useMemo,
  useRef,
  type MouseEvent,
} from 'react'

import { useAppHeaderContext } from './appHeader'
import { useViewportProfile } from './useViewportProfile'
import { useFocusMode } from './focusMode'
import {
  DARK_TOOL_ICON,
  NOTE_TOOL_ICONS,
  TOOLBOX_NOTE_LABELS,
  toolboxNoteSubtitle,
  toolboxNoteTitle,
  ToolboxToolIcon,
} from './toolboxTools'
import { Dialog } from './Dialog'
import type { ToolboxNoteKind } from '../domain/toolbox-note'
import {
  NoteEditorContent,
  type NoteEditorContentHandle,
} from './NoteEditorContent'
import { Eye, EyeOff } from './SectionIcons'
import type { SectionIconComponent } from './SectionIcons'
import {
  SECTION_ANCHOR_OFFSET_PX,
  WHEEL_COOLDOWN_MS,
  navigateToPageTop,
  navigateToSection as navigateToSectionTarget,
  resolveWheelAction,
} from './sectionNavigation'
import { useActiveSection } from './useActiveSection'
import { useSectionFade, type FadePhase } from './useSectionFade'

export const COMPACT_NOTE_DIALOG_ID = 'toolbox-compacto-nota'

export interface SectionNavigatorItem {
  id: string
  label: string
  icon: SectionIconComponent
}

export interface SectionNavigatorProps {
  sections: readonly SectionNavigatorItem[]
  /** Contêiner rolável real; `null`/omitido usa a `window`. */
  root?: Element | null
  activeTabLabel?: string
  activeSectionLabel?: string | null
  /** Altura do cabeçalho fixo descontada da viewport (default: altura real do header no App, com fallback SECTION_ANCHOR_OFFSET_PX). */
  offsetTop?: number
  ariaLabel?: string
  /**
   * Notifica a página sobre cada fase da transição de fade entre seções,
   * para que ela espelhe `exitingSectionId`/`enteringSectionId` e anime as
   * opacidades dos Disclosures. Chamado dentro de handlers de evento
   * (clique/wheel/setas) e dos timeouts da transição, então as atualizações
   * são lotadas com a própria navegação.
   */
  onFadeChange?: (state: {
    phase: FadePhase
    exitingSectionId: string | null
    enteringSectionId: string | null
  }) => void
  /**
   * Notifica a página sempre que a seção ativa muda (clique, wheel, setas
   * ou scrollspy), para que ela possa renderizar as setas discretas
   * anterior/próxima da seção agora ativa.
   */
  onActiveChange?: (activeId: string | null) => void
}

/** Controle imperativo exposto às setas discretas das páginas. */
export interface SectionNavigatorHandle {
  /** Id da seção atualmente ativa (mesmo do `aria-current` dos links). */
  activeId: string | null
  /** Fase atual da transição de fade entre seções. */
  phase: FadePhase
  /** Navega para a seção `id` com fade (mesmo padrão de clique/wheel). */
  navigateToSection: (id: string) => void
  /** Id da seção saindo durante o fade out (fase `out`). */
  exitingSectionId: string | null
  /** Id da seção entrando durante o fade in (fase `in`). */
  enteringSectionId: string | null
}

const LINK_CLASS =
  'group flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none min-[1872px]:min-h-0 min-[1872px]:w-full'

const COMPACT_TOOL_BUTTON_CLASS =
  'relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none'
const COMPACT_TOOL_BUTTON_IDLE =
  'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
const COMPACT_TOOL_BUTTON_PRESSED =
  'border-slate-900 bg-slate-900 text-white shadow-sm'
const COMPACT_TOOL_BUTTON_DISABLED =
  'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-300'

const CIRCLE_CLASS =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition motion-reduce:transition-none'

const SectionNavigator = forwardRef<
  SectionNavigatorHandle,
  SectionNavigatorProps
>(
  (
    {
      sections,
      root = null,
      offsetTop,
      ariaLabel = 'Seções da página',
      onFadeChange,
      onActiveChange,
    },
    ref,
  ) => {
    const navRef = useRef<HTMLElement | null>(null)
    const sectionsRef = useRef(sections)
    sectionsRef.current = sections
    const headerContext = useAppHeaderContext()
    const { focusMode, setFocusMode } = useFocusMode()
    const resolvedOffsetTop =
      offsetTop ?? headerContext?.headerOffset ?? SECTION_ANCHOR_OFFSET_PX

    const sectionIds = useMemo(
      () => sections.map((section) => section.id),
      [sections],
    )
    const { activeId, activeIdRef, beginNavigation, isNavigationLocked } =
      useActiveSection({
        sectionIds,
        root,
        offsetTop: resolvedOffsetTop,
        suspended: focusMode,
      })

    const fade = useSectionFade()
    const onFadeChangeRef = useRef(onFadeChange)
    onFadeChangeRef.current = onFadeChange

    // Espelho do estado atual, atualizado a cada render, para que o handle
    // imperativo (estável) nunca leia activeId/phase/fade obsoletos.
    const fadeStateRef = useRef<{
      activeId: string | null
      phase: FadePhase
      exitingSectionId: string | null
      enteringSectionId: string | null
    }>({
      activeId: null,
      phase: 'idle',
      exitingSectionId: null,
      enteringSectionId: null,
    })
    fadeStateRef.current = {
      activeId,
      phase: fade.phase,
      exitingSectionId: fade.exitingSectionId,
      enteringSectionId: fade.enteringSectionId,
    }

    const onActiveChangeRef = useRef(onActiveChange)
    onActiveChangeRef.current = onActiveChange
    useEffect(() => {
      onActiveChangeRef.current?.(activeId)
    }, [activeId])

    const activeSection =
      activeId === null
        ? null
        : (sections.find((section) => section.id === activeId) ?? null)
    // A seção ativa permanece no breadcrumb em qualquer posição de rolagem
    // (inclusive a 1ª seção no topo absoluto); só fica `null` quando não há
    // seção ativa ou em abas sem `SectionNavigator` (Backup).
    const headerSection = activeSection
    const { isCompactToolbox } = useViewportProfile()
    const [openNote, setOpenNote] = useState<ToolboxNoteKind | null>(null)
    const [darkMode, setDarkMode] = useState(false)
    const editorRef = useRef<NoteEditorContentHandle>(null)
    // Flush (await) antes de fechar o modal — garantia de persistência
    // (ADR-0013); o unmount cancela o debounce restante.
    const closeNote = useCallback(async () => {
      await editorRef.current?.flush()
      setOpenNote(null)
    }, [])
    const headerSectionId = headerSection?.id ?? null
    const headerSectionLabel = headerSection?.label ?? null

    // Sem seção ativa (ex.: seção condicional que sumiu) a Nota da seção não
    // tem conteúdo: fecha o modal aberto (após flush) em vez de exibir um
    // editor inútil.
    useEffect(() => {
      if (openNote === 'section' && headerSectionId === null) {
        void closeNote()
      }
    }, [openNote, headerSectionId, closeNote])
    const activeTabLabel = headerContext?.activeTabLabel ?? ''
    const activeTabId = headerContext?.activeTabId ?? ''
    const activeSectionLabel = headerSectionLabel
    const setActiveSection = headerContext?.setActiveSection ?? null
    const lastPublishedSectionRef = useRef<
      { id: string; label: string } | null | undefined
    >(undefined)

    useEffect(() => {
      if (setActiveSection === null) return
      const next =
        headerSectionId === null || headerSectionLabel === null
          ? null
          : { id: headerSectionId, label: headerSectionLabel }
      const previous = lastPublishedSectionRef.current
      if (
        previous !== undefined &&
        previous?.id === next?.id &&
        previous?.label === next?.label
      ) {
        return
      }
      lastPublishedSectionRef.current = next
      setActiveSection(next)
    }, [headerSectionId, headerSectionLabel, setActiveSection])

    useEffect(() => {
      if (setActiveSection === null) return
      return () => {
        lastPublishedSectionRef.current = undefined
        setActiveSection(null)
      }
    }, [setActiveSection])

    const cooldownRef = useRef(false)
    const cooldownTimeoutRef = useRef<number | null>(null)
    const accumulatedRef = useRef(0)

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

    const goToSection = useCallback(
      (id: string) => {
        beginNavigation(id)
        if (sectionsRef.current[0]?.id === id) {
          navigateToPageTop(id)
        } else {
          navigateToSectionTarget(id)
        }
      },
      [beginNavigation],
    )

    const notifyFade = useCallback(
      (
        phase: FadePhase,
        exitingSectionId: string | null,
        enteringSectionId: string | null,
      ) => {
        onFadeChangeRef.current?.({
          phase,
          exitingSectionId,
          enteringSectionId,
        })
      },
      [],
    )

    /**
     * Única entrada de navegação (clique, wheel e setas discretas):
     * aplica a troca de seção de forma imediata (activeId + scroll, esperado
     * síncrono) e dispara a transição visual de fade.
     */
    const navigateToSectionWithFade = useCallback(
      (id: string) => {
        const currentId = activeIdRef.current
        const exitingId = currentId === id ? null : currentId
        goToSection(id)
        // O fade entre seções é exclusivo do Modo foco: em modo normal a
        // troca é imediata e não há fase de `out` nem de `in`, então não
        // há opacidade transitória nas seções.
        if (focusMode) {
          fade.startFade(exitingId, id, notifyFade, {
            fadeInOnly: true,
          })
        }
      },
      [fade, goToSection, notifyFade, activeIdRef, focusMode],
    )

    // Expõe `navigateToSection` (fade) e o estado de fade para as setas
    // discretas e para as páginas aplicarem opacity nos Disclosures.
    useImperativeHandle(
      ref,
      () => ({
        get activeId() {
          return fadeStateRef.current.activeId
        },
        get phase() {
          return fadeStateRef.current.phase
        },
        navigateToSection: (id: string) => navigateToSectionWithFade(id),
        get exitingSectionId() {
          return fadeStateRef.current.exitingSectionId
        },
        get enteringSectionId() {
          return fadeStateRef.current.enteringSectionId
        },
      }),
      [navigateToSectionWithFade],
    )

    const goToSectionBySteps = useCallback(
      (steps: number, direction: 'previous' | 'next') => {
        const ids = sectionsRef.current.map((section) => section.id)
        if (ids.length === 0) return

        const currentIndex = activeIdRef.current
          ? ids.indexOf(activeIdRef.current)
          : 0
        const index = Math.max(currentIndex, 0)
        const targetIndex = direction === 'next' ? index + steps : index - steps
        const clampedIndex = Math.max(0, Math.min(targetIndex, ids.length - 1))
        const targetId = ids[clampedIndex]
        if (targetId === undefined) return

        navigateToSectionWithFade(targetId)
      },
      [activeIdRef, navigateToSectionWithFade],
    )

    const navigateByDirection = useCallback(
      (direction: 'previous' | 'next', steps = 1): boolean => {
        if (steps <= 0) return false
        goToSectionBySteps(steps, direction)
        return true
      },
      [goToSectionBySteps],
    )

    // Wheel local: listener não-passivo apenas no <nav>, nunca em window/document.
    useEffect(() => {
      const nav = navRef.current
      if (nav === null) return

      const handleWheel = (event: WheelEvent) => {
        const ids = sectionsRef.current.map((section) => section.id)
        if (ids.length === 0) return

        const currentIndex = activeIdRef.current
          ? ids.indexOf(activeIdRef.current)
          : 0
        const index = Math.max(currentIndex, 0)
        const action = resolveWheelAction({
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaMode: event.deltaMode,
          viewportHeight: window.innerHeight,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          atStart: index <= 0,
          atEnd: index >= ids.length - 1,
          cooldownActive: cooldownRef.current,
          scrollLocked: isNavigationLocked(),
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
            // Renova o cooldown para absorver rebotes/inércia encadeados do
            // mesmo gesto e impedir uma segunda navegação no mesmo tick.
            startCooldown()
            return
          case 'accumulate':
            accumulatedRef.current = action.accumulated
            event.preventDefault()
            return
          case 'navigate':
            accumulatedRef.current = 0
            event.preventDefault()
            startCooldown()
            navigateByDirection(action.direction, action.steps)
            return
        }
      }

      nav.addEventListener('wheel', handleWheel, { passive: false })
      return () => {
        nav.removeEventListener('wheel', handleWheel)
        if (cooldownTimeoutRef.current !== null) {
          window.clearTimeout(cooldownTimeoutRef.current)
          cooldownTimeoutRef.current = null
        }
      }
    }, [activeIdRef, isNavigationLocked, navigateByDirection, startCooldown])

    const handleClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
      // #hash/histórico não são alterados (app sem roteador; decisão no DESIGN.md).
      event.preventDefault()
      accumulatedRef.current = 0
      navigateToSectionWithFade(id)
    }

    if (!isCompactToolbox) {
      return (
        <nav
          ref={navRef}
          aria-label={ariaLabel}
          className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur xl:inset-x-auto xl:right-[max(1rem,calc(25vw_-_452px))] xl:top-1/2 xl:bottom-auto xl:w-60 xl:-translate-y-1/2 xl:rounded-2xl xl:border xl:bg-white/95 xl:p-2 xl:shadow-lg"
        >
          <ul className="flex gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex-col xl:overflow-visible">
            {sections.map((section) => {
              const isActive = section.id === activeId
              const Icon = section.icon
              return (
                <li key={section.id} className="shrink-0 xl:w-full">
                  <a
                    href={`#${section.id}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(event) => handleClick(event, section.id)}
                    className={`${LINK_CLASS} ${
                      isActive
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`${CIRCLE_CLASS} ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 group-hover:border-slate-300 group-hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span
                      className={`min-w-0 flex-1 whitespace-nowrap truncate ${
                        isActive ? 'font-semibold' : 'font-medium'
                      }`}
                    >
                      {section.label}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      )
    }

    return (
      <nav
        ref={navRef}
        aria-label={ariaLabel}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur"
      >
        <div className="flex items-center justify-between gap-2">
          <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((section) => {
              const isActive = section.id === activeId
              const Icon = section.icon
              return (
                <li key={section.id} className="shrink-0">
                  <a
                    href={`#${section.id}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(event) => handleClick(event, section.id)}
                    className={`${LINK_CLASS} ${
                      isActive
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`${CIRCLE_CLASS} ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 group-hover:border-slate-300 group-hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span
                      className={`min-w-0 flex-1 whitespace-nowrap truncate ${
                        isActive ? 'font-semibold' : 'font-medium'
                      }`}
                    >
                      {section.label}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              className={`${COMPACT_TOOL_BUTTON_CLASS} ${
                focusMode
                  ? COMPACT_TOOL_BUTTON_PRESSED
                  : COMPACT_TOOL_BUTTON_IDLE
              }`}
              aria-label="Modo foco"
              title="Modo foco"
              aria-pressed={focusMode}
              onClick={() => setFocusMode((pressed) => !pressed)}
            >
              {focusMode ? <Eye /> : <EyeOff />}
            </button>
            {(Object.keys(TOOLBOX_NOTE_LABELS) as ToolboxNoteKind[]).map(
              (note) => {
                const label = TOOLBOX_NOTE_LABELS[note]
                const isOpen = openNote === note
                const isDisabled =
                  note === 'section' && headerSectionId === null
                return (
                  <button
                    key={note}
                    type="button"
                    className={`${COMPACT_TOOL_BUTTON_CLASS} ${
                      isDisabled
                        ? COMPACT_TOOL_BUTTON_DISABLED
                        : isOpen
                          ? COMPACT_TOOL_BUTTON_PRESSED
                          : COMPACT_TOOL_BUTTON_IDLE
                    }`}
                    aria-label={label}
                    title={label}
                    aria-expanded={isOpen}
                    disabled={isDisabled}
                    onClick={() => {
                      if (isDisabled) return
                      if (openNote === note) {
                        void closeNote()
                        return
                      }
                      void (async () => {
                        await editorRef.current?.flush()
                        setOpenNote(note)
                      })()
                    }}
                  >
                    <ToolboxToolIcon>{NOTE_TOOL_ICONS[note]}</ToolboxToolIcon>
                  </button>
                )
              },
            )}
            <button
              type="button"
              className={`${COMPACT_TOOL_BUTTON_CLASS} ${
                darkMode
                  ? COMPACT_TOOL_BUTTON_PRESSED
                  : COMPACT_TOOL_BUTTON_IDLE
              }`}
              aria-label="Tema escuro"
              title="Tema escuro"
              aria-pressed={darkMode}
              onClick={() => setDarkMode((pressed) => !pressed)}
            >
              <ToolboxToolIcon>{DARK_TOOL_ICON}</ToolboxToolIcon>
            </button>
          </div>
        </div>
        {openNote !== null && (
          <Dialog
            id={COMPACT_NOTE_DIALOG_ID}
            title={TOOLBOX_NOTE_LABELS[openNote]}
            subtitle={
              toolboxNoteSubtitle(
                openNote,
                activeTabLabel,
                activeSectionLabel,
              ) ?? undefined
            }
            titleAriaLabel={toolboxNoteTitle(
              openNote,
              activeTabLabel,
              activeSectionLabel,
            )}
            onClose={() => {
              void closeNote()
            }}
            className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  void closeNote()
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none"
              >
                Fechar
              </button>
            </div>
            <NoteEditorContent
              ref={editorRef}
              note={openNote}
              activeTabLabel={activeTabLabel}
              activeTabId={activeTabId}
              activeSectionLabel={activeSectionLabel}
              activeSectionId={headerSectionId}
            />
          </Dialog>
        )}
      </nav>
    )
  },
)

export { SectionNavigator }
export {
  SCROLL_LOCK_FALLBACK_MS,
  SECTION_ANCHOR_OFFSET_PX,
  SECTION_PAGE_CLASS,
  WHEEL_COOLDOWN_MS,
  WHEEL_THRESHOLD_PX,
} from './sectionNavigation'
