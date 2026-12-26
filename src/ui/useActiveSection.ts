import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  SCROLL_LOCK_FALLBACK_MS,
  computeActiveSection,
  findSectionTarget,
  resolveActiveAfterSectionsChange,
} from './sectionNavigation'

/** Janela mínima após iniciar a navegação antes de aceitar geometria divergente do alvo. */
const NAVIGATION_SETTLE_MS = 120
/** Tolerância (px) para considerar o scroll parado entre duas verificações. */
const SCROLL_STABILITY_EPSILON_PX = 1

export interface UseActiveSectionOptions {
  sectionIds: readonly string[]
  /** Contêiner rolável real; `null`/omitido usa a `window`. */
  root?: Element | null
  /** Altura do cabeçalho fixo descontada da viewport (default 0). */
  offsetTop?: number
  /**
   * Suspende recálculos por geometria (scroll/IntersectionObserver). A seção
   * ativa ainda muda por navegação explícita; ao voltar a `false`, o efeito
   * recalcula após o reflow.
   */
  suspended?: boolean
}

export interface ActiveSectionResult {
  activeId: string | null
  activeIdRef: RefObject<string | null>
  commitActive: (id: string | null) => void
  beginNavigation: (id: string) => void
  isNavigationLocked: () => boolean
}

export function useActiveSection({
  sectionIds,
  root = null,
  offsetTop = 0,
  suspended = false,
}: UseActiveSectionOptions): ActiveSectionResult {
  const [activeId, setActiveId] = useState<string | null>(sectionIds[0] ?? null)
  const activeIdRef = useRef<string | null>(sectionIds[0] ?? null)
  const sectionIdsRef = useRef(sectionIds)
  sectionIdsRef.current = sectionIds
  const rootRef = useRef<Element | null>(root)
  rootRef.current = root

  const lockedRef = useRef(false)
  const lockTimeoutRef = useRef<number | null>(null)
  const scrollEndHandlerRef = useRef<(() => void) | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const targetIdRef = useRef<string | null>(null)
  const navigationStartedAtRef = useRef(0)
  const settlingRef = useRef(false)
  const pendingCandidateRef = useRef<string | null>(null)
  const lastObservedScrollTopRef = useRef<number | null>(null)

  const clearSettlement = useCallback(() => {
    settlingRef.current = false
    pendingCandidateRef.current = null
    lastObservedScrollTopRef.current = null
  }, [])

  const commitActive = useCallback((id: string | null) => {
    activeIdRef.current = id
    setActiveId(id)
  }, [])

  const recalculateRef = useRef<() => void>(() => {})

  const scheduleRecalculate = useCallback(() => {
    if (rafIdRef.current !== null) return
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null
      recalculateRef.current()
    })
  }, [])

  const recalculate = useCallback(() => {
    if (suspended) return
    if (lockedRef.current) return
    const ids = sectionIdsRef.current
    if (ids.length === 0) {
      targetIdRef.current = null
      clearSettlement()
      if (activeIdRef.current !== null) commitActive(null)
      return
    }

    const currentRoot = rootRef.current
    const isElementRoot = currentRoot instanceof Element
    const scope: ParentNode = isElementRoot ? currentRoot : document
    const viewportHeight = isElementRoot
      ? currentRoot.clientHeight
      : window.innerHeight
    const scrollTop = isElementRoot ? currentRoot.scrollTop : window.scrollY
    const scrollHeight = isElementRoot
      ? currentRoot.scrollHeight
      : document.documentElement.scrollHeight
    const rootTop = isElementRoot ? currentRoot.getBoundingClientRect().top : 0

    const sections = []
    for (const id of ids) {
      const element = findSectionTarget(id, scope)
      if (element === null) continue
      const rect = element.getBoundingClientRect()
      sections.push({
        id,
        top: rect.top - rootTop,
        bottom: rect.bottom - rootTop,
      })
    }

    const next = computeActiveSection({
      sections,
      viewportHeight,
      scrollTop,
      scrollHeight,
      offsetTop,
    })
    const resolved = next ?? ids[0]!

    // Durante a navegação programada, não deixa uma transição suave em curso
    // sobrescrever o destino com uma seção intermediária espúria.
    const targetId = targetIdRef.current
    if (settlingRef.current && targetId !== null) {
      if (resolved === targetId) {
        clearSettlement()
        if (resolved !== activeIdRef.current) commitActive(resolved)
        return
      }

      const elapsed = Date.now() - navigationStartedAtRef.current
      const candidateStable = pendingCandidateRef.current === resolved
      const previousScrollTop = lastObservedScrollTopRef.current
      const scrollStable =
        previousScrollTop !== null &&
        Math.abs(scrollTop - previousScrollTop) < SCROLL_STABILITY_EPSILON_PX

      if (elapsed >= NAVIGATION_SETTLE_MS && candidateStable && scrollStable) {
        clearSettlement()
        if (resolved !== activeIdRef.current) commitActive(resolved)
        return
      }

      pendingCandidateRef.current = resolved
      lastObservedScrollTopRef.current = scrollTop
      scheduleRecalculate()
      return
    }

    if (resolved !== activeIdRef.current) commitActive(resolved)
  }, [clearSettlement, commitActive, offsetTop, scheduleRecalculate, suspended])

  recalculateRef.current = recalculate

  const releaseLock = useCallback(
    (scrollEnded = false) => {
      if (!lockedRef.current) return
      lockedRef.current = false
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      if (lockTimeoutRef.current !== null) {
        window.clearTimeout(lockTimeoutRef.current)
        lockTimeoutRef.current = null
      }
      const handler = scrollEndHandlerRef.current
      if (handler !== null) {
        ;(rootRef.current ?? window).removeEventListener('scrollend', handler)
        scrollEndHandlerRef.current = null
      }
      if (scrollEnded) clearSettlement()
      scheduleRecalculate()
    },
    [clearSettlement, scheduleRecalculate],
  )

  const beginNavigation = useCallback(
    (id: string) => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      if (lockTimeoutRef.current !== null) {
        window.clearTimeout(lockTimeoutRef.current)
        lockTimeoutRef.current = null
      }
      if (scrollEndHandlerRef.current !== null) {
        ;(rootRef.current ?? window).removeEventListener(
          'scrollend',
          scrollEndHandlerRef.current,
        )
        scrollEndHandlerRef.current = null
      }

      targetIdRef.current = id
      navigationStartedAtRef.current = Date.now()
      settlingRef.current = true
      pendingCandidateRef.current = null
      lastObservedScrollTopRef.current = null
      lockedRef.current = true
      commitActive(id)

      const scrollTarget: EventTarget = rootRef.current ?? window
      const handler = () => {
        releaseLock(true)
      }
      scrollEndHandlerRef.current = handler
      scrollTarget.addEventListener('scrollend', handler)
      lockTimeoutRef.current = window.setTimeout(() => {
        lockTimeoutRef.current = null
        releaseLock(false)
      }, SCROLL_LOCK_FALLBACK_MS)
    },
    [commitActive, releaseLock],
  )

  const isNavigationLocked = useCallback(() => lockedRef.current, [])

  // Fallback quando uma seção condicional some ou volta à lista.
  const previousIdsRef = useRef<readonly string[]>(sectionIds)
  useEffect(() => {
    const previousIds = previousIdsRef.current
    previousIdsRef.current = sectionIds
    const targetId = targetIdRef.current
    if (targetId !== null && !sectionIds.includes(targetId)) {
      targetIdRef.current = null
      clearSettlement()
    }
    const next = resolveActiveAfterSectionsChange(
      previousIds,
      activeIdRef.current,
      sectionIds,
    )
    if (next !== activeIdRef.current) commitActive(next)
  }, [sectionIds, commitActive, clearSettlement])

  // IntersectionObserver no contêiner rolável real + scroll/resize para a
  // regra de fim de página e para recalcular no fim do lock. Os eventos são
  // coalescidos em um único rAF por frame para evitar alternância de activeId.
  useEffect(() => {
    const currentRoot = root
    const scope: ParentNode =
      currentRoot instanceof Element ? currentRoot : document
    const elements: HTMLElement[] = []
    for (const id of sectionIds) {
      const element = findSectionTarget(id, scope)
      if (element !== null) elements.push(element)
    }

    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        () => {
          scheduleRecalculate()
        },
        {
          root: currentRoot instanceof Element ? currentRoot : null,
          rootMargin: '-20% 0px -70% 0px',
          threshold: 0,
        },
      )
      for (const element of elements) observer.observe(element)
    }

    const scrollEventTarget: EventTarget = currentRoot ?? window
    scrollEventTarget.addEventListener('scroll', scheduleRecalculate, {
      passive: true,
    })
    window.addEventListener('resize', scheduleRecalculate)
    recalculate()

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      observer?.disconnect()
      scrollEventTarget.removeEventListener('scroll', scheduleRecalculate)
      window.removeEventListener('resize', scheduleRecalculate)
    }
  }, [sectionIds, root, recalculate, scheduleRecalculate])

  useEffect(
    () => () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      if (lockTimeoutRef.current !== null) {
        window.clearTimeout(lockTimeoutRef.current)
        lockTimeoutRef.current = null
      }
      const handler = scrollEndHandlerRef.current
      if (handler !== null) {
        ;(rootRef.current ?? window).removeEventListener('scrollend', handler)
        scrollEndHandlerRef.current = null
      }
    },
    [],
  )

  return {
    activeId,
    activeIdRef,
    commitActive,
    beginNavigation,
    isNavigationLocked,
  }
}
