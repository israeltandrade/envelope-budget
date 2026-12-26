import { useFocusMode } from './focusMode'
import { useViewportProfile } from './useViewportProfile'

/** Teto de itens apresentados por página quando o Modo foco está ativo. */
export const FOCUS_MODE_PAGE_SIZE = 5

/** Teto de itens no Modo foco quando a viewport é extra-curta (≤ 640px). */
export const FOCUS_MODE_PAGE_SIZE_EXTRA_SHORT = 4

/**
 * Tamanho de página efetivo para apresentação: no Modo foco, limita a lista
 * a no máximo 5 itens por página (4 em viewport extra-curta); fora do foco
 * devolve o tamanho base intacto.
 */
export function useFocusPageSize(baseSize: number): number {
  const { focusMode } = useFocusMode()
  const { isExtraShort } = useViewportProfile()
  if (!focusMode) return baseSize
  const cap = isExtraShort
    ? FOCUS_MODE_PAGE_SIZE_EXTRA_SHORT
    : FOCUS_MODE_PAGE_SIZE
  return Math.min(baseSize, cap)
}
