import { useEffect, useState } from 'react'

/** Altura máxima do perfil curto de viewport (px). */
export const SHORT_VIEWPORT_MAX_HEIGHT = 720

/** Altura máxima do perfil extra-curto de viewport (px). */
export const EXTRA_SHORT_VIEWPORT_MAX_HEIGHT = 640

/**
 * Largura mínima (exclusiva) para a Toolbox lateral. Abaixo dela o acesso
 * compacto à Toolbox aparece (critério OR com a altura curta).
 */
export const COMPACT_TOOLBOX_WIDTH_BREAKPOINT = 1872

export interface ViewportProfile {
  width: number
  height: number
  isShort: boolean
  isExtraShort: boolean
  isCompactToolbox: boolean
}

export function resolveViewportProfile(
  height: number,
  width: number = COMPACT_TOOLBOX_WIDTH_BREAKPOINT,
): ViewportProfile {
  return {
    width,
    height,
    isShort: height <= SHORT_VIEWPORT_MAX_HEIGHT,
    isExtraShort: height <= EXTRA_SHORT_VIEWPORT_MAX_HEIGHT,
    isCompactToolbox:
      width < COMPACT_TOOLBOX_WIDTH_BREAKPOINT ||
      height <= SHORT_VIEWPORT_MAX_HEIGHT,
  }
}

/**
 * Perfil reativo da viewport derivado da altura e largura úteis
 * (`window.innerHeight`/`window.innerWidth`). Acompanha `resize`/zoom; sem
 * persistência.
 */
export function useViewportProfile(): ViewportProfile {
  const [viewport, setViewport] = useState(() => ({
    height: window.innerHeight,
    width: window.innerWidth,
  }))

  useEffect(() => {
    const handleResize = () =>
      setViewport({
        height: window.innerHeight,
        width: window.innerWidth,
      })
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return resolveViewportProfile(viewport.height, viewport.width)
}
