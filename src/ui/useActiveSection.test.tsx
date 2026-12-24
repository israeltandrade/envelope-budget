import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SCROLL_LOCK_FALLBACK_MS,
  SECTION_ANCHOR_OFFSET_PX,
} from './sectionNavigation'
import { useActiveSection, type ActiveSectionResult } from './useActiveSection'

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []
  readonly root: Element | Document | null
  readonly rootMargin: string
  readonly thresholds: readonly number[]
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
  takeRecords = () => []

  constructor(
    public callback: IntersectionObserverCallback,
    public options?: IntersectionObserverInit,
  ) {
    this.root = options?.root ?? null
    this.rootMargin = options?.rootMargin ?? ''
    const threshold = options?.threshold
    this.thresholds = Array.isArray(threshold) ? threshold : [threshold ?? 0]
    MockIntersectionObserver.instances.push(this)
  }

  trigger() {
    this.callback([], this as unknown as IntersectionObserver)
  }
}

interface HarnessProps {
  ids: readonly string[]
  root?: Element | null
  offsetTop?: number
  onResult: (result: ActiveSectionResult) => void
}

function Harness({ ids, root = null, offsetTop = 0, onResult }: HarnessProps) {
  const result = useActiveSection({ sectionIds: ids, root, offsetTop })
  useEffect(() => {
    onResult(result)
  })
  return <span data-testid="active">{result.activeId ?? 'none'}</span>
}

type Rect = { top: number; bottom: number }

function makeRect({ top, bottom }: Rect): DOMRect {
  return {
    top,
    bottom,
    left: 0,
    right: 0,
    width: 0,
    height: bottom - top,
    x: 0,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

const originalIntersectionObserver = globalThis.IntersectionObserver

function setWindowMetrics({
  scrollY = 0,
  innerHeight = 800,
  scrollHeight = 3000,
}: {
  scrollY?: number
  innerHeight?: number
  scrollHeight?: number
}) {
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: innerHeight,
  })
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    value: scrollY,
  })
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: scrollHeight,
  })
}

function mountSections(ids: readonly string[], rects: Map<string, Rect>) {
  for (const id of ids) {
    const section = document.createElement('section')
    section.dataset.sectionId = id
    section.getBoundingClientRect = () =>
      makeRect(rects.get(id) ?? { top: 0, bottom: 0 })
    document.body.append(section)
  }
}

function renderHook(
  ids: readonly string[],
  root: Element | null = null,
  offsetTop: number = 0,
) {
  const holder: { current: ActiveSectionResult | null } = { current: null }
  const history: (string | null)[] = []
  const handleResult = (result: ActiveSectionResult) => {
    holder.current = result
    if (history.at(-1) !== result.activeId) history.push(result.activeId)
  }
  const view = render(
    <Harness
      ids={ids}
      root={root}
      offsetTop={offsetTop}
      onResult={handleResult}
    />,
  )
  return {
    holder,
    history,
    view,
    rerender: (nextIds: readonly string[]) =>
      view.rerender(
        <Harness
          ids={nextIds}
          root={root}
          offsetTop={offsetTop}
          onResult={handleResult}
        />,
      ),
  }
}

async function flushRaf(frames = 1) {
  for (let index = 0; index < frames; index += 1) {
    if (vi.isFakeTimers()) {
      act(() => {
        vi.advanceTimersByTime(16)
      })
    } else {
      await act(async () => {
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => resolve())
        })
      })
    }
  }
}

describe('useActiveSection', () => {
  beforeEach(() => {
    MockIntersectionObserver.instances = []
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver
    setWindowMetrics({})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    document.body.innerHTML = ''
    globalThis.IntersectionObserver = originalIntersectionObserver
    Reflect.deleteProperty(window, 'innerHeight')
    Reflect.deleteProperty(window, 'scrollY')
    Reflect.deleteProperty(document.documentElement, 'scrollHeight')
  })

  it('usa a primeira seção quando a página não é rolável', () => {
    setWindowMetrics({ innerHeight: 800, scrollHeight: 600 })
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 400 }],
      ['b', { top: 432, bottom: 800 }],
    ])
    mountSections(['a', 'b'], rects)
    renderHook(['a', 'b'])
    expect(screen.getByTestId('active')).toHaveTextContent('a')
  })

  it('acompanha rolagem manual e mantém activeIdRef em sincronia', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    const { holder } = renderHook(['a', 'b', 'c'])
    expect(screen.getByTestId('active')).toHaveTextContent('a')
    expect(holder.current?.activeIdRef.current).toBe('a')

    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: 32, bottom: 532 })
    rects.set('c', { top: 564, bottom: 1064 })
    setWindowMetrics({ scrollY: 500 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()

    expect(screen.getByTestId('active')).toHaveTextContent('b')
    expect(holder.current?.activeIdRef.current).toBe('b')
  })

  it('acompanha rolagem manual com offsetTop 64: topo a 64px do topo é a ativa', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    const { holder } = renderHook(
      ['a', 'b', 'c'],
      null,
      SECTION_ANCHOR_OFFSET_PX,
    )
    expect(screen.getByTestId('active')).toHaveTextContent('a')

    // Sob a barra fixa de 64px, o topo de 'b' assenta a 64px do topo da
    // viewport: dentro da faixa deslocada (211,2–284,8), 'b' é a ativa.
    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: SECTION_ANCHOR_OFFSET_PX, bottom: 564 })
    rects.set('c', { top: 596, bottom: 1096 })
    setWindowMetrics({ scrollY: 500 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()

    expect(screen.getByTestId('active')).toHaveTextContent('b')
    expect(holder.current?.activeIdRef.current).toBe('b')
  })

  it('acompanha rolagem manual com offset real de 72px (altura medida do header)', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    const { holder } = renderHook(['a', 'b', 'c'], null, 72)
    expect(screen.getByTestId('active')).toHaveTextContent('a')

    // 'b' com topo a 288px cruza só a faixa deslocada por 72px
    // (217,6–290,4); com o fallback de 64px (211,2–284,8) ficaria em 'a'.
    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: 288, bottom: 788 })
    rects.set('c', { top: 820, bottom: 1320 })
    setWindowMetrics({ scrollY: 244 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()

    expect(screen.getByTestId('active')).toHaveTextContent('b')
    expect(holder.current?.activeIdRef.current).toBe('b')
  })

  it('força a última seção no fim da página', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    renderHook(['a', 'b', 'c'])

    setWindowMetrics({ scrollY: 2200, scrollHeight: 3000 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()

    expect(screen.getByTestId('active')).toHaveTextContent('c')
  })

  it('faz fallback para a seção anterior quando a condicional some', async () => {
    const rects = new Map<string, Rect>([
      ['fontes', { top: 0, bottom: 300 }],
      ['receitas', { top: 332, bottom: 600 }],
      ['envelopes', { top: 632, bottom: 900 }],
      ['arquivados', { top: 932, bottom: 1100 }],
    ])
    mountSections(['fontes', 'receitas', 'envelopes', 'arquivados'], rects)
    const { rerender } = renderHook([
      'fontes',
      'receitas',
      'envelopes',
      'arquivados',
    ])

    setWindowMetrics({ scrollY: 2200, scrollHeight: 3000 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()
    expect(screen.getByTestId('active')).toHaveTextContent('arquivados')

    rerender(['fontes', 'receitas', 'envelopes'])
    expect(screen.getByTestId('active')).toHaveTextContent('envelopes')
  })

  it('fixa a seção destino no scrollLock e ignora observer/scroll até scrollend', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    const { holder } = renderHook(['a', 'b', 'c'])

    act(() => {
      holder.current?.beginNavigation('c')
    })
    expect(screen.getByTestId('active')).toHaveTextContent('c')
    expect(holder.current?.activeIdRef.current).toBe('c')
    expect(holder.current?.isNavigationLocked()).toBe(true)

    act(() => {
      window.dispatchEvent(new Event('scroll'))
      MockIntersectionObserver.instances.at(-1)?.trigger()
    })
    await flushRaf()
    expect(screen.getByTestId('active')).toHaveTextContent('c')

    act(() => {
      window.dispatchEvent(new Event('scrollend'))
    })
    expect(holder.current?.isNavigationLocked()).toBe(false)
    await flushRaf()
    // Geometria real ainda mostra a primeira seção: recalcula ao liberar.
    expect(screen.getByTestId('active')).toHaveTextContent('a')
  })

  it('libera o scrollLock pelo timeout de fallback de 30ms e só aplica geometria estável', () => {
    vi.useFakeTimers()
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
    ])
    mountSections(['a', 'b'], rects)
    const { holder } = renderHook(['a', 'b'])

    act(() => {
      holder.current?.beginNavigation('b')
    })
    act(() => {
      vi.advanceTimersByTime(SCROLL_LOCK_FALLBACK_MS - 1)
    })
    expect(holder.current?.isNavigationLocked()).toBe(true)
    expect(screen.getByTestId('active')).toHaveTextContent('b')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(holder.current?.isNavigationLocked()).toBe(false)
    // Logo após o fallback a geometria ainda é intermediária: mantém o alvo.
    expect(screen.getByTestId('active')).toHaveTextContent('b')

    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.getByTestId('active')).toHaveTextContent('a')
  })

  it('coalesce IntersectionObserver, scroll e resize em um único rAF sem piscar', () => {
    vi.useFakeTimers()
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
      ['c', { top: 1064, bottom: 1564 }],
    ])
    mountSections(['a', 'b', 'c'], rects)
    const { history } = renderHook(['a', 'b', 'c'])
    expect(history).toEqual(['a'])
    rafSpy.mockClear()

    // No mesmo ciclo, o primeiro evento vê 'b'; antes do frame a geometria
    // final passa a 'c' e o observer/resize disparam concorrentes.
    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: 32, bottom: 532 })
    rects.set('c', { top: 564, bottom: 1064 })
    setWindowMetrics({ scrollY: 500 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })

    rects.set('a', { top: -900, bottom: -500 })
    rects.set('b', { top: -468, bottom: -100 })
    rects.set('c', { top: -68, bottom: 300 })
    setWindowMetrics({ scrollY: 900 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('resize'))
      MockIntersectionObserver.instances.at(-1)?.trigger()
    })

    expect(rafSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('active')).toHaveTextContent('a')
    expect(history).toEqual(['a'])

    act(() => {
      vi.advanceTimersByTime(16)
    })
    expect(screen.getByTestId('active')).toHaveTextContent('c')
    // 'b' nunca foi aplicado: sem alternância intermediária no mesmo ciclo.
    expect(history).toEqual(['a', 'c'])
    expect(rafSpy).toHaveBeenCalledTimes(1)
  })

  it('cancela o rAF pendente ao desmontar', () => {
    vi.useFakeTimers()
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame')
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
    ])
    mountSections(['a', 'b'], rects)
    const { view } = renderHook(['a', 'b'])

    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(cancelSpy).not.toHaveBeenCalled()

    act(() => {
      view.unmount()
    })
    expect(cancelSpy).toHaveBeenCalledTimes(1)
  })

  it('aceita um contêiner rolável injetado como root', async () => {
    const root = document.createElement('div')
    root.getBoundingClientRect = () => makeRect({ top: 0, bottom: 800 })
    Object.defineProperty(root, 'clientHeight', {
      configurable: true,
      value: 800,
    })
    Object.defineProperty(root, 'scrollHeight', {
      configurable: true,
      value: 3000,
    })
    document.body.append(root)

    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
    ])
    for (const id of ['a', 'b']) {
      const section = document.createElement('section')
      section.dataset.sectionId = id
      section.getBoundingClientRect = () => makeRect(rects.get(id)!)
      root.append(section)
    }

    renderHook(['a', 'b'], root)
    const observer = MockIntersectionObserver.instances.at(-1)!
    expect(observer.root).toBe(root)

    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: 32, bottom: 532 })
    root.scrollTop = 500
    act(() => {
      root.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()
    expect(screen.getByTestId('active')).toHaveTextContent('b')
  })
})
