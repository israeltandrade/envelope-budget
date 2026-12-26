import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

import { useSectionFade } from './useSectionFade'

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue({ matches }),
  })
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  if (originalMatchMedia !== undefined) {
    Object.defineProperty(window, 'matchMedia', originalMatchMedia)
  } else {
    Reflect.deleteProperty(window, 'matchMedia')
  }
})

describe('useSectionFade', () => {
  it('segue out → in → idle, notificando cada fase com os ids corretos', () => {
    const notifyFade = vi.fn()
    const { result } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'receitas', notifyFade)
    })

    // Fase out: seção atual opaca 0.
    expect(result.current.phase).toBe('out')
    expect(result.current.exitingSectionId).toBe('fontes')
    expect(result.current.enteringSectionId).toBe(null)
    expect(notifyFade).toHaveBeenLastCalledWith('out', 'fontes', null)

    // 150 ms: inicia o fade in da nova seção (a que saía permanece opaca 0).
    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(result.current.phase).toBe('in')
    expect(result.current.exitingSectionId).toBe('fontes')
    expect(result.current.enteringSectionId).toBe('receitas')
    expect(notifyFade).toHaveBeenLastCalledWith('in', 'fontes', 'receitas')

    // 150 ms: transição encerrada.
    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(result.current.phase).toBe('idle')
    expect(result.current.exitingSectionId).toBe(null)
    expect(result.current.enteringSectionId).toBe(null)
    expect(notifyFade).toHaveBeenLastCalledWith('idle', null, null)

    expect(notifyFade.mock.calls.map((c) => c[0])).toEqual([
      'out',
      'in',
      'idle',
    ])
  })

  it('ignorar navegação para a mesma seção', () => {
    const notifyFade = vi.fn()
    const { result } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'fontes', notifyFade)
    })

    expect(result.current.phase).toBe('idle')
    expect(result.current.exitingSectionId).toBe(null)
    expect(notifyFade).toHaveBeenLastCalledWith('idle', null, null)
  })

  it('ignora uma segunda navegação enquanto a transição está em andamento', () => {
    const notifyFade = vi.fn()
    const { result } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'receitas', notifyFade)
    })
    act(() => {
      result.current.startFade('receitas', 'envelopes', notifyFade)
    })

    expect(result.current.phase).toBe('out')
    expect(result.current.exitingSectionId).toBe('fontes')
    expect(notifyFade.mock.calls.map((c) => c[0])).toEqual(['out'])
  })

  it('com prefers-reduced-motion ativo, não há estados intermediários', () => {
    setReducedMotion(true)
    const notifyFade = vi.fn()
    const { result } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'receitas', notifyFade)
    })

    expect(result.current.phase).toBe('idle')
    expect(result.current.exitingSectionId).toBe(null)
    expect(result.current.enteringSectionId).toBe(null)
    expect(notifyFade).toHaveBeenLastCalledWith('idle', null, null)
  })

  it('limpa timeouts pendentes ao desmontar', () => {
    const notifyFade = vi.fn()
    const { result, unmount } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'receitas', notifyFade)
    })
    unmount()

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(notifyFade.mock.calls.map((c) => c[0])).toEqual(['out'])
  })
})
