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

export interface AppHeaderContextValue {
  /** Altura real do cabeçalho fixo em px (fallback: SECTION_ANCHOR_OFFSET_PX). */
  headerOffset: number
  /** Seção ativa exibida no indicador do cabeçalho; null no topo/primeira seção. */
  activeSection: ActivePageSection | null
  setActiveSection: (section: ActivePageSection | null) => void
  /**
   * Rótulo da aba ativa (para títulos contextuais das Notas nas
   * superfícies da Toolbox). Opcional por compatibilidade: providers
   * existentes (inclusive os de testes congelados) podem não publicá-lo.
   */
  activeTabLabel?: string
  /**
   * ID da aba ativa (`plan`, `movements`, ...), usado para compor a chave
   * canônica das Notas da aba/seção (`tab/{tabId}`, `section/{tabId}/{sectionId}`).
   * Opcional pela mesma razão de `activeTabLabel`.
   */
  activeTabId?: string
  /**
   * Abre o modal global de Backup (ação de utilidade na toolbar, Q7).
   * Opcional por compatibilidade com providers de teste.
   */
  openBackup?: () => void
  /**
   * Abre o modal global de Reset (ação de utilidade na toolbar, ADR-0022).
   * Opcional por compatibilidade com providers de teste.
   */
  openReset?: () => void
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
