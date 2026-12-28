import { createContext, useContext } from 'react'
import type { ToolboxNotesService } from '../application/toolbox-notes-service'

export const ToolboxNotesContext = createContext<ToolboxNotesService | null>(
  null,
)

export function useToolboxNotesService(): ToolboxNotesService {
  const service = useContext(ToolboxNotesContext)
  if (service === null) {
    throw new Error(
      'useToolboxNotesService must be used within a ToolboxNotesContext.Provider',
    )
  }
  return service
}
