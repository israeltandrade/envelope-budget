import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  SCROLL_LOCK_FALLBACK_MS,
  computeActiveSection,
  findSectionTarget,
  resolveActiveAfterSectionsChange,
} from './sectionNavigation'

export interface UseActiveSectionOptions {
  sectionIds: readonly string[]
  /** Contêiner rolável real; `null`/omitido usa a `window`. */
  root?: Element | null
  /** Altura do cabeçalho fixo descontada da viewport (default 0). */
  offsetTop?: number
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
}: UseActiveSectionOptions): ActiveSectionResult {
  const [activeId, setActiveId] = useState<string | null>(sectionIds[0] ?? null)
  const activeIdRef = useRef<string | null>(sectionIds[0] ?? null)
  const sectionIdsRef = useRef(sectionIds)
  sectionIdsRef.current = sectionIds
  const rootRef = useRef<Element | null>(root)
  rootRef.current = root
  const offsetTopRef = useRef(offsetTop)
  offsetTopRef.current = offsetTop

  const lockedRef = useRef(false)
  const lockTimeoutRef = useRef<number | null>(null)
  const scrollEndHandlerRef = useRef<(() => void) | null>(null)

  const commitActive = useCallback((id: string | null) => {
    activeIdRef.current = id
    setActiveId(id)
  }, [])

  const recalculate = useCallback(() => {
    if (lockedRef.current) return
    const ids = sectionIdsRef.current
    if (ids.length === 0) {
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
      offsetTop: offsetTopRef.current,
    })
    const resolved = next ?? ids[0]!
    if (resolved !== activeIdRef.current) commitActive(resolved)
  }, [commitActive])

  const releaseLock = useCallback(() => {
    if (!lockedRef.current) return
    lockedRef.current = false
    if (lockTimeoutRef.current !== null) {
      window.clearTimeout(lockTimeoutRef.current)
      lockTimeoutRef.current = null
    }
    const handler = scrollEndHandlerRef.current
    if (handler !== null) {
      ;(rootRef.current ?? window).removeEventListener('scrollend', handler)
      scrollEndHandlerRef.current = null
    }
    recalculate()
  }, [recalculate])

  const beginNavigation = useCallback(
    (id: string) => {
      lockedRef.current = true
      commitActive(id)

      if (lockTimeoutRef.current !== null) {
        window.clearTimeout(lockTimeoutRef.current)
      }
      if (scrollEndHandlerRef.current !== null) {
        ;(rootRef.current ?? window).removeEventListener(
          'scrollend',
          scrollEndHandlerRef.current,
        )
      }

      const handler = () => releaseLock()
      scrollEndHandlerRef.current = handler
      ;(rootRef.current ?? window).addEventListener('scrollend', handler)
      lockTimeoutRef.current = window.setTimeout(() => {
        releaseLock()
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
    const next = resolveActiveAfterSectionsChange(
      previousIds,
      activeIdRef.current,
      sectionIds,
    )
    if (next !== activeIdRef.current) commitActive(next)
  }, [sectionIds, commitActive])

  // IntersectionObserver no contêiner rolável real + scroll/resize para a
  // regra de fim de página e para recalcular no fim do lock.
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
          recalculate()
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
    scrollEventTarget.addEventListener('scroll', recalculate, {
      passive: true,
    })
    window.addEventListener('resize', recalculate)
    recalculate()

    return () => {
      observer?.disconnect()
      scrollEventTarget.removeEventListener('scroll', recalculate)
      window.removeEventListener('resize', recalculate)
    }
  }, [sectionIds, root, recalculate])

  useEffect(
    () => () => {
      if (lockTimeoutRef.current !== null) {
        window.clearTimeout(lockTimeoutRef.current)
      }
      const handler = scrollEndHandlerRef.current
      if (handler !== null) {
        ;(rootRef.current ?? window).removeEventListener('scrollend', handler)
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
