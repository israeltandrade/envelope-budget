import { useEffect, useRef, useState } from 'react'

import { Eye, EyeOff } from './SectionIcons'
import { EMPTY_PAGE_SECTIONS, useAppHeaderContext } from './appHeader'
import { useFocusMode } from './focusMode'
import { navigateToSection } from './sectionNavigation'
import { useViewportProfile } from './useViewportProfile'

export const COMPACT_TOOLBOX_POPOVER_ID = 'toolbox-compacto'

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
export function ToolboxCompacta() {
  const { isCompactToolbox } = useViewportProfile()
  const { focusMode, setFocusMode } = useFocusMode()
  const pageSections =
    useAppHeaderContext()?.pageSections ?? EMPTY_PAGE_SECTIONS
  const [isOpen, setIsOpen] = useState(false)
  const groupRef = useRef<HTMLDivElement>(null)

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
    // interação por ponteiro com as abas do cabeçalho é preservada.
    const handleFocusOut = (event: FocusEvent) => {
      const group = groupRef.current
      if (group === null) return
      if (!(event.target instanceof Node) || !group.contains(event.target)) {
        return
      }
      if (headerPointerActive) return
      const next = event.relatedTarget
      if (next instanceof Node && group.contains(next)) return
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
    if (!isCompactToolbox) setIsOpen(false)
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
          className="absolute top-full left-1/2 z-40 mt-2 w-64 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg focus:outline-none"
        >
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
                    onClick={() => navigateToSection(section.id)}
                  >
                    {section.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* T3/T4: atalhos de seção da aba ativa e abridores de Nota. */}
        </section>
      )}
    </div>
  )
}
