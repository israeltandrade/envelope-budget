import { useLayoutEffect, useRef } from 'react'

import { useFocusMode } from './focusMode'
import { navigateToPageTop, navigateToSection } from './sectionNavigation'

/**
 * Reposiciona a viewport quando o Modo foco é ligado ou desligado:
 * - ao ligar, ancora a seção focada (primeira seção → topo da página
 *   preservando o título da aba; demais → âncora do card abaixo do header);
 * - ao desligar, ancora a seção que estava focada, para mantê-la em contexto
 *   depois que as demais voltam ao fluxo.
 *
 * Usa `behavior: 'auto'` para não concorrer com o fade-in. Guarda o último id
 * focado em ref porque a seção focada derivada fica nula ao desligar.
 */
export function useFocusAnchor({
  focusedSectionId,
  firstSectionId,
}: {
  focusedSectionId: string | null
  firstSectionId: string | null
}): void {
  const { focusMode } = useFocusMode()
  const lastFocusedRef = useRef<string | null>(focusedSectionId)
  const previousFocusModeRef = useRef(false)

  useLayoutEffect(() => {
    if (focusedSectionId !== null) lastFocusedRef.current = focusedSectionId

    const previousFocusMode = previousFocusModeRef.current
    previousFocusModeRef.current = focusMode

    if (focusMode) {
      if (!previousFocusMode) {
        const id = focusedSectionId ?? lastFocusedRef.current
        if (id !== null) anchorSection(id, firstSectionId)
      }
      return
    }

    if (previousFocusMode) {
      const id = lastFocusedRef.current
      if (id !== null) anchorSection(id, firstSectionId)
    }
  })
}

function anchorSection(id: string, firstSectionId: string | null): void {
  if (id === firstSectionId) {
    navigateToPageTop(id, { reducedMotion: true })
  } else {
    navigateToSection(id, { reducedMotion: true })
  }
}
