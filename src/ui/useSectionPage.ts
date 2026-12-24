import { useRef, type CSSProperties, type RefObject } from 'react'

import { useAppHeaderContext } from './appHeader'
import { SECTION_ANCHOR_OFFSET_PX } from './sectionNavigation'
import { useTrailingSectionSpace } from './useTrailingSectionSpace'

export interface SectionPageItem {
  id: string
}

export interface UseSectionPageOptions {
  /** Seções renderizadas na página, em ordem; a última recebe a folga final. */
  sections: readonly SectionPageItem[]
  /**
   * Habilita a medição da folga. Use `false` enquanto o conteúdo real ainda
   * não está montado (ex.: carregamento/erro): com a medição desligada a folga
   * é zero e, quando o alvo passa a existir, o efeito mede o DOM real.
   */
  measure?: boolean
}

export interface SectionPage {
  pageRef: RefObject<HTMLDivElement | null>
  lastSectionId: string | null
  /** Estilo de folga apenas para a última seção renderizada, quando > 0. */
  trailingStyleFor: (id: string) => CSSProperties | undefined
  /** Atalho para `trailingStyleFor(lastSectionId)`. */
  lastSectionStyle: CSSProperties | undefined
}

/**
 * Contrato compartilhado das páginas com navegação por seções: referência da
 * página, altura real do cabeçalho (com fallback único) e folga inferior
 * dinâmica aplicada somente à última seção renderizada.
 */
export function useSectionPage({
  sections,
  measure = true,
}: UseSectionPageOptions): SectionPage {
  const pageRef = useRef<HTMLDivElement>(null)
  const headerContext = useAppHeaderContext()
  const headerOffset = headerContext?.headerOffset ?? SECTION_ANCHOR_OFFSET_PX
  const lastSectionId = sections.at(-1)?.id ?? null
  const trailingSpace = useTrailingSectionSpace(
    pageRef,
    measure ? lastSectionId : null,
    headerOffset,
  )

  const trailingStyleFor = (id: string): CSSProperties | undefined =>
    measure && id === lastSectionId && trailingSpace > 0
      ? { marginBottom: `${trailingSpace}px` }
      : undefined

  return {
    pageRef,
    lastSectionId,
    trailingStyleFor,
    lastSectionStyle:
      lastSectionId === null ? undefined : trailingStyleFor(lastSectionId),
  }
}
