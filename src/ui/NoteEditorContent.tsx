import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'

import { resolveToolboxNoteKey } from '../application/toolbox-note-key'
import type { ToolboxNoteKind } from '../domain/toolbox-note'
import { toolboxNoteTitle } from './toolboxTools'
import { NoteTextEditor, type NoteTextEditorHandle } from './NoteTextEditor'
import { useToolboxNotesService } from './toolboxNotesContext'

const NO_SECTION_HINT = 'Abra uma seção para anotar'

function ignoreSave() {}

export interface NoteEditorContentHandle {
  /** Aguarda a gravação do texto pendente do editor ativo (se houver). */
  flush(): Promise<void>
}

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
export const NoteEditorContent = forwardRef<
  NoteEditorContentHandle,
  NoteEditorContentProps
>(function NoteEditorContent(
  { note, activeTabLabel, activeTabId, activeSectionLabel, activeSectionId },
  ref,
) {
  const service = useToolboxNotesService()
  const key =
    note === null
      ? null
      : resolveToolboxNoteKey(note, activeTabId, activeSectionId)
  const [loaded, setLoaded] = useState<{ key: string; text: string } | null>(
    null,
  )
  const editorRef = useRef<NoteTextEditorHandle>(null)

  useImperativeHandle(
    ref,
    () => ({ flush: () => editorRef.current?.flush() ?? Promise.resolve() }),
    [],
  )

  useEffect(() => {
    let cancelled = false
    async function sync() {
      // Garante a gravação do texto pendente da chave anterior antes de
      // trocar de editor (ex.: mudança de seção/aba com a Nota aberta).
      const previousEditor = editorRef.current
      if (previousEditor !== null) {
        await previousEditor.flush()
      }
      if (cancelled) return
      if (key === null) {
        setLoaded(null)
        return
      }
      const text = await service.get(key)
      if (!cancelled) {
        setLoaded({ key, text })
      }
    }
    void sync()
    return () => {
      cancelled = true
    }
  }, [service, key])

  if (note === null) return null

  const ariaLabel = toolboxNoteTitle(note, activeTabLabel, activeSectionLabel)

  if (note === 'section' && key === null) {
    if (loaded === null) {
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
    return (
      <div className="mt-3">
        <div className="hidden">
          <NoteTextEditor
            key={loaded.key}
            ref={editorRef}
            initialText={loaded.text}
            onSave={(text) =>
              service.set(loaded.key, text).then(() => undefined)
            }
            ariaLabel={ariaLabel}
          />
        </div>
      </div>
    )
  }

  const stale = loaded !== null && loaded.key !== key

  return (
    <div className="mt-3">
      {loaded !== null && (
        <div className={stale ? 'hidden' : undefined}>
          <NoteTextEditor
            key={loaded.key}
            ref={editorRef}
            initialText={loaded.text}
            onSave={(text) =>
              service.set(loaded.key, text).then(() => undefined)
            }
            ariaLabel={ariaLabel}
          />
        </div>
      )}
      {loaded?.key !== key && (
        <div
          aria-hidden="true"
          className="min-h-24 rounded-lg border border-dashed border-slate-200 bg-slate-50"
        />
      )}
    </div>
  )
})
