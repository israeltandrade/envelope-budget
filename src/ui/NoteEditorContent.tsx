import { useEffect, useState } from 'react'

import { resolveToolboxNoteKey } from '../application/toolbox-note-key'
import { TOOLBOX_NOTE_LABELS, type ToolboxNoteKind } from './toolboxTools'
import { NoteTextEditor } from './NoteTextEditor'
import { useToolboxNotesService } from './toolboxNotesContext'

interface NoteEditorContentProps {
  /** Nota aberta; `null` desliga o conteúdo. */
  note: ToolboxNoteKind | null
  /** ID da aba ativa: compõe as chaves `tab/{tabId}` e `section/{tabId}/{sectionId}`. */
  activeTabId: string
  /** ID da seção ativa publicada pelo scrollspy; `null` em "Sem seção ativa". */
  activeSectionId: string | null
}

/**
 * Conteúdo das Notas da Toolbox (drawer lateral + modal compacto, ADR-0013):
 * carrega o texto da chave canônica no repositório e renderiza o
 * `<NoteTextEditor>` com auto-save. A Nota geral é persistida no T2; as
 * Notas da aba e da seção mantêm o placeholder visual até T3/T4.
 */
export function NoteEditorContent({
  note,
  activeTabId,
  activeSectionId,
}: NoteEditorContentProps) {
  const service = useToolboxNotesService()
  const key =
    note === null
      ? null
      : resolveToolboxNoteKey(note, activeTabId, activeSectionId)
  const [initialText, setInitialText] = useState<string | null>(null)

  useEffect(() => {
    if (key === null) {
      setInitialText(null)
      return
    }
    let cancelled = false
    setInitialText(null)
    service.get(key).then((value) => {
      if (!cancelled) {
        setInitialText(value)
      }
    })
    return () => {
      cancelled = true
    }
  }, [service, key])

  const saveNote = (text: string) => {
    if (key === null) return
    service.set(key, text)
  }

  if (note === null) return null

  if (note !== 'general' || key === null || initialText === null) {
    return (
      <div
        aria-hidden="true"
        className="mt-3 min-h-24 rounded-lg border border-dashed border-slate-200 bg-slate-50"
      />
    )
  }

  return (
    <div className="mt-3">
      <NoteTextEditor
        initialText={initialText}
        onSave={saveNote}
        ariaLabel={TOOLBOX_NOTE_LABELS.general}
      />
    </div>
  )
}
