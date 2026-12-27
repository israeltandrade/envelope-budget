import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  computeTrailingSectionSpace,
  findSectionTarget,
} from './sectionNavigation'

/**
 * Folga inferior dinâmica da última seção renderizada da lista de navegação.
 * Mede o topo dessa seção, o fim natural do conteúdo (descontando a folga já
 * aplicada) e a viewport; só devolve px > 0 quando o conteúdo restante não
 * permite ao topo da seção alcançar o alvo do cabeçalho fixo. Recalcula em
 * `resize` e em mudanças de altura do contêiner (`ResizeObserver`).
 */
export function useTrailingSectionSpace(
  pageRef: RefObject<HTMLElement | null>,
  lastSectionId: string | null,
  headerOffset: number,
  footerOffsetPx: number = 0,
): number {
  const [space, setSpace] = useState(0)
  const appliedSpaceRef = useRef(0)
  appliedSpaceRef.current = space

  useLayoutEffect(() => {
    const page = pageRef.current
    if (page === null || lastSectionId === null) {
      setSpace(0)
      return
    }

    const target = findSectionTarget(lastSectionId, page)
    if (target === null) {
      setSpace(0)
      return
    }

    const container = page.closest('main') ?? page

    const measure = () => {
      const scrollY = window.scrollY
      const lastSectionTop = target.getBoundingClientRect().top + scrollY
      const containerBottom = container.getBoundingClientRect().bottom + scrollY
      const contentBottom = containerBottom - appliedSpaceRef.current
      const next = computeTrailingSectionSpace({
        lastSectionTop,
        contentBottom,
        viewportHeight: window.innerHeight,
        headerOffset,
        footerOffsetPx,
      })
      setSpace((current) => (current === next ? current : next))
    }

    measure()

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measure())
      observer.observe(container)
      if (target !== container) observer.observe(target)
    }
    window.addEventListener('resize', measure)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [headerOffset, lastSectionId, pageRef, footerOffsetPx])

  return space
}
