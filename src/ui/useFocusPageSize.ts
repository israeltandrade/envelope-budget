import { useFocusMode } from './focusMode'

/** Teto de itens apresentados por página quando o Modo foco está ativo. */
export const FOCUS_MODE_PAGE_SIZE = 5

/**
 * Tamanho de página efetivo para apresentação: no Modo foco, limita a lista
 * a no máximo 5 itens por página; fora do foco devolve o tamanho base intacto.
 */
export function useFocusPageSize(baseSize: number): number {
  const { focusMode } = useFocusMode()
  return focusMode ? Math.min(baseSize, FOCUS_MODE_PAGE_SIZE) : baseSize
}
