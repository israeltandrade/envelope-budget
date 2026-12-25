import { useEffect, useState, type ReactNode } from 'react'

interface ToolboxProps {
  activeTabLabel: string
  activeSectionLabel: string | null
}

type ToolboxNote = 'general' | 'tab' | 'section'

function ToolboxIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      {children}
    </svg>
  )
}

const TOOL_BUTTON_CLASS =
  'relative flex h-10 w-full items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none'

const TOOL_BUTTON_IDLE =
  'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'

const TOOL_BUTTON_PRESSED = 'border-slate-900 bg-slate-900 text-white shadow-sm'

const NOTE_BUTTON_OPEN =
  'border-slate-900 bg-slate-100 text-slate-900 shadow-sm'

const DRAWER_ID = 'toolbox-drawer'
const DRAWER_TITLE_ID = 'toolbox-drawer-title'

function toolButtonClass(isActive: boolean, activeClass = TOOL_BUTTON_PRESSED) {
  return `${TOOL_BUTTON_CLASS} ${isActive ? activeClass : TOOL_BUTTON_IDLE}`
}

function noteDrawerTitle(
  note: ToolboxNote,
  activeTabLabel: string,
  activeSectionLabel: string | null,
): string {
  switch (note) {
    case 'general':
      return 'Nota geral'
    case 'tab':
      return `Nota da aba — ${activeTabLabel}`
    case 'section':
      return `Nota da seção — ${activeSectionLabel ?? 'Sem seção ativa'}`
  }
}

export function Toolbox({ activeTabLabel, activeSectionLabel }: ToolboxProps) {
  const [focusMode, setFocusMode] = useState(false)
  const [darkMode, setDarkMode] = useState(false)
  const [openNote, setOpenNote] = useState<ToolboxNote | null>(null)

  useEffect(() => {
    if (openNote === null) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenNote(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openNote])

  const toggleNote = (note: ToolboxNote) => {
    setOpenNote((current) => (current === note ? null : note))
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
          className={toolButtonClass(focusMode)}
          aria-label="Modo foco"
          title="Modo foco"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((pressed) => !pressed)}
        >
          <ToolboxIcon>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </ToolboxIcon>
          {focusMode && (
            <span
              aria-hidden="true"
              className="absolute bottom-1 h-0.5 w-3 rounded-full bg-current"
            />
          )}
        </button>
        <button
          type="button"
          className={toolButtonClass(openNote === 'general', NOTE_BUTTON_OPEN)}
          aria-label="Nota geral"
          title="Nota geral"
          aria-expanded={openNote === 'general'}
          aria-controls={DRAWER_ID}
          onClick={() => toggleNote('general')}
        >
          <ToolboxIcon>
            <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
            <path d="M15 3v6h6" />
          </ToolboxIcon>
        </button>
        <button
          type="button"
          className={toolButtonClass(openNote === 'tab', NOTE_BUTTON_OPEN)}
          aria-label="Nota da aba"
          title="Nota da aba"
          aria-expanded={openNote === 'tab'}
          aria-controls={DRAWER_ID}
          onClick={() => toggleNote('tab')}
        >
          <ToolboxIcon>
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M3 9h18" />
          </ToolboxIcon>
        </button>
        <button
          type="button"
          className={toolButtonClass(openNote === 'section', NOTE_BUTTON_OPEN)}
          aria-label="Nota da seção"
          title="Nota da seção"
          aria-expanded={openNote === 'section'}
          aria-controls={DRAWER_ID}
          onClick={() => toggleNote('section')}
        >
          <ToolboxIcon>
            <path d="M4 6h16M4 12h16M4 18h10" />
          </ToolboxIcon>
        </button>
        <button
          type="button"
          className={toolButtonClass(darkMode)}
          aria-label="Tema escuro"
          title="Tema escuro"
          aria-pressed={darkMode}
          onClick={() => setDarkMode((pressed) => !pressed)}
        >
          <ToolboxIcon>
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </ToolboxIcon>
          {darkMode && (
            <span
              aria-hidden="true"
              className="absolute bottom-1 h-0.5 w-3 rounded-full bg-current"
            />
          )}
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
              onClick={() => setOpenNote(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none"
            >
              Fechar
            </button>
          </div>
          <div
            aria-hidden="true"
            className="mt-3 min-h-24 rounded-lg border border-dashed border-slate-200 bg-slate-50"
          />
        </section>
      )}
    </aside>
  )
}
