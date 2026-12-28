import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'

import { TOOLBOX_NOTE_MAX_LENGTH } from '../domain/toolbox-note'

/** Janela de debounce do auto-save (ADR-0013). */
const AUTOSAVE_DELAY_MS = 500

const NOTE_TEXTAREA_CLASS =
  'h-40 w-full resize-none overflow-y-auto overscroll-contain rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none transition-colors focus:border-slate-500 focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500'

export interface NoteTextEditorHandle {
  /**
   * Cancela o debounce pendente e aguarda a gravação do texto pendente.
   * Chamado pelo fechamento da superfície (garantia de persistência).
   */
  flush(): Promise<void>
}

interface NoteTextEditorProps {
  /** Texto carregado do repositório na abertura do editor. */
  initialText: string
  /** Persistência: chamado pelo debounce e pelo flush. */
  onSave: (text: string) => unknown
  /** Rótulo acessível da textarea (título contextual da Nota). */
  ariaLabel?: string
  /** Estado "Sem seção ativa": textarea bloqueada, sem persistência. */
  disabled?: boolean
  /** Hint exibido e associado à textarea via `aria-describedby`. */
  hint?: string
}

/**
 * Editor de texto livre das Notas da Toolbox (ADR-0013): textarea de altura
 * fixa com scroll interno, auto-save com debounce de 500 ms, flush (await) no
 * fechamento da superfície, cancelamento do debounce pendente no unmount
 * (sem escrita-zumbi) e `beforeunload`/`pagehide` best-effort. Sem botão
 * "Salvar" — o contrato de botões do drawer/modal continua `['Fechar']`.
 */
export const NoteTextEditor = forwardRef<
  NoteTextEditorHandle,
  NoteTextEditorProps
>(function NoteTextEditor(
  { initialText, onSave, ariaLabel, disabled = false, hint },
  ref,
) {
  const [text, setText] = useState(initialText)
  const pendingRef = useRef<string | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave
  const hintId = useId()

  const flush = useCallback(async () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    if (pendingRef.current === null) return
    const pending = pendingRef.current
    pendingRef.current = null
    await onSaveRef.current(pending)
  }, [])

  useImperativeHandle(ref, () => ({ flush }), [flush])

  // `beforeunload`/`pagehide`: best-effort apenas (ADR-0013). No unmount,
  // cancela o debounce pendente sem gravar (sem escrita-zumbi); o
  // fechamento da superfície aguarda `flush()` antes de desmontar.
  useEffect(() => {
    const flushBestEffort = () => {
      void flush()
    }
    window.addEventListener('beforeunload', flushBestEffort)
    window.addEventListener('pagehide', flushBestEffort)
    return () => {
      window.removeEventListener('beforeunload', flushBestEffort)
      window.removeEventListener('pagehide', flushBestEffort)
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      pendingRef.current = null
    }
  }, [flush])

  const scheduleSave = (next: string) => {
    pendingRef.current = next
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
    }
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null
      void flush()
    }, AUTOSAVE_DELAY_MS)
  }

  return (
    <div>
      <textarea
        value={text}
        disabled={disabled}
        maxLength={TOOLBOX_NOTE_MAX_LENGTH}
        aria-label={ariaLabel}
        aria-describedby={hint !== undefined ? hintId : undefined}
        onChange={(event) => {
          const next = event.target.value.slice(0, TOOLBOX_NOTE_MAX_LENGTH)
          setText(next)
          scheduleSave(next)
        }}
        className={NOTE_TEXTAREA_CLASS}
      />
      {hint !== undefined && (
        <p id={hintId} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  )
})
