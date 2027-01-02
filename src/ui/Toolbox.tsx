import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { Eye, EyeOff } from './SectionIcons'
import { useFocusMode } from './focusMode'
import { useTheme } from './theme'
import {
  BACKUP_TOOL_ICON,
  DARK_TOOL_ICON,
  DIAGNOSTIC_TOOL_ICON,
  NOTE_TOOL_ICONS,
  RESET_TOOL_ICON,
  TOOLBOX_NOTE_LABELS,
  toolboxNoteSubtitle,
  toolboxNoteTitle,
  ToolboxToolIcon,
} from './toolboxTools'
import type { ToolboxNoteKind } from '../domain/toolbox-note'
import {
  NoteEditorContent,
  type NoteEditorContentHandle,
} from './NoteEditorContent'
import { DiagnosticPanel } from './DiagnosticPanel'

interface ToolboxProps {
  activeTabLabel: string
  activeSectionLabel: string | null
  /** ID da aba ativa: compõe a chave `tab/{tabId}` (T3). */
  activeTabId: string
  /** ID da seção ativa publicada pelo scrollspy: compõe `section/{tabId}/{sectionId}` (T4). */
  activeSectionId: string | null
  /**
   * A aba ativa publica seções. Sem seções, a Nota da seção fica
   * desabilitada e uma nota aberta é fechada após flush.
   */
  hasSections?: boolean
  /** Abre o modal global de Backup (ação de utilidade, Q7). */
  onOpenBackup?: () => void
  /** Abre o modal global de Reset (ação de utilidade, ADR-0022). */
  onOpenReset?: () => void
}

type ToolboxNote = ToolboxNoteKind

const TOOL_BUTTON_CLASS =
  'relative flex h-10 w-full items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none'

const TOOL_BUTTON_IDLE =
  'border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] text-slate-700 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC]'

const TOOL_BUTTON_PRESSED =
  'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-[#2563EB] dark:bg-[#2563EB]'

/** Ativo do Tema escuro: fundo #2563EB (blue-600) com ícone branco —
 *  distinto da inversão slate-900 das demais ferramentas. */
const TOOL_BUTTON_THEME_PRESSED =
  'border-blue-600 bg-blue-600 text-white shadow-sm'

const TOOL_BUTTON_DISABLED =
  'cursor-not-allowed border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] text-slate-300 dark:text-[#64748B]'

/** Ícones mais presentes na Toolbox lateral (a compacta usa 16px). */
const TOOL_ICON_CLASS = 'h-[18px] w-[18px]'

const NOTE_BUTTON_OPEN = TOOL_BUTTON_PRESSED

const DRAWER_ID = 'toolbox-drawer'
const DRAWER_TITLE_ID = 'toolbox-drawer-title'

function toolButtonClass(isActive: boolean, activeClass: string) {
  return `${TOOL_BUTTON_CLASS} ${isActive ? activeClass : TOOL_BUTTON_IDLE}`
}

function PressedIndicator() {
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-1 h-0.5 w-3 rounded-full bg-current"
    />
  )
}

interface NoteButtonProps {
  note: ToolboxNote
  label: string
  isOpen: boolean
  disabled?: boolean
  onToggle: (note: ToolboxNote) => void
  children: ReactNode
}

function NoteButton({
  note,
  label,
  isOpen,
  disabled = false,
  onToggle,
  children,
}: NoteButtonProps) {
  const className = disabled
    ? `${TOOL_BUTTON_CLASS} ${TOOL_BUTTON_DISABLED}`
    : toolButtonClass(isOpen, NOTE_BUTTON_OPEN)
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={label}
      aria-expanded={isOpen}
      aria-controls={DRAWER_ID}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onToggle(note)
      }}
    >
      <ToolboxToolIcon className={TOOL_ICON_CLASS}>{children}</ToolboxToolIcon>
    </button>
  )
}

const NOTE_BUTTONS: readonly {
  note: ToolboxNote
  label: string
  icon: ReactNode
}[] = [
  {
    note: 'general',
    label: TOOLBOX_NOTE_LABELS.general,
    icon: NOTE_TOOL_ICONS.general,
  },
  {
    note: 'tab',
    label: TOOLBOX_NOTE_LABELS.tab,
    icon: NOTE_TOOL_ICONS.tab,
  },
  {
    note: 'section',
    label: TOOLBOX_NOTE_LABELS.section,
    icon: NOTE_TOOL_ICONS.section,
  },
]

export function Toolbox({
  activeTabLabel,
  activeSectionLabel,
  activeTabId,
  activeSectionId,
  hasSections = true,
  onOpenBackup,
  onOpenReset,
}: ToolboxProps) {
  const { focusMode, setFocusMode } = useFocusMode()
  const { theme, toggleTheme } = useTheme()
  const [openNote, setOpenNote] = useState<ToolboxNote | null>(null)
  const editorRef = useRef<NoteEditorContentHandle>(null)
  const isDarkTheme = theme === 'dark'

  // Flush (await) antes de fechar a superfície — garantia de persistência
  // (ADR-0013); o unmount cancela o debounce restante.
  const closeNote = useCallback(async () => {
    await editorRef.current?.flush()
    setOpenNote(null)
  }, [])

  const sectionAvailable = hasSections && activeSectionId !== null
  // Seção ativa transitória: preserva a seleção preferida da Nota da seção,
  // mas oculta a superfície (o editor continua montado para fazer flush ao
  // trocar a chave). Ao voltar para uma aba com seção ativa, a Nota reabre
  // automaticamente.
  const noteUnavailable = openNote === 'section' && !sectionAvailable

  const [openDiagnostic, setOpenDiagnostic] = useState(false)

  const closeDiagnostic = useCallback(() => {
    setOpenDiagnostic(false)
  }, [])

  const toggleDiagnostic = useCallback(() => {
    setOpenDiagnostic((prev) => !prev)
  }, [])

  useEffect(() => {
    if (openNote === null || noteUnavailable) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void closeNote()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openNote, noteUnavailable, closeNote])

  const toggleNote = (note: ToolboxNote) => {
    if (openNote === note) {
      void closeNote()
      return
    }
    void (async () => {
      await editorRef.current?.flush()
      setOpenNote(note)
    })()
  }

  const drawerTitle =
    openNote === null
      ? null
      : toolboxNoteTitle(openNote, activeTabLabel, activeSectionLabel)
  const drawerSubtitle =
    openNote === null
      ? null
      : toolboxNoteSubtitle(openNote, activeTabLabel, activeSectionLabel)

  return (
    <aside
      aria-label="Toolbox"
      className="fixed left-[max(1rem,calc(25vw_-_452px))] top-[calc(var(--app-header-offset,64px)_+_2rem)] z-20 hidden w-60 min-[1872px]:flex min-[1872px]:flex-col min-[1872px]:gap-2"
    >
      <fieldset
        aria-label="Ferramentas"
        className="grid w-full min-w-0 grid-cols-4 gap-1 rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-2 shadow-sm"
      >
        {onOpenBackup && (
          <button
            type="button"
            className={toolButtonClass(false, TOOL_BUTTON_PRESSED)}
            aria-label="Backup"
            title="Backup"
            onClick={onOpenBackup}
          >
            <ToolboxToolIcon className={TOOL_ICON_CLASS}>
              {BACKUP_TOOL_ICON}
            </ToolboxToolIcon>
          </button>
        )}
        {onOpenReset && (
          <button
            type="button"
            className={toolButtonClass(false, TOOL_BUTTON_PRESSED)}
            aria-label="Reset"
            title="Reset"
            onClick={onOpenReset}
          >
            <ToolboxToolIcon className={TOOL_ICON_CLASS}>
              {RESET_TOOL_ICON}
            </ToolboxToolIcon>
          </button>
        )}
        <button
          type="button"
          className={toolButtonClass(focusMode, TOOL_BUTTON_PRESSED)}
          aria-label="Modo foco"
          title="Modo foco"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((pressed) => !pressed)}
        >
          {focusMode ? (
            <Eye className={TOOL_ICON_CLASS} />
          ) : (
            <EyeOff className={TOOL_ICON_CLASS} />
          )}
          {focusMode && <PressedIndicator />}
        </button>
        {NOTE_BUTTONS.map(({ note, label, icon }) => {
          const isDisabled = note === 'section' && !sectionAvailable
          return (
            <NoteButton
              key={note}
              note={note}
              label={label}
              isOpen={openNote === note && !isDisabled}
              disabled={isDisabled}
              onToggle={toggleNote}
            >
              {icon}
            </NoteButton>
          )
        })}
        <button
          type="button"
          className={toolButtonClass(isDarkTheme, TOOL_BUTTON_THEME_PRESSED)}
          aria-label="Tema escuro"
          title="Tema escuro"
          aria-pressed={isDarkTheme}
          onClick={toggleTheme}
        >
          <ToolboxToolIcon className={TOOL_ICON_CLASS}>
            {DARK_TOOL_ICON}
          </ToolboxToolIcon>
          {isDarkTheme && <PressedIndicator />}
        </button>
        <button
          type="button"
          className={toolButtonClass(openDiagnostic, TOOL_BUTTON_PRESSED)}
          aria-label="Diagnóstico"
          title="Diagnóstico"
          aria-pressed={openDiagnostic}
          onClick={toggleDiagnostic}
        >
          <ToolboxToolIcon className={TOOL_ICON_CLASS}>
            {DIAGNOSTIC_TOOL_ICON}
          </ToolboxToolIcon>
          {openDiagnostic && <PressedIndicator />}
        </button>
      </fieldset>

      {openNote !== null && drawerTitle !== null && (
        <section
          id={DRAWER_ID}
          aria-labelledby={DRAWER_TITLE_ID}
          hidden={noteUnavailable}
          className="w-full rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-4 shadow-sm"
        >
          <div className="relative">
            <h2
              id={DRAWER_TITLE_ID}
              aria-label={drawerTitle}
              className="min-w-0 text-sm font-semibold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
            >
              <span className="block pr-16" aria-hidden="true">
                {TOOLBOX_NOTE_LABELS[openNote]}
              </span>
              {drawerSubtitle !== null && (
                <span
                  className="mt-1.5 block whitespace-nowrap text-xs font-medium text-slate-500 dark:text-[#94A3B8]"
                  aria-hidden="true"
                >
                  {drawerSubtitle}
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => {
                void closeNote()
              }}
              className="absolute right-0 top-0 shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] transition-colors hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none"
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
            activeSectionId={activeSectionId}
          />
        </section>
      )}
      {openDiagnostic && <DiagnosticPanel onClose={closeDiagnostic} />}
    </aside>
  )
}
