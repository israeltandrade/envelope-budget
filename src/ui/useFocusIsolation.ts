import { useAppHeaderContext } from './appHeader'
import { useFocusMode } from './focusMode'

/**
 * Modo foco v1: quando ligado, apenas a seção focada deve ser exibida como
 * conteúdo principal. Devolve o `id` da seção que deve permanecer visível:
 * - `focusMode` desligado → `null` (sem isolamento; 100% do comportamento atual).
 * - `focusMode` ligado com `activeSection` publicado pelo scrollspy → esse `id`.
 * - `focusMode` ligado sem `activeSection` (topo absoluto antes da primeira
 *   medição) → primeira seção da lista.
 *
 * Sem provider na árvore (testes diretos de página), `useFocusMode()` cai no
 * fallback desligado, então o isolamento nunca é ativado acidentalmente.
 */
export function useFocusedSectionId(
  sectionIds: readonly string[],
): string | null {
  const { focusMode } = useFocusMode()
  const activeSection = useAppHeaderContext()?.activeSection ?? null

  if (!focusMode) return null
  return activeSection?.id ?? sectionIds[0] ?? null
}
