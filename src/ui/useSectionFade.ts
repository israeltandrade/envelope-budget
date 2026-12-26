import { useCallback, useEffect, useRef, useState } from 'react'

import { prefersReducedMotion } from './sectionNavigation'

/** Duração (ms) de cada metade da transição de fade (fade out e fade in). */
export const SECTION_FADE_MS = 150

export type FadePhase = 'idle' | 'out' | 'in'

export interface SectionFadeOptions {
  /**
   * No Modo foco a seção que sai deixa o layout imediatamente; só a entrante
   * faz fade-in (~150ms) antes de voltar a `idle`.
   */
  fadeInOnly?: boolean
}

export interface SectionFadeControls {
  /**
   * Fase da transição: `idle` fora de transição, `out` enquanto a seção
   * atual some e `in` enquanto a nova seção aparece.
   */
  phase: FadePhase
  /** Id da seção saindo durante o fade out (fase `out`). */
  exitingSectionId: string | null
  /** Id da seção entrando durante o fade in (fase `in`). */
  enteringSectionId: string | null
  /**
   * Inicia a transição visual de fade entre seções:
   * fade out da seção atual (~150ms) → troca de seção (feita de forma
   * imediata pelo chamador) → fade in da seção alvo (~150ms).
   *
   * `notifyFade` é chamado a cada mudança de fase (out → in → idle), para
   * que o consumidor espelhe o estado e anime as opacidades.
   *
   * Com `prefers-reduced-motion` ativo, não há estados intermediários: a
   * chamada notifica `idle` uma vez e não aplica classes de transição.
   */
  startFade: (
    exitingSectionId: string | null,
    enteringSectionId: string,
    notifyFade: (
      phase: FadePhase,
      exitingSectionId: string | null,
      enteringSectionId: string | null,
    ) => void,
    options?: SectionFadeOptions,
  ) => void
}

/**
 * Orquestra a transição de fade entre seções, de forma sequencial:
 * `out` (seção atual some) → `in` (nova seção aparece) → `idle`.
 *
 * A troca lógica da seção (`activeId` + scroll) é de responsabilidade do
 * chamador e acontece de forma imediata (síncrona), para não atrasar o
 * `aria-current` nem o posicionamento no topo.
 */
export function useSectionFade(): SectionFadeControls {
  const reducedMotion = prefersReducedMotion()
  const [phase, setPhase] = useState<FadePhase>('idle')
  const [exitingSectionId, setExitingSectionId] = useState<string | null>(null)
  const [enteringSectionId, setEnteringSectionId] = useState<string | null>(
    null,
  )
  const timeoutRef = useRef<number | null>(null)
  const transitionRef = useRef(false)

  const clearTimeoutRef = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearTimeoutRef()
      transitionRef.current = false
    }
  }, [clearTimeoutRef])

  const startFade = useCallback(
    (
      exitingSectionIdParam: string | null,
      enteringSectionIdParam: string,
      notifyFade: (
        phase: FadePhase,
        exitingSectionId: string | null,
        enteringSectionId: string | null,
      ) => void,
      options?: SectionFadeOptions,
    ) => {
      if (exitingSectionIdParam === enteringSectionIdParam) {
        notifyFade('idle', null, null)
        return
      }
      if (reducedMotion) {
        setPhase('idle')
        setExitingSectionId(null)
        setEnteringSectionId(null)
        notifyFade('idle', null, null)
        return
      }
      if (transitionRef.current) return

      transitionRef.current = true
      if (options?.fadeInOnly === true) {
        setPhase('in')
        setExitingSectionId(null)
        setEnteringSectionId(enteringSectionIdParam)
        notifyFade('in', null, enteringSectionIdParam)

        timeoutRef.current = window.setTimeout(() => {
          timeoutRef.current = null
          if (!transitionRef.current) return
          setPhase('idle')
          setExitingSectionId(null)
          setEnteringSectionId(null)
          transitionRef.current = false
          notifyFade('idle', null, null)
        }, SECTION_FADE_MS)
        return
      }
      setPhase('out')
      setExitingSectionId(exitingSectionIdParam)
      setEnteringSectionId(null)
      notifyFade('out', exitingSectionIdParam, null)

      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null
        if (!transitionRef.current) return
        setPhase('in')
        // A seção que saía permanece opaca 0 durante o fade in; só é
        // liberada quando a transição encerra.
        setEnteringSectionId(enteringSectionIdParam)
        notifyFade('in', exitingSectionIdParam, enteringSectionIdParam)

        timeoutRef.current = window.setTimeout(() => {
          timeoutRef.current = null
          if (!transitionRef.current) return
          setPhase('idle')
          setExitingSectionId(null)
          setEnteringSectionId(null)
          transitionRef.current = false
          notifyFade('idle', null, null)
        }, SECTION_FADE_MS)
      }, SECTION_FADE_MS)
    },
    [reducedMotion],
  )

  return {
    phase,
    exitingSectionId,
    enteringSectionId,
    startFade,
  }
}
