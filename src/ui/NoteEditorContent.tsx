import { useEffect, useState } from 'react'

import { resolveToolboxNoteKey } from '../application/toolbox-note-key'
import { toolboxNoteTitle, type ToolboxNoteKind } from './toolboxTools'
import { NoteTextEditor } from './NoteTextEditor'
import { useToolboxNotesService } from './toolboxNotesContext'

const NO_SECTION_HINT = 'Abra uma seção para anotar'

function ignoreSave() {}

interface NoteEditorContentProps {
  /** Nota aberta; `null` desliga o conteúdo. */
  note: ToolboxNoteKind | null
  /** Rótulo da aba ativa: compõe o título contextual (rótulo acessível). */
  activeTabLabel: string
  /** ID da aba ativa: compõe as chaves `tab/{tabId}` e `section/{tabId}/{sectionId}`. */
  activeTabId: string
  /** Rótulo da seção ativa; `null` em "Sem seção ativa". */
  activeSectionLabel: string | null
  /** ID da seção ativa publicada pelo scrollspy; `null` em "Sem seção ativa". */
  activeSectionId: string | null
}

/**
 * Conteúdo das Notas da Toolbox (drawer lateral + modal compacto, ADR-0013):
 * carrega o texto da chave canônica no repositório e renderiza o
 * `<NoteTextEditor>` com auto-save. Na Nota da seção sem seção ativa
 * (`key === null`), renderiza o editor desabilitado com hint e não persiste
 * nada.
 */
export function NoteEditorContent({
  note,
  activeTabLabel,
  activeTabId,
  activeSectionLabel,
  activeSectionId,
}: NoteEditorContentProps) {
  const service = useToolboxNotesService()
  const key =
    note === null
      ? null
      : resolveToolboxNoteKey(note, activeTabId, activeSectionId)
  const [loaded, setLoaded] = useState<{ key: string; text: string } | null>(
    null,
  )

  useEffect(() => {
    if (key === null) return
    let cancelled = false
    service.get(key).then((value) => {
      if (!cancelled) {
        setLoaded({ key, text: value })
      }
    })
    return () => {
      cancelled = true
    }
  }, [service, key])

  if (note === null) return null

  const ariaLabel = toolboxNoteTitle(note, activeTabLabel, activeSectionLabel)

  if (note === 'section' && key === null) {
    return (
      <div className="mt-3">
        <NoteTextEditor
          initialText=""
          onSave={ignoreSave}
          ariaLabel={ariaLabel}
          disabled
          hint={NO_SECTION_HINT}
        />
      </div>
    )
  }

  if (key === null || loaded?.key !== key) {
    return (
      <div
        aria-hidden="true"
        className="mt-3 min-h-24 rounded-lg border border-dashed border-slate-200 bg-slate-50"
      />
    )
  }

  const saveNote = (text: string) => {
    service.set(key, text)
  }

  return (
    <div className="mt-3">
      <NoteTextEditor
        key={key}
        initialText={loaded.text}
        onSave={saveNote}
        ariaLabel={ariaLabel}
      />
    </div>
  )
}
