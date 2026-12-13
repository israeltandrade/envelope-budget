import { useEffect, useRef, useState } from 'react'

import { errorMessage } from './errors'

export interface EntityList<T> {
  /**
   * The loaded data, or null while the first load has not arrived. Kept
   * across reloads, so a refetch never blanks what is already on screen.
   */
  data: T | null
  isLoading: boolean
  loadError: string | null
  /** Reloads now; keeps the previous data while the new one arrives. */
  refetch: () => void
}

/**
 * One implementation of the load pattern every list page shares: start the
 * load, cancel on unmount, surface loading and load error, and refetch on
 * demand. The caller owns the data's shape — the loader maps whatever the
 * services return into the ready-to-use shape — and derives it in render
 * with defaults while data is still null.
 *
 * The deps decide when to reload, as with useEffect; the load closure may
 * change identity every render without triggering a reload.
 */
export function useEntityList<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
): EntityList<T> {
  const [data, setData] = useState<T | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  // The closure is recreated every render; only the deps may reload.
  const loadRef = useRef(load)
  loadRef.current = load

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshToken is a manual refetch trigger, not read by the effect
  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    loadRef
      .current()
      .then((result) => {
        if (!cancelled) {
          setData(result)
          setLoadError(null)
        }
      })
      .catch((failure: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(failure))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
    // The caller declares the reload dependencies, as with useEffect.
  }, [...deps, refreshToken])

  return {
    data,
    isLoading,
    loadError,
    refetch: () => setRefreshToken((token) => token + 1),
  }
}
