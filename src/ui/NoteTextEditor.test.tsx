import { act, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TOOLBOX_NOTE_MAX_LENGTH } from '../domain/toolbox-note'
import { NoteTextEditor, type NoteTextEditorHandle } from './NoteTextEditor'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('NoteTextEditor (ADR-0013)', () => {
  it('renderiza textarea de altura fixa com scroll interno, teto de 2000 e sem botão', () => {
    render(
      <NoteTextEditor initialText="" onSave={vi.fn()} ariaLabel="Nota geral" />,
    )

    const textarea = screen.getByRole('textbox')
    expect(textarea.tagName).toBe('TEXTAREA')
    expect(textarea).toHaveClass('h-40', 'resize-none')
    expect((textarea as HTMLTextAreaElement).maxLength).toBe(
      TOOLBOX_NOTE_MAX_LENGTH,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(textarea).toHaveAttribute('aria-label', 'Nota geral')
  })

  it('debounce de 500 ms grava uma única vez com o texto completo', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    render(<NoteTextEditor initialText="" onSave={onSave} />)
    const textarea = screen.getByRole('textbox')

    fireEvent.change(textarea, { target: { value: 'a' } })
    fireEvent.change(textarea, { target: { value: 'ab' } })
    expect(onSave).not.toHaveBeenCalled()

    vi.advanceTimersByTime(499)
    expect(onSave).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith('ab')
  })

  it('flush aguarda a persistência do texto pendente e cancela o debounce', async () => {
    vi.useFakeTimers()
    let resolveSave: (() => void) | undefined
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve
        }),
    )
    const ref = createRef<NoteTextEditorHandle>()
    render(<NoteTextEditor ref={ref} initialText="" onSave={onSave} />)

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'rascunho' },
    })
    let flushed = false
    const pending = act(async () => {
      await ref.current?.flush()
      flushed = true
    })

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith('rascunho')
    expect(flushed).toBe(false)

    await act(async () => {
      resolveSave?.()
    })
    await pending
    expect(flushed).toBe(true)

    // A pendência já foi consumida: não há segunda gravação.
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('no unmount cancela o debounce pendente sem escrita-zumbi', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    const { unmount } = render(
      <NoteTextEditor initialText="" onSave={onSave} />,
    )

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'rascunho' },
    })
    unmount()

    // O fechamento da superfície faz flush antes de desmontar; um unmount
    // sem flush não grava e não deixa timer pendente.
    expect(onSave).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('beforeunload e pagehide fazem flush best-effort do texto pendente', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    render(<NoteTextEditor initialText="" onSave={onSave} />)

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'unload' },
    })
    window.dispatchEvent(new Event('beforeunload'))

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith('unload')

    // A pendência já foi consumida: o debounce não dispara de novo.
    vi.advanceTimersByTime(1000)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('não grava quando o texto não mudou', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    const { unmount } = render(
      <NoteTextEditor initialText="existente" onSave={onSave} />,
    )

    unmount()
    vi.advanceTimersByTime(1000)

    expect(onSave).not.toHaveBeenCalled()
  })

  it('exibe o texto inicial carregado do repositório', () => {
    render(<NoteTextEditor initialText="nota salva" onSave={vi.fn()} />)
    expect(screen.getByRole('textbox')).toHaveValue('nota salva')
  })

  it('desabilitado exibe hint associado pela descrição acessível e não grava', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    const { unmount } = render(
      <NoteTextEditor
        initialText=""
        onSave={onSave}
        ariaLabel="Nota da seção — Sem seção ativa"
        disabled
        hint="Abra uma seção para anotar"
      />,
    )

    const textarea = screen.getByRole('textbox', {
      name: 'Nota da seção — Sem seção ativa',
    })
    expect(textarea).toBeDisabled()
    expect(textarea).toHaveAccessibleDescription('Abra uma seção para anotar')
    expect(screen.getByText('Abra uma seção para anotar')).toBeInTheDocument()

    unmount()
    vi.advanceTimersByTime(1000)
    expect(onSave).not.toHaveBeenCalled()
  })
})
