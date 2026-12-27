import { vi } from 'vitest'

export interface SectionLayoutMock {
  lastSectionId: string
  lastSectionTop: number
  naturalContentBottom: number
}

export interface ScrollMocks {
  scrollIntoView: ReturnType<typeof vi.fn>
  scrollTo: ReturnType<typeof vi.fn>
}

const originalDescriptors = {
  getBoundingClientRect: Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'getBoundingClientRect',
  ),
  innerHeight: Object.getOwnPropertyDescriptor(window, 'innerHeight'),
  innerWidth: Object.getOwnPropertyDescriptor(window, 'innerWidth'),
  scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY'),
  scrollTo: Object.getOwnPropertyDescriptor(window, 'scrollTo'),
  scrollIntoView: Object.getOwnPropertyDescriptor(
    Element.prototype,
    'scrollIntoView',
  ),
  matchMedia: Object.getOwnPropertyDescriptor(window, 'matchMedia'),
}

function restoreProperty(
  target: object,
  key: PropertyKey,
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor !== undefined) {
    Object.defineProperty(target, key, descriptor)
  } else {
    Reflect.deleteProperty(target, key)
  }
}

/**
 * Restaura os descritores originais capturados no carregamento deste módulo.
 * Cada arquivo de teste chama isto em `afterEach` para não vazar patches
 * (geometria, janela, rolagem, reduced-motion) entre testes.
 */
export function restoreSectionPageMocks(): void {
  restoreProperty(
    HTMLElement.prototype,
    'getBoundingClientRect',
    originalDescriptors.getBoundingClientRect,
  )
  restoreProperty(window, 'innerHeight', originalDescriptors.innerHeight)
  restoreProperty(window, 'innerWidth', originalDescriptors.innerWidth)
  restoreProperty(window, 'scrollY', originalDescriptors.scrollY)
  restoreProperty(window, 'scrollTo', originalDescriptors.scrollTo)
  restoreProperty(
    Element.prototype,
    'scrollIntoView',
    originalDescriptors.scrollIntoView,
  )
  restoreProperty(window, 'matchMedia', originalDescriptors.matchMedia)
}

function makeRect(top: number, bottom: number): DOMRect {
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

export function setWindowHeight(innerHeight: number) {
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: innerHeight,
  })
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: 0,
  })
}

export function setWindowWidth(innerWidth: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: innerWidth,
  })
}

export function installScrollMocks(): ScrollMocks {
  const scrollIntoView = vi.fn()
  const scrollTo = vi.fn()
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
  return { scrollIntoView, scrollTo }
}

export function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue({ matches }),
  })
}

/**
 * Simula o layout: a última seção tem o topo em `lastSectionTop` e o conteúdo
 * natural termina em `naturalContentBottom`. O `<main>` soma a folga aplicada
 * (margin-bottom) à sua altura, como o layout real dentro do frame do app.
 * O objeto recebido é usado ao vivo (mutações em `naturalContentBottom`
 * refletem na próxima medição) e devolvido para conveniência.
 */
export function installLayoutMock(
  layout: SectionLayoutMock,
): SectionLayoutMock {
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    writable: true,
    value(this: HTMLElement) {
      if (this.tagName === 'MAIN') {
        const appliedSpace = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-section-id], [data-section-block]',
          ),
        ).reduce((total, section) => {
          const margin = Number.parseFloat(section.style.marginBottom)
          return Number.isFinite(margin) ? total + margin : total
        }, 0)
        return makeRect(0, layout.naturalContentBottom + appliedSpace)
      }
      const id = this.dataset?.sectionId
      if (id === layout.lastSectionId) {
        return makeRect(layout.lastSectionTop, layout.lastSectionTop + 200)
      }
      return makeRect(0, 100)
    },
  })
  return layout
}
