import {
  createContext,
  useContext,
  useEffect,
  useState,
  type RefObject,
} from 'react'
import {
  HEADER_OFFSET_CSS_VAR,
  SECTION_ANCHOR_OFFSET_PX,
  resolveHeaderOffset,
} from './sectionNavigation'

export interface ActivePageSection {
  id: string
  label: string
}

/** Lista vazia estável para abas sem seções (ex.: Backup) e fallbacks. */
export const EMPTY_PAGE_SECTIONS: readonly ActivePageSection[] = []

export interface AppHeaderContextValue {
  /** Altura real do cabeçalho fixo em px (fallback: SECTION_ANCHOR_OFFSET_PX). */
  headerOffset: number
  /** Seção ativa exibida no indicador do cabeçalho; null no topo/primeira seção. */
  activeSection: ActivePageSection | null
  setActiveSection: (section: ActivePageSection | null) => void
  /**
   * Seções da aba ativa, na ordem exibida pela barra inferior (vazia no
   * Backup). Opcionais por compatibilidade: providers existentes (inclusive
   * os de testes congelados) podem não publicá-las.
   */
  pageSections?: readonly ActivePageSection[]
  /**
   * Publica as seções da aba ativa (o `SectionNavigator` de cada página;
   * `App` limpa na troca de aba). Opcional, por compatibilidade com
   * providers existentes.
   */
  setPageSections?: (sections: readonly ActivePageSection[]) => void
}

export const AppHeaderContext = createContext<AppHeaderContextValue | null>(
  null,
)

export function useAppHeaderContext(): AppHeaderContextValue | null {
  return useContext(AppHeaderContext)
}

/**
 * Mede a altura real do `<header>` sticky e mantém `--app-header-offset`
 * sincronizada no `:root`; sem medição válida (ou sem ResizeObserver), usa o
 * fallback `SECTION_ANCHOR_OFFSET_PX`.
 */
export function useAppHeaderOffset(
  headerRef: RefObject<HTMLElement | null>,
): number {
  const [offset, setOffset] = useState(SECTION_ANCHOR_OFFSET_PX)

  useEffect(() => {
    const header = headerRef.current
    if (header === null) return

    const root = document.documentElement
    const previousValue = root.style.getPropertyValue(HEADER_OFFSET_CSS_VAR)
    const update = () => {
      const next = resolveHeaderOffset(header.getBoundingClientRect().height)
      root.style.setProperty(HEADER_OFFSET_CSS_VAR, `${next}px`)
      setOffset((current) => (current === next ? current : next))
    }

    update()

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        update()
      })
      observer.observe(header)
    }
    window.addEventListener('resize', update)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
      if (previousValue === '') {
        root.style.removeProperty(HEADER_OFFSET_CSS_VAR)
      } else {
        root.style.setProperty(HEADER_OFFSET_CSS_VAR, previousValue)
      }
    }
  }, [headerRef])

  return offset
}
