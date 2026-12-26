import { useCallback, useEffect, type RefObject } from 'react'

import { useAppHeaderContext } from './appHeader'
import {
  SECTION_ANCHOR_GAP_PX,
  SECTION_ANCHOR_OFFSET_PX,
} from './sectionNavigation'
import { useFocusMode } from './focusMode'

/**
 * Modo foco v1: quando ligado, trava o scroll da página dentro dos limites
 * da seção focada — não é possível rolar até a próxima/anterior seção pelo
 * scroll da página. Quando desligado (ou sem seção focada), não faz nada e
 * não adiciona listeners.
 *
 * O contêiner rolável é a `window` (mesmo modelo de rolagem de hoje); o
 * alvo é o `Disclosure` ativo dentro de `pageRef`. Os limites seguem a
 * convenção de âncora (`scroll-margin-top` = cabeçalho + respiro): o topo
 * da seção focada para no alvo do cabeçalho e o fundo nunca passa do fim
 * do cartão. Quando a seção é mais baixa que a viewport (janela
 * invertida), o limite do topo vence para que a seção permaneça visível.
 */
export function useFocusScrollLock({
  pageRef,
  focusedSectionId,
}: {
  pageRef: RefObject<HTMLElement | null>
  focusedSectionId: string | null
}): void {
  const { focusMode } = useFocusMode()
  const headerOffset =
    useAppHeaderContext()?.headerOffset ?? SECTION_ANCHOR_OFFSET_PX

  const clamp = useCallback(() => {
    if (!focusMode || focusedSectionId === null) return
    const page = pageRef.current
    if (page === null) return
    const target = page.querySelector(`[data-section-id="${focusedSectionId}"]`)
    if (!(target instanceof HTMLElement)) return

    const scrollY = window.scrollY
    const viewportHeight = window.innerHeight
    const rect = target.getBoundingClientRect()
    const top = scrollY + rect.top
    const bottom = top + rect.height

    const min = top - headerOffset - SECTION_ANCHOR_GAP_PX
    const max = bottom - viewportHeight

    let next = scrollY
    if (next > max) next = max
    if (next < min) next = min

    if (next !== scrollY) {
      window.scrollTo({ top: next, behavior: 'auto' })
    }
  }, [focusMode, focusedSectionId, pageRef, headerOffset])

  useEffect(() => {
    if (!focusMode || focusedSectionId === null) return
    clamp()
    window.addEventListener('scroll', clamp, { passive: true })
    return () => window.removeEventListener('scroll', clamp)
  }, [clamp, focusMode, focusedSectionId])
}
