import { createContext, useContext, type Context } from 'react'
import type { RuntimeInfoPort } from '../runtime/ports'

export interface RuntimeInfoContextValue {
  runtimeInfo: RuntimeInfoPort
}

export const RuntimeInfoContext: Context<RuntimeInfoContextValue | null> =
  createContext<RuntimeInfoContextValue | null>(null)

/**
 * Port de informações de runtime publicado pelo App. `null` quando fora do
 * provider (superfícies isoladas em testes não montam o painel de
 * diagnóstico, então nunca leem a fonte única sem o port real).
 */
export function useRuntimeInfo(): RuntimeInfoPort | null {
  return useContext(RuntimeInfoContext)?.runtimeInfo ?? null
}
