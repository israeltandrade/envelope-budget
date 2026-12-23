import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Archive, Mail, MoneyBag, Wallet } from './SectionIcons'
import { SectionNavigator, type SectionNavigatorItem } from './SectionNavigator'
import { WHEEL_COOLDOWN_MS } from './sectionNavigation'

const ALL_SECTIONS: readonly SectionNavigatorItem[] = [
  { id: 'balance-sources-list', label: 'Fontes de saldo', icon: Wallet },
  { id: 'income-list', label: 'Receitas', icon: MoneyBag },
  { id: 'envelope-list', label: 'Envelopes', icon: Mail },
  { id: 'archived-items', label: 'Itens arquivados', icon: Archive },
]

const THREE_SECTIONS = ALL_SECTIONS.slice(0, 3)

interface Rect {
  top: number
  bottom: number
}

let rects = new Map<string, Rect>()
let scrollIntoView: ReturnType<typeof vi.fn>
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  Element.prototype,
  'scrollIntoView',
)
const originalGetBoundingClientRect = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getBoundingClientRect',
)
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')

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

function setMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue({ matches }),
  })
}

function TestPage({
  sections = ALL_SECTIONS,
}: {
  sections?: readonly SectionNavigatorItem[]
}) {
  return (
    <div>
      <SectionNavigator
        sections={sections}
        ariaLabel="Seções de Fontes e planejamento"
      />
      {sections.map((section) => (
        <section key={section.id} data-section-id={section.id}>
          <details open={section.id !== 'archived-items'}>
            <summary>{section.label}</summary>
          </details>
        </section>
      ))}
    </div>
  )
}

function dispatchWheel(target: EventTarget, init: WheelEventInit) {
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    ...init,
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

class MockIntersectionObserver {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
  takeRecords = () => []
  trigger = vi.fn()
}

describe('SectionNavigator', () => {
  beforeEach(() => {
    rects = new Map<string, Rect>([
      ['balance-sources-list', { top: 0, bottom: 400 }],
      ['income-list', { top: 432, bottom: 800 }],
      ['envelope-list', { top: 832, bottom: 1200 }],
      ['archived-items', { top: 1232, bottom: 1500 }],
    ])
    scrollIntoView = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    })
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      writable: true,
      value(this: HTMLElement) {
        const id = this.dataset?.sectionId
        if (id !== undefined && rects.has(id)) {
          return makeRect(rects.get(id)!)
        }
        return makeRect({ top: 0, bottom: 0 })
      },
    })
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver
    setWindowMetrics({})
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
    Reflect.deleteProperty(window, 'innerHeight')
    Reflect.deleteProperty(window, 'scrollY')
    Reflect.deleteProperty(document.documentElement, 'scrollHeight')
    if (originalScrollIntoView !== undefined) {
      Object.defineProperty(
        Element.prototype,
        'scrollIntoView',
        originalScrollIntoView,
      )
    } else {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
    if (originalGetBoundingClientRect !== undefined) {
      Object.defineProperty(
        HTMLElement.prototype,
        'getBoundingClientRect',
        originalGetBoundingClientRect,
      )
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'getBoundingClientRect')
    }
    if (originalMatchMedia !== undefined) {
      Object.defineProperty(window, 'matchMedia', originalMatchMedia)
    } else {
      Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('renderiza um único nav com títulos, ícones inline e aria-current="location"', () => {
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(screen.getAllByRole('navigation')).toHaveLength(1)

    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Fontes de saldo',
      'Receitas',
      'Envelopes',
      'Itens arquivados',
    ])
    expect(links[0]).toHaveAttribute('href', '#balance-sources-list')
    expect(links[0]).toHaveAttribute('aria-current', 'location')
    expect(links[1]).not.toHaveAttribute('aria-current')
    for (const link of links) {
      const icon = link.querySelector('svg')
      expect(icon).not.toBeNull()
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      expect(icon).toHaveAttribute('focusable', 'false')
      expect(icon).toHaveAttribute('viewBox', '0 0 24 24')
      expect(icon).toHaveAttribute('fill', 'none')
      expect(icon).toHaveAttribute('stroke', 'currentColor')
      expect(icon).toHaveAttribute('stroke-width', '2')
    }
    // O ícone da Receitas é o MoneyBag: corpo arredondado com pescoço/gargalo,
    // amarro horizontal e cifrão (haste + S) — 3 <path>.
    const moneyBagPaths = Array.from(
      links[1]!.querySelectorAll('svg path'),
    ).map((path) => path.getAttribute('d'))
    expect(moneyBagPaths).toEqual([
      'M6.5 10.5c0-2.2 1.8-3.5 3.7-4.2L9.5 4h5l-.7 2.3c1.9.7 3.7 2 3.7 4.2v6.5a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-6.5Z',
      'M9 8.5h6',
      'M12 11.5v5M13.5 12.6a1.5 1.5 0 0 0-1.5-.6h-.4a1.2 1.2 0 0 0 0 2.4h2.8a1.2 1.2 0 0 1 0 2.4H12a1.5 1.5 0 0 1-1.5-.6',
    ])
  })

  it('nav em xl usa posicionamento adaptativo (right: max(1rem, calc(25vw - 436px)))', () => {
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(nav.className).toContain('xl:right-[max(1rem,calc(25vw_-_436px))]')
    expect(nav.className).not.toContain('xl:right-4')
  })

  it('ativo não tem barra lateral; destaque fica no círculo, fundo, peso e aria-current', () => {
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    const assertNoSidebarBar = () => {
      expect(
        nav.querySelector(
          '.absolute.left-0.h-6.w-1.rounded-r-full.bg-slate-900',
        ),
      ).toBeNull()
    }
    const assertActiveState = (active: HTMLElement, inactive: HTMLElement) => {
      assertNoSidebarBar()
      expect(active).toHaveAttribute('aria-current', 'location')
      expect(active).toHaveClass('bg-slate-100')
      expect(active).toHaveClass('text-slate-900')
      expect(active.querySelector('span.whitespace-nowrap')).toHaveClass(
        'font-semibold',
      )
      expect(active.querySelector('span.rounded-full')).toHaveClass(
        'border-slate-900',
        'bg-slate-900',
        'text-white',
      )
      expect(inactive).not.toHaveAttribute('aria-current')
    }

    // Estado inicial: Fontes de saldo ativa.
    assertActiveState(links[0]!, links[1]!)

    // Ao alternar para Receitas, a barra continua ausente e o destaque se move.
    fireEvent.click(links[1]!)
    assertActiveState(links[1]!, links[0]!)
  })

  it('usa aria-label genérico por padrão', () => {
    render(
      <SectionNavigator
        sections={[
          {
            id: 'balance-sources-list',
            label: 'Fontes de saldo',
            icon: Wallet,
          },
        ]}
      />,
    )
    expect(
      screen.getByRole('navigation', { name: 'Seções da página' }),
    ).toBeInTheDocument()
  })

  it('clique abre Disclosure fechado, rola suave e não altera #hash', async () => {
    const user = userEvent.setup()
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const archivedLink = within(nav).getByRole('link', {
      name: 'Itens arquivados',
    })
    const details = document.querySelector(
      '[data-section-id="archived-items"] details',
    ) as HTMLDetailsElement
    expect(details.open).toBe(false)

    await user.click(archivedLink)

    expect(window.location.hash).toBe('')
    expect(details.open).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(archivedLink).toHaveAttribute('aria-current', 'location')
    expect(
      within(nav).getByRole('link', { name: 'Fontes de saldo' }),
    ).not.toHaveAttribute('aria-current')
  })

  it('navega por Tab/Enter com foco visível no link', async () => {
    const user = userEvent.setup()
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    await user.tab()
    expect(links[0]).toHaveFocus()
    await user.tab()
    expect(links[1]).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')
    expect(links[0]).not.toHaveAttribute('aria-current')
  })

  it('usa rolagem auto quando prefers-reduced-motion está ativo', async () => {
    setMatchMedia(true)
    const user = userEvent.setup()
    render(<TestPage />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(within(nav).getByRole('link', { name: 'Receitas' }))
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    })
  })

  it('wheel local avança uma seção, acumula limiar e ignora modificadores/horizontal', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    const ctrl = dispatchWheel(nav, { deltaY: 40, ctrlKey: true })
    expect(ctrl.defaultPrevented).toBe(false)
    const meta = dispatchWheel(nav, { deltaY: 40, metaKey: true })
    expect(meta.defaultPrevented).toBe(false)
    const horizontal = dispatchWheel(nav, { deltaX: 80, deltaY: 10 })
    expect(horizontal.defaultPrevented).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()

    const partial = dispatchWheel(nav, { deltaY: 16 })
    expect(partial.defaultPrevented).toBe(true)
    expect(scrollIntoView).not.toHaveBeenCalled()

    const complete = dispatchWheel(nav, { deltaY: 16 })
    expect(complete.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel normaliza deltaMode de linhas', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const event = dispatchWheel(nav, { deltaY: -2, deltaMode: 1 })
    // Já está na primeira seção: -2 linhas liberam a rolagem normal.
    expect(event.defaultPrevented).toBe(false)

    const forward = dispatchWheel(nav, { deltaY: 2, deltaMode: 1 })
    expect(forward.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('libera a rolagem normal nos extremos (sem wrap-around)', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    const upAtStart = dispatchWheel(nav, { deltaY: -40 })
    expect(upAtStart.defaultPrevented).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()

    fireEvent.click(links[2]!)
    expect(links[2]).toHaveAttribute('aria-current', 'location')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    const downAtEnd = dispatchWheel(nav, { deltaY: 40 })
    expect(downAtEnd.defaultPrevented).toBe(false)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('wheel só é tratado no <nav>, não em window/document', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const onWindow = dispatchWheel(window, { deltaY: 40 })
    expect(onWindow.defaultPrevented).toBe(false)
    const onBody = dispatchWheel(document.body, { deltaY: 40 })
    expect(onBody.defaultPrevented).toBe(false)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('cooldown consome o resíduo do trackpad e expira após 550ms', () => {
    vi.useFakeTimers()
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    const first = dispatchWheel(nav, { deltaY: 40 })
    expect(first.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')

    // Geometria após a rolagem: Receitas cruza a faixa de ativação.
    rects.set('balance-sources-list', { top: -432, bottom: -32 })
    rects.set('income-list', { top: 0, bottom: 368 })
    rects.set('envelope-list', { top: 400, bottom: 800 })
    act(() => {
      window.dispatchEvent(new Event('scrollend'))
    })

    const duringCooldown = dispatchWheel(nav, { deltaY: 40 })
    expect(duringCooldown.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')

    act(() => {
      vi.advanceTimersByTime(WHEEL_COOLDOWN_MS)
    })
    const afterCooldown = dispatchWheel(nav, { deltaY: 40 })
    expect(afterCooldown.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(links[2]).toHaveAttribute('aria-current', 'location')
  })

  it('remove a seção condicional e recua a ativa para a anterior', () => {
    const { rerender } = render(<TestPage sections={ALL_SECTIONS} />)
    setWindowMetrics({ scrollY: 2200, scrollHeight: 3000 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(
      within(nav).getByRole('link', { name: 'Itens arquivados' }),
    ).toHaveAttribute('aria-current', 'location')

    // Layout já reagiu à saída do item: Envelopes está na faixa ativa.
    rects.set('balance-sources-list', { top: -900, bottom: -500 })
    rects.set('income-list', { top: -468, bottom: -100 })
    rects.set('envelope-list', { top: -68, bottom: 300 })
    setWindowMetrics({ scrollY: 900, scrollHeight: 2400 })
    rerender(<TestPage sections={THREE_SECTIONS} />)

    expect(
      within(nav).queryByRole('link', { name: 'Itens arquivados' }),
    ).not.toBeInTheDocument()
    expect(
      within(nav).getByRole('link', { name: 'Envelopes' }),
    ).toHaveAttribute('aria-current', 'location')
  })
})
