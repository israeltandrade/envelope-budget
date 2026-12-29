import { useCallback } from 'react'

import type { SectionNavigatorItem } from './SectionNavigator'

interface SectionNavigationArrowProps {
  /** `previous` → seta para cima com a seção anterior; `next` → seta para baixo com a seguinte. */
  direction: 'previous' | 'next'
  section: SectionNavigatorItem
  onNavigate: (id: string) => void
}

/**
 * Seta discreta de navegação entre seções.
 *
 * - `previous`: `↑ nome da seção anterior`, no topo da seção ativa.
 * - `next`: `↓ nome da seção seguinte`, no rodapé da seção ativa.
 * O componente é ocultado pelo chamador nos extremos (1ª/última seção).
 */
export function SectionNavigationArrow({
  direction,
  section,
  onNavigate,
}: SectionNavigationArrowProps) {
  const handleClick = useCallback(() => {
    onNavigate(section.id)
  }, [onNavigate, section.id])

  const isPrevious = direction === 'previous'
  const arrow = isPrevious ? '↑' : '↓'
  const ariaLabel = isPrevious
    ? `Seção anterior: ${section.label}`
    : `Próxima seção: ${section.label}`

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={handleClick}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-1.5 text-sm text-slate-500 dark:text-[#94A3B8] font-medium transition hover:bg-slate-50 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none shrink-0"
    >
      <span aria-hidden="true">{arrow}</span>
      {section.label}
    </button>
  )
}
