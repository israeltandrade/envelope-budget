import type { CSSProperties, ReactNode } from 'react'

import type { SectionNavigatorItem } from './SectionNavigator'
import { SectionNavigationArrow } from './SectionNavigationArrow'
import { useFocusMode } from './focusMode'
import { useViewportProfile } from './useViewportProfile'

interface SectionWithArrowsProps {
  sectionId: string
  previous: SectionNavigatorItem | undefined
  next: SectionNavigatorItem | undefined
  isActive: boolean
  /** No Modo foco, blocos inativos saem do fluxo junto com o Disclosure. */
  hidden?: boolean
  /** Folga final dinâmica do bloco (quando o Modo foco aplica a folga aqui). */
  style?: CSSProperties
  onNavigate: (id: string) => void
  children: ReactNode
}

/**
 * Bloco de seção com as setas discretas centralizadas em relação ao card:
 * - topo: `↑ seção anterior` (oculto na 1ª seção)
 * - corpo: o Disclosure da seção
 * - rodapé: `↓ seção seguinte` (oculta na última seção)
 *
 * O wrapper vertical usa gap de 48px entre card e seta; o wrapper externo da
 * página mantém `space-y-10`.
 */
export function SectionWithArrows({
  sectionId,
  previous,
  next,
  isActive,
  hidden = false,
  style,
  onNavigate,
  children,
}: SectionWithArrowsProps) {
  const { isShort } = useViewportProfile()
  const { focusMode } = useFocusMode()
  return (
    <div
      data-section-block={sectionId}
      style={style}
      className={
        hidden ? 'hidden' : `flex flex-col ${isShort ? 'gap-4' : 'gap-12'}`
      }
    >
      {focusMode && isActive && previous !== undefined && (
        <div className="flex justify-center">
          <SectionNavigationArrow
            direction="previous"
            section={previous}
            onNavigate={onNavigate}
          />
        </div>
      )}
      {children}
      {focusMode && isActive && next !== undefined && (
        <div className="flex justify-center">
          <SectionNavigationArrow
            direction="next"
            section={next}
            onNavigate={onNavigate}
          />
        </div>
      )}
    </div>
  )
}
