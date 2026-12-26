import { useEffect, useState } from 'react'

/** Altura máxima do perfil curto de viewport (px). */
export const SHORT_VIEWPORT_MAX_HEIGHT = 720

/** Altura máxima do perfil extra-curto de viewport (px). */
export const EXTRA_SHORT_VIEWPORT_MAX_HEIGHT = 640

export interface ViewportProfile {
  height: number
  isShort: boolean
  isExtraShort: boolean
}

export function resolveViewportProfile(height: number): ViewportProfile {
  return {
    height,
    isShort: height <= SHORT_VIEWPORT_MAX_HEIGHT,
    isExtraShort: height <= EXTRA_SHORT_VIEWPORT_MAX_HEIGHT,
  }
}

/**
 * Perfil reativo da viewport derivado exclusivamente da altura útil
 * (`window.innerHeight`). Acompanha `resize`/zoom; sem persistência.
 */
export function useViewportProfile(): ViewportProfile {
  const [height, setHeight] = useState(() => window.innerHeight)

  useEffect(() => {
    const handleResize = () => setHeight(window.innerHeight)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return resolveViewportProfile(height)
}
