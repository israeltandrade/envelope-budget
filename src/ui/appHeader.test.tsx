import { act, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppHeaderOffset } from './appHeader'
import {
  HEADER_OFFSET_CSS_VAR,
  SECTION_ANCHOR_OFFSET_PX,
} from './sectionNavigation'

class MockResizeObserver {
  static instances: MockResizeObserver[] = []
  readonly callback: ResizeObserverCallback
  readonly observed: Element[] = []
  observe = vi.fn((target: Element) => {
    this.observed.push(target)
  })
  unobserve = vi.fn()
  disconnect = vi.fn()

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    MockResizeObserver.instances.push(this)
  }

  trigger() {
    this.callback([], this as unknown as ResizeObserver)
  }
}

const originalResizeObserver = globalThis.ResizeObserver
const originalGetBoundingClientRect = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getBoundingClientRect',
)

let headerHeight = 0

function makeRect(height: number): DOMRect {
  return {
    top: 0,
    bottom: height,
    left: 0,
    right: 0,
    width: 0,
    height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect
}

function HeaderHarness({ onOffset }: { onOffset: (offset: number) => void }) {
  const ref = useRef<HTMLElement>(null)
  const offset = useAppHeaderOffset(ref)
  onOffset(offset)
  return <header ref={ref}>cabeçalho</header>
}

describe('useAppHeaderOffset', () => {
  beforeEach(() => {
    headerHeight = 0
    MockResizeObserver.instances = []
    globalThis.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      writable: true,
      value() {
        return makeRect(headerHeight)
      },
    })
    document.documentElement.style.removeProperty(HEADER_OFFSET_CSS_VAR)
  })

  afterEach(() => {
    document.documentElement.style.removeProperty(HEADER_OFFSET_CSS_VAR)
    if (originalResizeObserver === undefined) {
      Reflect.deleteProperty(globalThis, 'ResizeObserver')
    } else {
      globalThis.ResizeObserver = originalResizeObserver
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
  })

  it('usa SECTION_ANCHOR_OFFSET_PX como fallback quando a altura não é mensurável', () => {
    let offset = 0
    render(
      <HeaderHarness
        onOffset={(next) => {
          offset = next
        }}
      />,
    )

    expect(offset).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(
      document.documentElement.style.getPropertyValue(HEADER_OFFSET_CSS_VAR),
    ).toBe(`${SECTION_ANCHOR_OFFSET_PX}px`)
  })

  it('sincroniza --app-header-offset com a altura real do header via ResizeObserver', () => {
    headerHeight = 72
    let offset = 0
    const view = render(
      <HeaderHarness
        onOffset={(next) => {
          offset = next
        }}
      />,
    )

    expect(offset).toBe(72)
    expect(
      document.documentElement.style.getPropertyValue(HEADER_OFFSET_CSS_VAR),
    ).toBe('72px')
    const observer = MockResizeObserver.instances.at(-1)
    expect(observer?.observe).toHaveBeenCalledWith(
      document.querySelector('header'),
    )

    headerHeight = 80
    act(() => {
      observer?.trigger()
    })
    expect(offset).toBe(80)
    expect(
      document.documentElement.style.getPropertyValue(HEADER_OFFSET_CSS_VAR),
    ).toBe('80px')

    headerHeight = 0
    act(() => {
      observer?.trigger()
    })
    expect(offset).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(
      document.documentElement.style.getPropertyValue(HEADER_OFFSET_CSS_VAR),
    ).toBe(`${SECTION_ANCHOR_OFFSET_PX}px`)

    view.unmount()
    expect(
      document.documentElement.style.getPropertyValue(HEADER_OFFSET_CSS_VAR),
    ).toBe('')
  })
})
