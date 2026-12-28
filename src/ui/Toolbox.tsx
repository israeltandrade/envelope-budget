import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { Eye, EyeOff } from './SectionIcons'
import { useFocusMode } from './focusMode'
import {
  DARK_TOOL_ICON,
  NOTE_TOOL_ICONS,
  TOOLBOX_NOTE_LABELS,
  toolboxNoteTitle,
  ToolboxToolIcon,
} from './toolboxTools'
import type { ToolboxNoteKind } from '../domain/toolbox-note'
import {
  NoteEditorContent,
  type NoteEditorContentHandle,
} from './NoteEditorContent'

interface ToolboxProps {
  activeTabLabel: string
  activeSectionLabel: string | null
  /** ID da aba ativa: compõe a chave `tab/{tabId}` (T3). */
  activeTabId: string
  /** ID da seção ativa publicada pelo scrollspy: compõe `section/{tabId}/{sectionId}` (T4). */
  activeSectionId: string | null
}

type ToolboxNote = ToolboxNoteKind

const TOOL_BUTTON_CLASS =
  'relative flex h-10 w-full items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none'

const TOOL_BUTTON_IDLE =
  'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'

const TOOL_BUTTON_PRESSED = 'border-slate-900 bg-slate-900 text-white shadow-sm'

const NOTE_BUTTON_OPEN =
  'border-slate-900 bg-slate-100 text-slate-900 shadow-sm'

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
  onToggle: (note: ToolboxNote) => void
  children: ReactNode
}

function NoteButton({
  note,
  label,
  isOpen,
  onToggle,
  children,
}: NoteButtonProps) {
  return (
    <button
      type="button"
      className={toolButtonClass(isOpen, NOTE_BUTTON_OPEN)}
      aria-label={label}
      title={label}
      aria-expanded={isOpen}
      aria-controls={DRAWER_ID}
      onClick={() => onToggle(note)}
    >
      <ToolboxToolIcon>{children}</ToolboxToolIcon>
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

function noteDrawerTitle(
  note: ToolboxNote,
  activeTabLabel: string,
  activeSectionLabel: string | null,
): string {
  return toolboxNoteTitle(note, activeTabLabel, activeSectionLabel)
}

export function Toolbox({
  activeTabLabel,
  activeSectionLabel,
  activeTabId,
  activeSectionId,
}: ToolboxProps) {
  const { focusMode, setFocusMode } = useFocusMode()
  const [darkMode, setDarkMode] = useState(false)
  const [openNote, setOpenNote] = useState<ToolboxNote | null>(null)
  const editorRef = useRef<NoteEditorContentHandle>(null)

  // Flush (await) antes de fechar a superfície — garantia de persistência
  // (ADR-0013); o unmount cancela o debounce restante.
  const closeNote = useCallback(async () => {
    await editorRef.current?.flush()
    setOpenNote(null)
  }, [])

  useEffect(() => {
    if (openNote === null) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void closeNote()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openNote, closeNote])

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
      : noteDrawerTitle(openNote, activeTabLabel, activeSectionLabel)

  return (
    <aside
      aria-label="Toolbox"
      className="fixed left-[max(1rem,calc(25vw_-_452px))] top-[calc(var(--app-header-offset,64px)_+_2rem)] z-20 hidden w-60 min-[1872px]:flex min-[1872px]:flex-col min-[1872px]:gap-2"
    >
      <fieldset
        aria-label="Ferramentas"
        className="grid w-full min-w-0 grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
      >
        <button
          type="button"
          className={toolButtonClass(focusMode, TOOL_BUTTON_PRESSED)}
          aria-label="Modo foco"
          title="Modo foco"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((pressed) => !pressed)}
        >
          {focusMode ? <Eye /> : <EyeOff />}
          {focusMode && <PressedIndicator />}
        </button>
        {NOTE_BUTTONS.map(({ note, label, icon }) => (
          <NoteButton
            key={note}
            note={note}
            label={label}
            isOpen={openNote === note}
            onToggle={toggleNote}
          >
            {icon}
          </NoteButton>
        ))}
        <button
          type="button"
          className={toolButtonClass(darkMode, TOOL_BUTTON_PRESSED)}
          aria-label="Tema escuro"
          title="Tema escuro"
          aria-pressed={darkMode}
          onClick={() => setDarkMode((pressed) => !pressed)}
        >
          <ToolboxToolIcon>{DARK_TOOL_ICON}</ToolboxToolIcon>
          {darkMode && <PressedIndicator />}
        </button>
      </fieldset>

      {drawerTitle !== null && (
        <section
          id={DRAWER_ID}
          aria-labelledby={DRAWER_TITLE_ID}
          className="w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <h2
              id={DRAWER_TITLE_ID}
              className="min-w-0 text-sm font-semibold tracking-tight text-slate-900"
            >
              {drawerTitle}
            </h2>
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
            activeSectionId={activeSectionId}
          />
        </section>
      )}
    </aside>
  )
}
