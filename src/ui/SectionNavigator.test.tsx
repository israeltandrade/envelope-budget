import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeaderContext } from './appHeader'
import { Archive, CircleDollarSign, Mail, Wallet } from './SectionIcons'
import { SectionNavigator, type SectionNavigatorItem } from './SectionNavigator'
import {
  MAX_WHEEL_STEPS,
  WHEEL_COOLDOWN_MS,
  WHEEL_STEP_PX,
  WHEEL_THRESHOLD_PX,
} from './sectionNavigation'

const ALL_SECTIONS: readonly SectionNavigatorItem[] = [
  { id: 'balance-sources-list', label: 'Fontes de saldo', icon: Wallet },
  { id: 'income-list', label: 'Receitas', icon: CircleDollarSign },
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
let scrollTo: ReturnType<typeof vi.fn>
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  Element.prototype,
  'scrollIntoView',
)
const originalGetBoundingClientRect = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getBoundingClientRect',
)
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')
const originalScrollTo = Object.getOwnPropertyDescriptor(window, 'scrollTo')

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
  innerWidth = 1024,
  scrollHeight = 3000,
}: {
  scrollY?: number
  innerHeight?: number
  innerWidth?: number
  scrollHeight?: number
}) {
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: innerHeight,
  })
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: innerWidth,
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
  closedIds = ['archived-items'],
}: {
  sections?: readonly SectionNavigatorItem[]
  closedIds?: readonly string[]
}) {
  return (
    <div>
      <SectionNavigator
        sections={sections}
        ariaLabel="Seções de Fontes e planejamento"
      />
      {sections.map((section) => (
        <section key={section.id} data-section-id={section.id}>
          <details open={!closedIds.includes(section.id)}>
            <summary>{section.label}</summary>
          </details>
        </section>
      ))}
    </div>
  )
}

async function flushRaf() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve())
    })
  })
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
    scrollTo = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    })
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollTo,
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
    if (originalScrollTo !== undefined) {
      Object.defineProperty(window, 'scrollTo', originalScrollTo)
    } else {
      Reflect.deleteProperty(window, 'scrollTo')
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
      expect(link).not.toHaveAttribute('aria-label')
      expect(
        link.querySelector('span.whitespace-nowrap')?.childNodes,
      ).toHaveLength(1)
      const icon = link.querySelector('svg')
      expect(icon).not.toBeNull()
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      expect(icon).toHaveAttribute('focusable', 'false')
      expect(icon).toHaveAttribute('viewBox', '0 0 24 24')
      expect(icon).toHaveAttribute('fill', 'none')
      expect(icon).toHaveAttribute('stroke', 'currentColor')
      expect(icon).toHaveAttribute('stroke-width', '2')
    }
    const revenueIcon = links[1]!.querySelector('svg')
    expect(revenueIcon).not.toBeNull()
    const circle = revenueIcon?.querySelector('circle')
    expect(circle).toHaveAttribute('cx', '12')
    expect(circle).toHaveAttribute('cy', '12')
    expect(circle).toHaveAttribute('r', '10')
    expect(
      revenueIcon?.querySelector(
        'path[d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"]',
      ),
    ).toBeInTheDocument()
    expect(revenueIcon?.querySelector('path[d="M12 18V6"]')).toBeInTheDocument()
  })

  it('nav em viewport larga e alta usa largura ampliada (w-60) e posicionamento adaptativo (right: max(1rem, calc(25vw - 452px)))', () => {
    setWindowMetrics({ innerWidth: 1900, innerHeight: 900 })
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(nav.className).toContain('xl:w-60')
    expect(nav.className).toContain('xl:right-[max(1rem,calc(25vw_-_452px))]')
    expect(nav.className).not.toContain('xl:right-4')
    expect(nav.className).not.toContain('xl:w-52')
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

    assertActiveState(links[0]!, links[1]!)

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

  it('primeiro item por clique rola ao topo, abre o Disclosure da primeira seção e não chama scrollIntoView', async () => {
    const user = userEvent.setup()
    render(<TestPage closedIds={['balance-sources-list', 'archived-items']} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const firstLink = within(nav).getByRole('link', {
      name: 'Fontes de saldo',
    })
    const details = document.querySelector(
      '[data-section-id="balance-sources-list"] details',
    ) as HTMLDetailsElement
    expect(details.open).toBe(false)

    await user.click(firstLink)

    expect(details.open).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(firstLink).toHaveAttribute('aria-current', 'location')
    expect(window.location.hash).toBe('')
  })

  it('primeiro item por Enter rola ao topo e respeita prefers-reduced-motion', async () => {
    setMatchMedia(true)
    const user = userEvent.setup()
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    await user.tab()
    expect(links[0]).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel para cima até a primeira seção rola ao topo em vez de usar scrollIntoView', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    fireEvent.click(links[1]!)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')

    rects.set('balance-sources-list', { top: -432, bottom: -32 })
    rects.set('income-list', { top: 0, bottom: 368 })
    rects.set('envelope-list', { top: 400, bottom: 800 })
    act(() => {
      window.dispatchEvent(new Event('scrollend'))
    })

    const event = dispatchWheel(nav, { deltaY: -40 })

    expect(event.defaultPrevented).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('usa a altura real do header do contexto (72px) no offset do scrollspy', () => {
    rects.set('balance-sources-list', { top: -500, bottom: 0 })
    rects.set('income-list', { top: 288, bottom: 700 })
    render(
      <AppHeaderContext.Provider
        value={{
          headerOffset: 72,
          activeSection: null,
          setActiveSection: vi.fn(),
        }}
      >
        <TestPage sections={ALL_SECTIONS.slice(0, 2)} />
      </AppHeaderContext.Provider>,
    )
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(within(nav).getByRole('link', { name: 'Receitas' })).toHaveAttribute(
      'aria-current',
      'location',
    )
  })

  it('mantém a seção ativa no cabeçalho (inclusive a 1ª no topo) e republica ao navegar/desmontar', async () => {
    const user = userEvent.setup()
    const setActiveSection = vi.fn()
    const { unmount } = render(
      <AppHeaderContext.Provider
        value={{ headerOffset: 64, activeSection: null, setActiveSection }}
      >
        <TestPage sections={THREE_SECTIONS} />
      </AppHeaderContext.Provider>,
    )
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    // A 1ª seção é publicada no topo absoluto.
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'balance-sources-list',
      label: 'Fontes de saldo',
    })

    await user.click(within(nav).getByRole('link', { name: 'Receitas' }))
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'income-list',
      label: 'Receitas',
    })

    // Voltar à 1ª seção mantém o breadcrumb na 1ª seção (não limpa no topo).
    await user.click(within(nav).getByRole('link', { name: 'Fontes de saldo' }))
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'balance-sources-list',
      label: 'Fontes de saldo',
    })

    await user.click(within(nav).getByRole('link', { name: 'Envelopes' }))
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'envelope-list',
      label: 'Envelopes',
    })

    unmount()
    expect(setActiveSection).toHaveBeenLastCalledWith(null)
  })

  it('mantém a 1ª seção no breadcrumb mesmo ao chegar ao topo absoluto', async () => {
    const setActiveSection = vi.fn()
    // A 1ª seção continua na faixa de ativação; as demais ficam fora para que
    // `activeId` permaneça na 1ª. No topo absoluto o breadcrumb não limpa.
    rects.set('balance-sources-list', { top: 64, bottom: 564 })
    rects.set('income-list', { top: 1000, bottom: 1400 })
    rects.set('envelope-list', { top: 1400, bottom: 1800 })
    rects.set('archived-items', { top: 1800, bottom: 2200 })
    setWindowMetrics({ scrollY: 0 })

    render(
      <AppHeaderContext.Provider
        value={{ headerOffset: 64, activeSection: null, setActiveSection }}
      >
        <TestPage sections={THREE_SECTIONS} />
      </AppHeaderContext.Provider>,
    )

    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'balance-sources-list',
      label: 'Fontes de saldo',
    })
  })

  it('não republica a seção ativa no cabeçalho quando id e label não mudam', async () => {
    const user = userEvent.setup()
    const setActiveSection = vi.fn()
    const renderWithProvider = () =>
      render(
        <AppHeaderContext.Provider
          value={{ headerOffset: 64, activeSection: null, setActiveSection }}
        >
          <TestPage sections={THREE_SECTIONS} />
        </AppHeaderContext.Provider>,
      )
    const view = renderWithProvider()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })

    await user.click(within(nav).getByRole('link', { name: 'Receitas' }))
    expect(setActiveSection).toHaveBeenLastCalledWith({
      id: 'income-list',
      label: 'Receitas',
    })
    const calls = setActiveSection.mock.calls.length

    // Novo objeto de contexto + re-render do navigator, mesmo id/label.
    view.rerender(
      <AppHeaderContext.Provider
        value={{ headerOffset: 64, activeSection: null, setActiveSection }}
      >
        <TestPage sections={THREE_SECTIONS} />
      </AppHeaderContext.Provider>,
    )
    expect(setActiveSection).toHaveBeenCalledTimes(calls)
  })

  it('usa SECTION_ANCHOR_OFFSET_PX como fallback sem Provider', () => {
    rects.set('balance-sources-list', { top: -500, bottom: 0 })
    rects.set('income-list', { top: 288, bottom: 700 })
    render(<TestPage sections={ALL_SECTIONS.slice(0, 2)} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(
      within(nav).getByRole('link', { name: 'Fontes de saldo' }),
    ).toHaveAttribute('aria-current', 'location')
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

  it('cooldown consome o resíduo do trackpad e expira após 30ms', () => {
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

  it('absorve rebotes encadeados do wheel durante cooldown/scrollLock sem segunda navegação no mesmo gesto', () => {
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

    // Ainda dentro do scrollLock: consume e renova o cooldown.
    act(() => {
      vi.advanceTimersByTime(20)
    })
    const rebound = dispatchWheel(nav, { deltaY: 40 })
    expect(rebound.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')

    // Lock já liberado pelo fallback, mas o cooldown renovado ainda absorve.
    act(() => {
      vi.advanceTimersByTime(20)
    })
    const chained = dispatchWheel(nav, { deltaY: 40 })
    expect(chained.defaultPrevented).toBe(true)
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

  it('remove a seção condicional e recua a ativa para a anterior', async () => {
    const { rerender } = render(<TestPage sections={ALL_SECTIONS} />)
    setWindowMetrics({ scrollY: 2200, scrollHeight: 3000 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(
      within(nav).getByRole('link', { name: 'Itens arquivados' }),
    ).toHaveAttribute('aria-current', 'location')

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

  it('wheel gesto no limiar (24px) avança 1 seção', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Gesto exatamente no limiar: 24px = 1 passo
    const event = dispatchWheel(nav, { deltaY: WHEEL_THRESHOLD_PX })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel notch padrão de mouse (100px) permanece em 1 seção', () => {
    render(<TestPage sections={ALL_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Notch padrão: ~100px = 1 + floor((100-24)/100) = 1 passo
    const event = dispatchWheel(nav, { deltaY: 100 })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel notch padrão de mouse (120px) permanece em 1 seção', () => {
    render(<TestPage sections={ALL_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Notch padrão: ~120px = 1 + floor((120-24)/100) = 1 passo
    const event = dispatchWheel(nav, { deltaY: 120 })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel gesto no limiar + 1 degrau (124px) avança 2 seções', () => {
    render(<TestPage sections={ALL_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Gesto mais intenso: 24 + 100 = 124px = 1 + floor((124-24)/100) = 2 passos
    const event = dispatchWheel(nav, {
      deltaY: WHEEL_THRESHOLD_PX + WHEEL_STEP_PX,
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[2]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel gesto acumulado (16px + 180px = 196px) avança 2 seções', () => {
    render(<TestPage sections={ALL_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Resíduo de trackpad (16px) + gesto intenso (180px) = 196px
    // 1 + floor((196-24)/100) = 2 passos
    const partial = dispatchWheel(nav, { deltaY: 16 })
    expect(partial.defaultPrevented).toBe(true)
    expect(scrollIntoView).not.toHaveBeenCalled()

    const event = dispatchWheel(nav, { deltaY: 180 })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[2]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel gesto gigante fica no teto de MAX_WHEEL_STEPS (4) sem atravessar a página', () => {
    render(<TestPage sections={ALL_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Gesto gigante (deltaMode de página): teoricamente 5 passos,
    // mas clamped a MAX_WHEEL_STEPS = 4 → para na última seção disponível.
    const event = dispatchWheel(nav, {
      deltaY: WHEEL_THRESHOLD_PX + 4 * WHEEL_STEP_PX,
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[3]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel gesto gigante respeita o teto de 4 seções mesmo com mais seções disponíveis', () => {
    const sixSections: readonly SectionNavigatorItem[] = [
      ...ALL_SECTIONS,
      { id: 'extra-1', label: 'Extra 1', icon: Wallet },
      { id: 'extra-2', label: 'Extra 2', icon: Mail },
    ]
    expect(MAX_WHEEL_STEPS).toBe(4)
    render(<TestPage sections={sixSections} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    const event = dispatchWheel(nav, {
      deltaY: WHEEL_THRESHOLD_PX + 8 * WHEEL_STEP_PX,
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    // Do índice 0, avança no máximo 4 seções (índice 4), sem alcançar o 5.
    expect(links[4]).toHaveAttribute('aria-current', 'location')
    expect(links[5]).not.toHaveAttribute('aria-current')
  })

  it('wheel recuo até o índice 0 rola ao topo em vez de scrollIntoView', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Primeiro vai para a segunda seção (índice 1)
    fireEvent.click(links[1]!)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[1]).toHaveAttribute('aria-current', 'location')

    // Atualiza retângulos para simular scroll para a seção de receitas
    rects.set('balance-sources-list', { top: -432, bottom: -32 })
    rects.set('income-list', { top: 0, bottom: 368 })
    rects.set('envelope-list', { top: 400, bottom: 800 })
    act(() => {
      window.dispatchEvent(new Event('scrollend'))
    })

    // Gesto para cima (negativo): 124px = 2 passos a partir do índice 1,
    // clamp ao índice 0 → rola ao topo (scrollTo), não scrollIntoView
    const event = dispatchWheel(nav, {
      deltaY: -(WHEEL_THRESHOLD_PX + WHEEL_STEP_PX),
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).toHaveBeenCalledTimes(1) // Não deve ter chamado novamente
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel recuo forte não ultrapassa a primeira seção', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Vai para a última seção (índice 2)
    fireEvent.click(links[2]!)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[2]).toHaveAttribute('aria-current', 'location')

    rects.set('balance-sources-list', { top: -900, bottom: -500 })
    rects.set('income-list', { top: -468, bottom: -100 })
    rects.set('envelope-list', { top: -68, bottom: 300 })
    act(() => {
      window.dispatchEvent(new Event('scrollend'))
    })

    // Gesto muito forte para cima (volta 5+ seções teóricas, mas teto = 4)
    // Deve parar no índice 0 e rolar ao topo
    const event = dispatchWheel(nav, {
      deltaY: -(WHEEL_THRESHOLD_PX + 4 * WHEEL_STEP_PX),
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('wheel avanço forte não ultrapassa a última seção', () => {
    render(<TestPage sections={THREE_SECTIONS} />)
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')

    // Gesto muito forte para baixo (avança 5+ seções teóricas, mas só tem 3
    // e o teto é MAX_WHEEL_STEPS = 4) → deve parar no índice 2 (último)
    const event = dispatchWheel(nav, {
      deltaY: WHEEL_THRESHOLD_PX + 4 * WHEEL_STEP_PX,
    })
    expect(event.defaultPrevented).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(links[2]).toHaveAttribute('aria-current', 'location')
  })
})
