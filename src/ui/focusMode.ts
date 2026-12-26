import { createContext, useContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export interface FocusModeContextValue {
  /** Modo foco ligado (true) ou desligado (false). */
  focusMode: boolean
  setFocusMode: Dispatch<SetStateAction<boolean>>
}

const FALLBACK_FOCUS_MODE: FocusModeContextValue = {
  focusMode: false,
  setFocusMode: () => undefined,
}

export const FocusModeContext = createContext<FocusModeContextValue | null>(
  null,
)

/**
 * Fallback seguro: sem provider na árvore (testes diretos de página), o Modo
 * foco é tratado como desligado e a escrita é um no-op.
 */
export function useFocusMode(): FocusModeContextValue {
  return useContext(FocusModeContext) ?? FALLBACK_FOCUS_MODE
}
