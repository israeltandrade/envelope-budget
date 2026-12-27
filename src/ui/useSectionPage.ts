import { useRef, type CSSProperties, type RefObject } from 'react'

import { useAppHeaderContext } from './appHeader'
import { useFocusMode } from './focusMode'
import {
  COMPACT_FOOTER_RESERVE_PX,
  SECTION_ANCHOR_OFFSET_PX,
} from './sectionNavigation'
import { useTrailingSectionSpace } from './useTrailingSectionSpace'
import { useViewportProfile } from './useViewportProfile'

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
  /** Seção focada no Modo foco; vira a "última visível" para a folga. */
  focusedSectionId?: string | null
}

export interface SectionPage {
  pageRef: RefObject<HTMLDivElement | null>
  lastSectionId: string | null
  /**
   * Estilo de folga da última seção renderizada (fora do Modo foco), quando
   * > 0. Aplicado ao `Disclosure` (`[data-section-id]`).
   */
  trailingStyleFor: (id: string) => CSSProperties | undefined
  /**
   * No Modo foco, a folga da seção focada fica no bloco inteiro (setas
   * incluídas), para o respiro final aparecer depois da seta inferior.
   */
  trailingBlockStyleFor: (id: string) => CSSProperties | undefined
  /** Atalho para `trailingStyleFor(lastSectionId)`. */
  lastSectionStyle: CSSProperties | undefined
}

/**
 * Contrato compartilhado das páginas com navegação por seções: referência da
 * página, altura real do cabeçalho (com fallback único) e folga inferior
 * dinâmica aplicada somente à última seção renderizada. Com o Modo foco
 * ligado, a seção focada é a única visível e recebe a folga.
 */
export function useSectionPage({
  sections,
  measure = true,
  focusedSectionId = null,
}: UseSectionPageOptions): SectionPage {
  const pageRef = useRef<HTMLDivElement>(null)
  const headerContext = useAppHeaderContext()
  const { focusMode } = useFocusMode()
  const { isShort } = useViewportProfile()
  const headerOffset = headerContext?.headerOffset ?? SECTION_ANCHOR_OFFSET_PX
  const lastSectionId = sections.at(-1)?.id ?? null
  const trailingTargetId = focusMode
    ? (focusedSectionId ?? lastSectionId)
    : lastSectionId
  // Em perfil curto a reserva do footer compacto é descontada da viewport
  // útil em ambos os modos (com e sem Modo foco): o rodapé unificado é fixo
  // e cobriria o fim do conteúdo (paginador, última linha) ao rolar até o fim.
  const shouldMeasureTrailing = measure
  const footerOffsetPx = isShort ? COMPACT_FOOTER_RESERVE_PX : 0
  const trailingSpace = useTrailingSectionSpace(
    pageRef,
    shouldMeasureTrailing ? trailingTargetId : null,
    headerOffset,
    footerOffsetPx,
  )
  const hasTrailingSpace = trailingSpace > 0

  const trailingStyleFor = (id: string): CSSProperties | undefined =>
    measure && !focusMode && hasTrailingSpace && id === trailingTargetId
      ? { marginBottom: `${trailingSpace}px` }
      : undefined

  const trailingBlockStyleFor = (id: string): CSSProperties | undefined =>
    measure && focusMode && hasTrailingSpace && id === trailingTargetId
      ? { marginBottom: `${trailingSpace}px` }
      : undefined

  return {
    pageRef,
    lastSectionId,
    trailingStyleFor,
    trailingBlockStyleFor,
    lastSectionStyle:
      lastSectionId === null ? undefined : trailingStyleFor(lastSectionId),
  }
}
