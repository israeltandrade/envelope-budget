import { useEffect, useRef, useState } from 'react'

/**
 * Resultado de `useRowSelection`: o estado de seleção da página atual e as
 * ações para manipulá-lo, desacoplado de qualquer tabela ou lista em
 * particular.
 */
export interface UseRowSelectionResult {
  /** Ids atualmente selecionados (em qualquer página). */
  readonly selectedIds: Set<string>
  /** Quantidade de itens selecionados. */
  readonly selectedCount: number
  /** Id da âncora do Shift+Click, ou null quando não há âncora. */
  readonly anchorId: string | null
  /** Todas as linhas da página atual estão selecionadas. */
  readonly allPageSelected: boolean
  /** Parte (mas não todas) das linhas da página atual estão selecionadas. */
  readonly somePageSelected: boolean
  /** Ref a ser associada ao checkbox do cabeçalho. O hook mantém `checked`
   * e `indeterminate` atualizados via `useEffect`. */
  readonly headerCheckboxRef: React.RefObject<HTMLInputElement | null>
  /** Alterna a seleção de um id e define a âncora. */
  toggleSelection: (id: string) => void
  /** Seleciona ou desmarca todas as linhas da página atual. */
  handleHeaderCheckboxChange: () => void
  /** Seleciona ou desmarca as ids informadas (ex.: página visível da tabela). */
  togglePageSelection: (pageIds: readonly string[]) => void
  /** Zera a seleção e a âncora. */
  clearSelection: () => void
}

/**
 * Props de `useRowSelection`.
 *
 * - `rows`: lista ativa (resulta de um refetch). Usada para o pruning: ids
 *   selecionados que saem dela são removidos automaticamente.
 * - `pageRows`: linhas da página atual. Controla o checkbox do cabeçalho
 *   (marcado/indeterminado/desmarcado apenas desta página).
 * - `getId`: extrai o id estável de uma linha.
 * - `selectionResetKey`: quando muda (ex.: após ação em lote concluída), a
 *   seleção é limpa.
 */
export interface UseRowSelectionProps<T> {
  rows: readonly T[]
  pageRows: readonly T[]
  getId: (row: T) => string
  selectionResetKey?: number
}

/**
 * Encapsula a seleção múltipla de linhas: ids selecionados, âncora do
 * Shift+Click, checkbox do cabeçalho da página (marcado/indeterminado/
 * desmarcado), pruning automático de ids que saem da lista ativa e limpeza
 * via `selectionResetKey` após ação concluída.
 *
 * Cada instância é independente: duas chamadas com parâmetros diferentes não
 * compartilham estado.
 */
export function useRowSelection<T>({
  rows,
  pageRows,
  getId,
  selectionResetKey,
}: UseRowSelectionProps<T>): UseRowSelectionResult {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [anchorId, setAnchorId] = useState<string | null>(null)
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null)

  const selectedOnPage = pageRows.reduce(
    (count, row) => (selectedIds.has(getId(row)) ? count + 1 : count),
    0,
  )
  const allPageSelected =
    pageRows.length > 0 && selectedOnPage === pageRows.length
  const somePageSelected = selectedOnPage > 0 && !allPageSelected

  // biome-ignore lint/correctness/useExhaustiveDependencies: selectionResetKey é um sinal de reset vindo do pai após ação concluída
  useEffect(() => {
    setSelectedIds((previous) => (previous.size === 0 ? previous : new Set()))
    setAnchorId(null)
  }, [selectionResetKey])

  // A refetch pode remover ids previamente selecionados: mantém apenas os
  // que ainda estão na lista ativa. O mesmo passe descarta a âncora quando
  // a linha âncora some.
  useEffect(() => {
    const liveIds = new Set(rows.map((row) => getId(row)))
    setSelectedIds((previous) => {
      if (previous.size === 0) return previous
      const next = new Set([...previous].filter((id) => liveIds.has(id)))
      return next.size === previous.size ? previous : next
    })
    setAnchorId((previous) =>
      previous !== null && !liveIds.has(previous) ? null : previous,
    )
  }, [rows, getId])

  // O checkbox do cabeçalho reflete marcado/indeterminado/desmarcado apenas
  // da página atual, controlado por ref + useEffect. `indeterminate` é uma
  // propriedade do DOM (não um atributo React), então é atualizada aqui.
  useEffect(() => {
    if (headerCheckboxRef.current !== null) {
      headerCheckboxRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected])

  /** Drops the whole selection and the Shift+Click anchor. */
  function clearSelection() {
    setSelectedIds((previous) => (previous.size === 0 ? previous : new Set()))
    setAnchorId(null)
  }

  function toggleSelection(id: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setAnchorId(id)
  }

  function togglePageSelection(ids: readonly string[]) {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      const allSelected = ids.length > 0 && ids.every((id) => previous.has(id))
      for (const id of ids) {
        if (allSelected) next.delete(id)
        else next.add(id)
      }
      return next
    })
    setAnchorId(null)
  }

  function handleHeaderCheckboxChange() {
    togglePageSelection(pageRows.map((row) => getId(row)))
  }

  return {
    selectedIds,
    selectedCount: selectedIds.size,
    anchorId,
    allPageSelected,
    somePageSelected,
    headerCheckboxRef,
    toggleSelection,
    handleHeaderCheckboxChange,
    togglePageSelection,
    clearSelection,
  }
}
