import { useCallback, useRef, useState } from 'react'

import type { ToolboxNoteKind } from '../domain/toolbox-note'
import { useCompactToolboxContext } from './compactToolboxContext'
import { CompactNoteDialog } from './CompactNoteDialog'
import { useFocusMode } from './focusMode'
import { useTheme } from './theme'
import type { NoteEditorContentHandle } from './NoteEditorContent'
import { Eye, EyeOff } from './SectionIcons'
import {
  BACKUP_TOOL_ICON,
  DARK_TOOL_ICON,
  DIAGNOSTIC_TOOL_ICON,
  NOTE_TOOL_ICONS,
  RESET_TOOL_ICON,
  TOOLBOX_NOTE_LABELS,
  ToolboxToolIcon,
} from './toolboxTools'
import { DiagnosticDialog } from './DiagnosticDialog'

export const COMPACT_FOOTER_BAR_CLASS =
  'fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 dark:border-[#334155] bg-white/95 dark:bg-[#0B1120]/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur'

const COMPACT_TOOL_BUTTON_CLASS =
  'relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none'
const COMPACT_TOOL_BUTTON_IDLE =
  'border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] text-slate-600 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
const COMPACT_TOOL_BUTTON_PRESSED =
  'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-[#2563EB] dark:bg-[#2563EB]'
/** Ativo do Tema escuro: fundo #2563EB (blue-600) com ícone branco. */
const COMPACT_TOOL_BUTTON_THEME_PRESSED =
  'border-blue-600 bg-blue-600 text-white shadow-sm'
const COMPACT_TOOL_BUTTON_DISABLED =
  'cursor-not-allowed border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] text-slate-300 dark:text-[#64748B]'

export interface CompactToolboxToolbarProps {
  activeTabLabel: string
  activeSectionLabel: string | null
  activeTabId: string
  activeSectionId: string | null
  /** A aba ativa publica seções. */
  hasSections: boolean
  /** Abre o modal global de Backup. */
  onOpenBackup?: () => void
  /** Abre o modal global de Reset. */
  onOpenReset?: () => void
}

interface CompactToolbarButtonsProps extends CompactToolboxToolbarProps {
  openNote: ToolboxNoteKind | null
  toggleNote: (note: ToolboxNoteKind) => void
  onOpenBackup?: () => void
  onOpenReset?: () => void
}

function CompactToolbarButtons({
  activeSectionId,
  hasSections,
  openNote,
  toggleNote,
  onOpenBackup,
  onOpenReset,
}: CompactToolbarButtonsProps) {
  const { focusMode, setFocusMode } = useFocusMode()
  const { theme, toggleTheme } = useTheme()
  const isDarkTheme = theme === 'dark'
  const sectionAvailable = hasSections && activeSectionId !== null
  const [openDiagnostic, setOpenDiagnostic] = useState(false)

  return (
    <div className="flex shrink-0 items-center gap-1">
      {onOpenBackup && (
        <button
          type="button"
          className={`${COMPACT_TOOL_BUTTON_CLASS} ${COMPACT_TOOL_BUTTON_IDLE}`}
          aria-label="Backup"
          title="Backup"
          onClick={onOpenBackup}
        >
          <ToolboxToolIcon>{BACKUP_TOOL_ICON}</ToolboxToolIcon>
        </button>
      )}
      {onOpenReset && (
        <button
          type="button"
          className={`${COMPACT_TOOL_BUTTON_CLASS} ${COMPACT_TOOL_BUTTON_IDLE}`}
          aria-label="Reset"
          title="Reset"
          onClick={onOpenReset}
        >
          <ToolboxToolIcon>{RESET_TOOL_ICON}</ToolboxToolIcon>
        </button>
      )}
      <button
        type="button"
        className={`${COMPACT_TOOL_BUTTON_CLASS} ${
          focusMode ? COMPACT_TOOL_BUTTON_PRESSED : COMPACT_TOOL_BUTTON_IDLE
        }`}
        aria-label="Modo foco"
        title="Modo foco"
        aria-pressed={focusMode}
        onClick={() => setFocusMode((pressed) => !pressed)}
      >
        {focusMode ? <Eye /> : <EyeOff />}
      </button>
      {(Object.keys(TOOLBOX_NOTE_LABELS) as ToolboxNoteKind[]).map((note) => {
        const label = TOOLBOX_NOTE_LABELS[note]
        const isDisabled = note === 'section' && !sectionAvailable
        const isOpen = openNote === note && !isDisabled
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
              if (!isDisabled) toggleNote(note)
            }}
          >
            <ToolboxToolIcon>{NOTE_TOOL_ICONS[note]}</ToolboxToolIcon>
          </button>
        )
      })}
      <button
        type="button"
        className={`${COMPACT_TOOL_BUTTON_CLASS} ${
          isDarkTheme
            ? COMPACT_TOOL_BUTTON_THEME_PRESSED
            : COMPACT_TOOL_BUTTON_IDLE
        }`}
        aria-label="Tema escuro"
        title="Tema escuro"
        aria-pressed={isDarkTheme}
        onClick={toggleTheme}
      >
        <ToolboxToolIcon>{DARK_TOOL_ICON}</ToolboxToolIcon>
      </button>
      <button
        type="button"
        className={`${COMPACT_TOOL_BUTTON_CLASS} ${
          openDiagnostic
            ? COMPACT_TOOL_BUTTON_PRESSED
            : COMPACT_TOOL_BUTTON_IDLE
        }`}
        aria-label="Diagnóstico"
        title="Diagnóstico"
        aria-pressed={openDiagnostic}
        onClick={() => setOpenDiagnostic((prev) => !prev)}
      >
        <ToolboxToolIcon>{DIAGNOSTIC_TOOL_ICON}</ToolboxToolIcon>
      </button>
      <DiagnosticDialog
        isOpen={openDiagnostic}
        onClose={() => setOpenDiagnostic(false)}
      />
    </div>
  )
}

function StandaloneCompactToolbar(props: CompactToolboxToolbarProps) {
  const [openNote, setOpenNote] = useState<ToolboxNoteKind | null>(null)
  const editorRef = useRef<NoteEditorContentHandle>(null)

  const closeNote = useCallback(() => {
    void (async () => {
      await editorRef.current?.flush()
      setOpenNote(null)
    })()
  }, [])

  const toggleNote = useCallback(
    (note: ToolboxNoteKind) => {
      if (openNote === note) {
        closeNote()
        return
      }
      void (async () => {
        await editorRef.current?.flush()
        setOpenNote(note)
      })()
    },
    [openNote, closeNote],
  )

  const sectionAvailable = props.hasSections && props.activeSectionId !== null
  const visibleNote =
    openNote === 'section' && !sectionAvailable ? null : openNote

  return (
    <>
      <CompactToolbarButtons
        {...props}
        openNote={openNote}
        toggleNote={toggleNote}
      />
      <CompactNoteDialog
        selectedNote={openNote}
        visibleNote={visibleNote}
        activeTabLabel={props.activeTabLabel}
        activeTabId={props.activeTabId}
        activeSectionLabel={props.activeSectionLabel}
        activeSectionId={props.activeSectionId}
        onClose={closeNote}
        editorRef={editorRef}
      />
    </>
  )
}

/**
 * Barra de ferramentas da Toolbox compacta (Modo foco, Notas, Backup e Tema
 * escuro) usada no footer unificado do `SectionNavigator`. O Tema escuro vem
 * do `useTheme()` (fonte única); sem provider do App, o estado de Nota e o
 * modal vivem localmente (testes isolados). O Backup é uma ação de utilidade
 * (Q7): o botão dispara `onOpenBackup` e o modal global vive no App.
 */
export function CompactToolboxToolbar(props: CompactToolboxToolbarProps) {
  const shared = useCompactToolboxContext()
  if (shared === null) return <StandaloneCompactToolbar {...props} />

  return (
    <CompactToolbarButtons
      {...props}
      openNote={shared.openNote}
      toggleNote={shared.toggleNote}
    />
  )
}
