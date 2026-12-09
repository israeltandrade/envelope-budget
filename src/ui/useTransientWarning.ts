import { useEffect, useState } from 'react'

const DEFAULT_DELAY_MS = 4000

export function useTransientWarning(delayMs = DEFAULT_DELAY_MS) {
  const [warning, setWarning] = useState<string | null>(null)

  useEffect(() => {
    if (warning === null) {
      return
    }

    const timeout = window.setTimeout(() => setWarning(null), delayMs)
    return () => window.clearTimeout(timeout)
  }, [warning, delayMs])

  return [warning, setWarning] as const
}
