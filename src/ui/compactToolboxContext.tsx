import { createContext, useContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { ToolboxNoteKind } from '../domain/toolbox-note'

export interface CompactToolboxState {
  /** Nota selecionada na barra compacta (preservada entre abas). */
  openNote: ToolboxNoteKind | null
  /** Toggle visual de tema escuro da barra compacta (preservado entre abas). */
  darkMode: boolean
  setDarkMode: Dispatch<SetStateAction<boolean>>
  /** Abre/fecha a Nota na superfície compacta (flush antes de fechar/trocar). */
  toggleNote: (note: ToolboxNoteKind) => void
  /** Fecha a Nota compacta após flush do texto pendente. */
  closeNote: () => void
}

export const CompactToolboxContext = createContext<CompactToolboxState | null>(
  null,
)

export function useCompactToolboxContext(): CompactToolboxState | null {
  return useContext(CompactToolboxContext)
}
