import { useCallback, useEffect, useRef, useState } from 'react'

import { Dialog } from './Dialog'
import { Eye, EyeOff } from './SectionIcons'
import { EMPTY_PAGE_SECTIONS, useAppHeaderContext } from './appHeader'
import { useFocusMode } from './focusMode'
import { navigateToSection } from './sectionNavigation'
import { useViewportProfile } from './useViewportProfile'

export const COMPACT_TOOLBOX_POPOVER_ID = 'toolbox-compacto'
export const COMPACT_NOTE_DIALOG_ID = 'toolbox-compacto-nota'

type CompactNote = 'general' | 'tab' | 'section'

const COMPACT_NOTE_BUTTONS: readonly {
  note: CompactNote
  label: string
}[] = [
  { note: 'general', label: 'Nota geral' },
  { note: 'tab', label: 'Nota da aba' },
  { note: 'section', label: 'Nota da seção' },
]

function compactNoteTitle(
  note: CompactNote,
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

const COMPACT_BUTTON_CLASS =
  'relative flex h-10 w-10 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none'

const COMPACT_BUTTON_IDLE =
  'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'

const COMPACT_BUTTON_PRESSED =
  'border-slate-900 bg-slate-900 text-white shadow-sm'

function PressedIndicator() {
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-1 h-0.5 w-3 rounded-full bg-current"
    />
  )
}

function isInsideHeader(target: EventTarget | null): boolean {
  if (target instanceof Element) return target.closest('header') !== null
  if (target instanceof Node) {
    return target.parentElement?.closest('header') !== null
  }
  return false
}

/**
 * Acesso compacto à Toolbox, renderizado no nível do App como irmão do
 * `<header>` (nunca descendente da tag) para preservar os contratos de teste
 * do cabeçalho. Visível apenas quando `isCompactToolbox` (largura < 1872px
 * ou altura ≤ 720px).
 */
export interface ToolboxCompactaProps {
  activeTabLabel: string
  activeSectionLabel: string | null
}

export function ToolboxCompacta({
  activeTabLabel,
  activeSectionLabel,
}: ToolboxCompactaProps) {
  const { isCompactToolbox } = useViewportProfile()
  const { focusMode, setFocusMode } = useFocusMode()
  const headerContext = useAppHeaderContext()
  const pageSections = headerContext?.pageSections ?? EMPTY_PAGE_SECTIONS
  const [isOpen, setIsOpen] = useState(false)
  const [openNote, setOpenNote] = useState<CompactNote | null>(null)
  const groupRef = useRef<HTMLDivElement>(null)

  const closeNote = useCallback(() => setOpenNote(null), [])

  const selectNote = (note: CompactNote) => {
    setOpenNote((current) => (current === note ? null : note))
    setIsOpen(false)
  }

  // Enquanto aberto, fecha por clique-fora e por Esc. O grupo de gatilhos
  // (botão ⋯, popover e botão de Modo foco irmão) é preservado; cliques nas
  // abas do cabeçalho também mantêm o popover aberto para atualizar os
  // atalhos ao vivo na troca de aba.
  useEffect(() => {
    if (!isOpen) return
    let headerPointerActive = false
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    const handleOutsidePointer = (event: MouseEvent) => {
      const group = groupRef.current
      if (group === null) return
      if (event.target instanceof Node && group.contains(event.target)) return
      if (isInsideHeader(event.target)) return
      setIsOpen(false)
    }
    // Perda de foco só fecha quando o foco sai do grupo de gatilhos; a
    // interação com as abas do cabeçalho (ponteiro ou teclado) é
    // preservada para a troca de aba manter o popover aberto.
    const handleFocusOut = (event: FocusEvent) => {
      const group = groupRef.current
      if (group === null) return
      if (!(event.target instanceof Node) || !group.contains(event.target)) {
        return
      }
      if (headerPointerActive) return
      const next = event.relatedTarget
      if (next instanceof Node && group.contains(next)) return
      if (isInsideHeader(next)) return
      setIsOpen(false)
    }
    const handleHeaderPointer = (event: Event) => {
      headerPointerActive = isInsideHeader(event.target)
    }
    const resetHeaderPointer = () => {
      headerPointerActive = false
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleOutsidePointer)
    document.addEventListener('click', handleOutsidePointer)
    document.addEventListener('focusout', handleFocusOut)
    document.addEventListener('pointerdown', handleHeaderPointer, true)
    document.addEventListener('mousedown', handleHeaderPointer, true)
    document.addEventListener('click', resetHeaderPointer, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleOutsidePointer)
      document.removeEventListener('click', handleOutsidePointer)
      document.removeEventListener('focusout', handleFocusOut)
      document.removeEventListener('pointerdown', handleHeaderPointer, true)
      document.removeEventListener('mousedown', handleHeaderPointer, true)
      document.removeEventListener('click', resetHeaderPointer, true)
    }
  }, [isOpen])

  // Fora do perfil compacto o acesso não está montado: garante que o
  // popover não reapareça aberto ao voltar para um viewport compacto.
  useEffect(() => {
    if (!isCompactToolbox) {
      setIsOpen(false)
      setOpenNote(null)
    }
  }, [isCompactToolbox])

  if (!isCompactToolbox) return null

  return (
    <div
      ref={groupRef}
      className="fixed left-1/2 top-0 z-40 flex h-16 -translate-x-1/2 items-center"
    >
      <fieldset
        aria-label="Acesso compacto à Toolbox"
        className="m-0 flex min-w-0 items-center gap-1.5 border-0 p-0"
      >
        <button
          type="button"
          className={`${COMPACT_BUTTON_CLASS} ${
            focusMode ? COMPACT_BUTTON_PRESSED : COMPACT_BUTTON_IDLE
          }`}
          aria-label="Modo foco"
          title="Modo foco"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((pressed) => !pressed)}
        >
          {focusMode ? <Eye /> : <EyeOff />}
          {focusMode && <PressedIndicator />}
        </button>
        <button
          type="button"
          className={`${COMPACT_BUTTON_CLASS} ${
            isOpen ? COMPACT_BUTTON_PRESSED : COMPACT_BUTTON_IDLE
          }`}
          aria-label="Ferramentas"
          title="Ferramentas"
          aria-expanded={isOpen}
          aria-controls={COMPACT_TOOLBOX_POPOVER_ID}
          onClick={() => setIsOpen((open) => !open)}
        >
          <span aria-hidden="true">⋯</span>
        </button>
      </fieldset>
      {isOpen && (
        <section
          id={COMPACT_TOOLBOX_POPOVER_ID}
          aria-label="Ferramentas"
          tabIndex={-1}
          className="absolute top-full left-1/2 z-40 mt-2 w-64 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm focus:outline-none"
        >
          {/* T4: atalhos de seção da aba ativa. */}
          {!focusMode && pageSections.length > 0 && (
            <ul
              aria-label="Atalhos de seção"
              className="mb-2 space-y-1 border-b border-slate-200 pb-2"
            >
              {pageSections.map((section) => (
                <li key={section.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none"
                    onClick={() => {
                      navigateToSection(section.id)
                      // Em paridade com a barra inferior: publica a seção
                      // ativa no indicador do cabeçalho ao navegar.
                      headerContext?.setActiveSection({
                        id: section.id,
                        label: section.label,
                      })
                    }}
                  >
                    {section.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* T3: abridores de Nota. */}
          <div className="space-y-1.5">
            {COMPACT_NOTE_BUTTONS.map(({ note, label }) => {
              const isNoteOpen = openNote === note
              return (
                <button
                  key={note}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-expanded={isNoteOpen}
                  aria-controls={COMPACT_NOTE_DIALOG_ID}
                  onClick={() => selectNote(note)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none ${
                    isNoteOpen
                      ? 'border-slate-900 bg-slate-100 text-slate-900 shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </section>
      )}
      {openNote !== null && (
        <Dialog
          id={COMPACT_NOTE_DIALOG_ID}
          title={compactNoteTitle(openNote, activeTabLabel, activeSectionLabel)}
          onClose={closeNote}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        >
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={closeNote}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 motion-reduce:transition-none"
            >
              Fechar
            </button>
          </div>
          <div
            aria-hidden="true"
            className="mt-3 min-h-24 rounded-lg border border-dashed border-slate-200 bg-slate-50"
          />
        </Dialog>
      )}
    </div>
  )
}
