import type { RefObject } from 'react'

import type { ToolboxNoteKind } from '../domain/toolbox-note'
import { Dialog } from './Dialog'
import {
  NoteEditorContent,
  type NoteEditorContentHandle,
} from './NoteEditorContent'
import {
  TOOLBOX_NOTE_LABELS,
  toolboxNoteSubtitle,
  toolboxNoteTitle,
} from './toolboxTools'

export const COMPACT_NOTE_DIALOG_ID = 'toolbox-compacto-nota'

interface CompactNoteDialogProps {
  /** Nota selecionada (preferência preservada entre abas, mesmo suspensa). */
  selectedNote: ToolboxNoteKind | null
  /**
   * Nota visível: `null` suspende a Nota da seção em abas sem seção (ex.:
   * Backup) mantendo o editor montado para fazer flush do rascunho.
   */
  visibleNote: ToolboxNoteKind | null
  activeTabLabel: string
  activeTabId: string
  activeSectionLabel: string | null
  activeSectionId: string | null
  onClose: () => void
  editorRef?: RefObject<NoteEditorContentHandle | null>
}

/** Modal de Nota da Toolbox compacta (compartilhado entre abas no App). */
export function CompactNoteDialog({
  selectedNote,
  visibleNote,
  activeTabLabel,
  activeTabId,
  activeSectionLabel,
  activeSectionId,
  onClose,
  editorRef,
}: CompactNoteDialogProps) {
  if (selectedNote === null) return null

  return (
    <Dialog
      id={COMPACT_NOTE_DIALOG_ID}
      open={visibleNote !== null}
      title={TOOLBOX_NOTE_LABELS[selectedNote]}
      subtitle={
        toolboxNoteSubtitle(selectedNote, activeTabLabel, activeSectionLabel) ??
        undefined
      }
      titleAriaLabel={toolboxNoteTitle(
        selectedNote,
        activeTabLabel,
        activeSectionLabel,
      )}
      onClose={onClose}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] transition-colors hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none"
        >
          Fechar
        </button>
      </div>
      <NoteEditorContent
        ref={editorRef}
        note={selectedNote}
        activeTabLabel={activeTabLabel}
        activeTabId={activeTabId}
        activeSectionLabel={activeSectionLabel}
        activeSectionId={activeSectionId}
      />
    </Dialog>
  )
}
