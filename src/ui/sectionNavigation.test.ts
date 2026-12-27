import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  HEADER_OFFSET_CSS_VAR,
  SCROLL_LOCK_FALLBACK_MS,
  SECTION_ANCHOR_GAP_PX,
  SECTION_ANCHOR_OFFSET_PX,
  SECTION_PAGE_CLASS,
  SECTION_SCROLL_MARGIN_TOP,
  WHEEL_COOLDOWN_MS,
  WHEEL_STEP_PX,
  WHEEL_THRESHOLD_PX,
  MAX_WHEEL_STEPS,
  computeActiveSection,
  computeTrailingSectionSpace,
  findSectionTarget,
  isAtPageEnd,
  navigateToPageTop,
  navigateToSection,
  normalizeWheelDelta,
  openSectionDisclosure,
  prefersReducedMotion,
  resolveActiveAfterSectionsChange,
  resolveHeaderOffset,
  resolveWheelAction,
  type WheelActionInput,
} from './sectionNavigation'

function wheelInput(
  overrides: Partial<WheelActionInput> = {},
): WheelActionInput {
  return {
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    viewportHeight: 800,
    ctrlKey: false,
    metaKey: false,
    atStart: false,
    atEnd: false,
    cooldownActive: false,
    scrollLocked: false,
    accumulated: 0,
    ...overrides,
  }
}

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')
const originalScrollTo = Object.getOwnPropertyDescriptor(window, 'scrollTo')

describe('normalizeWheelDelta', () => {
  it('mantém pixels no deltaMode 0', () => {
    expect(normalizeWheelDelta(10, -20, 0, 800)).toEqual({ x: 10, y: -20 })
  })

  it('converte linhas para 16px cada', () => {
    expect(normalizeWheelDelta(0, 3, 1, 800)).toEqual({ x: 0, y: 48 })
  })

  it('converte páginas pela altura do viewport', () => {
    expect(normalizeWheelDelta(0, -1, 2, 900)).toEqual({ x: 0, y: -900 })
  })
})

describe('resolveWheelAction', () => {
  it('ignora Ctrl/Meta + wheel', () => {
    expect(
      resolveWheelAction(wheelInput({ deltaY: 100, ctrlKey: true })),
    ).toEqual({ type: 'ignore' })
    expect(
      resolveWheelAction(wheelInput({ deltaY: 100, metaKey: true })),
    ).toEqual({ type: 'ignore' })
  })

  it('ignora rolagem horizontal predominante', () => {
    expect(resolveWheelAction(wheelInput({ deltaX: 80, deltaY: 20 }))).toEqual({
      type: 'ignore',
    })
  })

  it('acumula até o limiar e navega uma seção', () => {
    const first = resolveWheelAction(
      wheelInput({ deltaY: WHEEL_THRESHOLD_PX / 2 }),
    )
    expect(first).toEqual({
      type: 'accumulate',
      accumulated: WHEEL_THRESHOLD_PX / 2,
    })

    const second = resolveWheelAction(
      wheelInput({
        deltaY: WHEEL_THRESHOLD_PX / 2,
        accumulated: WHEEL_THRESHOLD_PX / 2,
      }),
    )
    // Exatamente no limiar (24px) = 1 passo
    expect(second).toEqual({ type: 'navigate', direction: 'next', steps: 1 })
  })

  it('calcula passos com degrau WHEEL_STEP_PX = 100 após o limiar', () => {
    // 24px (limiar) = 1 passo
    expect(
      resolveWheelAction(wheelInput({ deltaY: WHEEL_THRESHOLD_PX })),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 1 })

    // 74px = 1 + floor((74-24)/100) = 1 + 0 = 1 passo
    expect(
      resolveWheelAction(
        wheelInput({ deltaY: WHEEL_THRESHOLD_PX + WHEEL_STEP_PX / 2 }),
      ),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 1 })

    // 124px = 1 + floor((124-24)/100) = 1 + 1 = 2 passos
    expect(
      resolveWheelAction(
        wheelInput({ deltaY: WHEEL_THRESHOLD_PX + WHEEL_STEP_PX }),
      ),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 2 })

    // 224px = 1 + floor((224-24)/100) = 1 + 2 = 3 passos
    expect(
      resolveWheelAction(
        wheelInput({ deltaY: WHEEL_THRESHOLD_PX + 2 * WHEEL_STEP_PX }),
      ),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 3 })

    // 324px = 1 + 3 = 4 passos (teto MAX_WHEEL_STEPS = 4)
    expect(
      resolveWheelAction(
        wheelInput({ deltaY: WHEEL_THRESHOLD_PX + 3 * WHEEL_STEP_PX }),
      ),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 4 })

    // 424px = 1 + 4 = 5, clamped a MAX_WHEEL_STEPS = 4
    expect(
      resolveWheelAction(
        wheelInput({ deltaY: WHEEL_THRESHOLD_PX + 4 * WHEEL_STEP_PX }),
      ),
    ).toEqual({ type: 'navigate', direction: 'next', steps: 4 })
  })

  it('notch padrão de mouse (100px/120px) permanece em 1 passo', () => {
    expect(resolveWheelAction(wheelInput({ deltaY: 100 }))).toEqual({
      type: 'navigate',
      direction: 'next',
      steps: 1,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: 120 }))).toEqual({
      type: 'navigate',
      direction: 'next',
      steps: 1,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: -100 }))).toEqual({
      type: 'navigate',
      direction: 'previous',
      steps: 1,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: -120 }))).toEqual({
      type: 'navigate',
      direction: 'previous',
      steps: 1,
    })
  })

  it('só gestos mais intensos (>= 124px) alcançam 2 passos', () => {
    expect(resolveWheelAction(wheelInput({ deltaY: 123 }))).toEqual({
      type: 'navigate',
      direction: 'next',
      steps: 1,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: 124 }))).toEqual({
      type: 'navigate',
      direction: 'next',
      steps: 2,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: -124 }))).toEqual({
      type: 'navigate',
      direction: 'previous',
      steps: 2,
    })
  })

  it('gesto gigante (deltaMode de página) fica no teto de 4 passos', () => {
    expect(resolveWheelAction(wheelInput({ deltaY: 800 }))).toEqual({
      type: 'navigate',
      direction: 'next',
      steps: 4,
    })
    expect(resolveWheelAction(wheelInput({ deltaY: -800 }))).toEqual({
      type: 'navigate',
      direction: 'previous',
      steps: 4,
    })
  })

  it('reinicia o acúmulo quando a direção muda', () => {
    const result = resolveWheelAction(
      wheelInput({ deltaY: -20, accumulated: 30 }),
    )
    expect(result).toEqual({ type: 'accumulate', accumulated: -20 })
  })

  it('normaliza deltaMode antes do limiar', () => {
    expect(
      resolveWheelAction(wheelInput({ deltaY: -2, deltaMode: 1 })),
    ).toEqual({ type: 'navigate', direction: 'previous', steps: 1 })
  })

  it('consome eventos durante cooldown ou scrollLock', () => {
    expect(
      resolveWheelAction(wheelInput({ deltaY: 80, cooldownActive: true })),
    ).toEqual({ type: 'consume' })
    expect(
      resolveWheelAction(wheelInput({ deltaY: 80, scrollLocked: true })),
    ).toEqual({ type: 'consume' })
  })

  it('libera a rolagem normal nos extremos, antes de bloquear', () => {
    expect(
      resolveWheelAction(wheelInput({ deltaY: -80, atStart: true })),
    ).toEqual({ type: 'release' })
    expect(resolveWheelAction(wheelInput({ deltaY: 80, atEnd: true }))).toEqual(
      { type: 'release' },
    )
    expect(
      resolveWheelAction(
        wheelInput({
          deltaY: 80,
          atEnd: true,
          cooldownActive: true,
          scrollLocked: true,
        }),
      ),
    ).toEqual({ type: 'release' })
  })
})

describe('computeActiveSection', () => {
  const sections = [
    { id: 'a', top: 0, bottom: 500 },
    { id: 'b', top: 532, bottom: 1032 },
    { id: 'c', top: 1064, bottom: 1564 },
  ]

  it('retorna null sem seções', () => {
    expect(
      computeActiveSection({
        sections: [],
        viewportHeight: 800,
        scrollTop: 0,
        scrollHeight: 2000,
      }),
    ).toBeNull()
  })

  it('ativa a primeira seção quando a página não é rolável', () => {
    expect(
      computeActiveSection({
        sections,
        viewportHeight: 800,
        scrollTop: 0,
        scrollHeight: 800,
      }),
    ).toBe('a')
  })

  it('escolhe a primeira seção que cruza a faixa de 20–30% (mais acima)', () => {
    expect(
      computeActiveSection({
        sections,
        viewportHeight: 800,
        scrollTop: 0,
        scrollHeight: 3000,
      }),
    ).toBe('a')
    expect(
      computeActiveSection({
        sections: [
          { id: 'a', top: -500, bottom: 0 },
          { id: 'b', top: 32, bottom: 532 },
          { id: 'c', top: 564, bottom: 1064 },
        ],
        viewportHeight: 800,
        scrollTop: 500,
        scrollHeight: 3000,
      }),
    ).toBe('b')
  })

  it('usa a última seção acima da faixa quando nenhuma a cruza', () => {
    expect(
      computeActiveSection({
        sections: [
          { id: 'a', top: -400, bottom: -50 },
          { id: 'b', top: 100, bottom: 120 },
          { id: 'c', top: 300, bottom: 700 },
        ],
        viewportHeight: 800,
        scrollTop: 400,
        scrollHeight: 3000,
      }),
    ).toBe('b')
  })

  it('força a última seção no fim da página', () => {
    expect(
      isAtPageEnd({
        scrollTop: 2200,
        viewportHeight: 800,
        scrollHeight: 3000,
      }),
    ).toBe(true)
    expect(
      computeActiveSection({
        sections,
        viewportHeight: 800,
        scrollTop: 2200,
        scrollHeight: 3000,
      }),
    ).toBe('c')
  })
})

describe('computeActiveSection com offsetTop', () => {
  // 'b' (topo 256) só cruza a faixa deslocada de 64px (211,2–284,8);
  // na faixa padrão (160–240) o resultado é 'a'.
  const offsetSections = [
    { id: 'a', top: -500, bottom: 0 },
    { id: 'b', top: 256, bottom: 756 },
  ]

  it('desloca a faixa de 20–30% sobre a viewport descontada do offset', () => {
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: 800,
        scrollTop: 500,
        scrollHeight: 3000,
        offsetTop: 0,
      }),
    ).toBe('a')
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: 800,
        scrollTop: 500,
        scrollHeight: 3000,
        offsetTop: SECTION_ANCHOR_OFFSET_PX,
      }),
    ).toBe('b')
  })

  it('ativa a primeira seção quando viewportHeight − offsetTop <= 0', () => {
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: SECTION_ANCHOR_OFFSET_PX,
        scrollTop: 0,
        scrollHeight: 3000,
        offsetTop: SECTION_ANCHOR_OFFSET_PX,
      }),
    ).toBe('a')
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: 800,
        scrollTop: 0,
        scrollHeight: 3000,
        offsetTop: 800,
      }),
    ).toBe('a')
  })

  it('ativa a primeira seção quando o conteúdo cabe na viewport descontada', () => {
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: 800,
        scrollTop: 0,
        scrollHeight: 736,
        offsetTop: SECTION_ANCHOR_OFFSET_PX,
      }),
    ).toBe('a')
  })

  it('mantém a regra de fim de página inalterada com offset', () => {
    expect(
      computeActiveSection({
        sections: offsetSections,
        viewportHeight: 800,
        scrollTop: 2200,
        scrollHeight: 3000,
        offsetTop: SECTION_ANCHOR_OFFSET_PX,
      }),
    ).toBe('b')
  })
})

describe('resolveHeaderOffset', () => {
  it('usa a altura real medida (arredondada) do cabeçalho', () => {
    expect(resolveHeaderOffset(72)).toBe(72)
    expect(resolveHeaderOffset(71.6)).toBe(72)
  })

  it('cai no fallback SECTION_ANCHOR_OFFSET_PX para medidas inválidas', () => {
    expect(resolveHeaderOffset()).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(resolveHeaderOffset(null)).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(resolveHeaderOffset(0)).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(resolveHeaderOffset(-10)).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(resolveHeaderOffset(Number.NaN)).toBe(SECTION_ANCHOR_OFFSET_PX)
    expect(resolveHeaderOffset(Number.POSITIVE_INFINITY)).toBe(
      SECTION_ANCHOR_OFFSET_PX,
    )
  })
})

describe('respiro e offset das âncoras', () => {
  it('combina a altura real do header com um respiro explícito e fallback de 64px', () => {
    expect(SECTION_ANCHOR_GAP_PX).toBe(24)
    expect(HEADER_OFFSET_CSS_VAR).toBe('--app-header-offset')
    expect(SECTION_SCROLL_MARGIN_TOP).toBe(
      'calc(var(--app-header-offset, 64px) + 24px)',
    )
  })
})

describe('computeTrailingSectionSpace', () => {
  it('devolve 0 quando o conteúdo natural já permite alinhar o topo da última seção', () => {
    // Topo 600, alvo 64+24=88, rolagem necessária 512; conteúdo 2000 em
    // viewport 800 deixa 1200 de rolagem disponível.
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 2000,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 1312,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
  })

  it('calcula a folga mínima em página curta, incluindo o piso da viewport', () => {
    // Conteúdo natural 700 < viewport 800; topo 600, alvo 88 → rolagem 512.
    // Para rolar 512 com viewport 800 o conteúdo precisa de 1312; faltam 612.
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(612)
  })

  it('usa a altura real do header no alvo e arredonda a folga para cima', () => {
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 72,
      }),
    ).toBe(604)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 700.2,
        contentBottom: 800,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(613)
  })

  it('não adiciona folga quando o topo da última seção já está no alvo ou acima', () => {
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 88,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 40,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
  })

  it('degrada para 0 sem viewport ou com medidas inválidas e usa fallback de header', () => {
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 700,
        viewportHeight: 0,
        headerOffset: 64,
      }),
    ).toBe(0)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: Number.NaN,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: Number.POSITIVE_INFINITY,
        viewportHeight: 800,
        headerOffset: 64,
      }),
    ).toBe(0)
    expect(
      computeTrailingSectionSpace({
        lastSectionTop: 600,
        contentBottom: 700,
        viewportHeight: 800,
        headerOffset: 0,
      }),
    ).toBe(612)
  })
})

describe('resolveActiveAfterSectionsChange', () => {
  it('preserva a seção ativa quando ela continua na lista', () => {
    expect(
      resolveActiveAfterSectionsChange(['a', 'b'], 'b', ['a', 'b', 'c']),
    ).toBe('b')
  })

  it('recua para a seção restante anterior quando a ativa some', () => {
    expect(
      resolveActiveAfterSectionsChange(
        ['fontes', 'receitas', 'envelopes', 'arquivados'],
        'arquivados',
        ['fontes', 'receitas', 'envelopes'],
      ),
    ).toBe('envelopes')
  })

  it('recua mais de uma posição se necessário', () => {
    expect(resolveActiveAfterSectionsChange(['a', 'b', 'c'], 'c', ['a'])).toBe(
      'a',
    )
  })

  it('usa a primeira seção quando não há anterior restante', () => {
    expect(resolveActiveAfterSectionsChange(['a', 'b'], 'a', ['b', 'c'])).toBe(
      'b',
    )
  })

  it('retorna null quando a lista fica vazia', () => {
    expect(resolveActiveAfterSectionsChange(['a'], 'a', [])).toBeNull()
  })
})

describe('navigation helpers', () => {
  afterEach(() => {
    document.body.innerHTML = ''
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

  function mountSection(id: string, open: boolean) {
    const section = document.createElement('section')
    section.dataset.sectionId = id
    const details = document.createElement('details')
    details.open = open
    const summary = document.createElement('summary')
    summary.textContent = id
    details.append(summary)
    section.append(details)
    document.body.append(section)
    return { section, details }
  }

  it('encontra o alvo por data-section-id e abre o Disclosure fechado', () => {
    const { section, details } = mountSection('income-list', false)
    expect(findSectionTarget('income-list')).toBe(section)
    openSectionDisclosure(section)
    expect(details.open).toBe(true)
    openSectionDisclosure(section)
    expect(details.open).toBe(true)
  })

  it('rola com smooth por padrão e auto com reduced motion, sem tocar #hash', () => {
    const { section, details } = mountSection('income-list', false)
    const scrollIntoView = vi.fn()
    section.scrollIntoView = scrollIntoView

    navigateToSection('income-list')
    expect(details.open).toBe(true)
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(window.location.hash).toBe('')

    navigateToSection('income-list', { reducedMotion: true })
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: 'auto',
      block: 'start',
    })
  })

  it('rola para o topo no primeiro item, abrindo o Disclosure da primeira seção e respeitando reduced motion', () => {
    const { section, details } = mountSection('balance-sources-list', false)
    const scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollTo,
    })

    expect(navigateToPageTop('balance-sources-list')).toBe(section)
    expect(details.open).toBe(true)
    expect(scrollTo).toHaveBeenLastCalledWith({
      top: 0,
      behavior: 'smooth',
    })
    expect(window.location.hash).toBe('')

    navigateToPageTop('balance-sources-list', { reducedMotion: true })
    expect(scrollTo).toHaveBeenLastCalledWith({
      top: 0,
      behavior: 'auto',
    })
  })

  it('lê prefers-reduced-motion de matchMedia', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    })
    expect(prefersReducedMotion()).toBe(true)
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    })
    expect(prefersReducedMotion()).toBe(false)
  })

  it('expõe as constantes fechadas do contrato', () => {
    expect(WHEEL_COOLDOWN_MS).toBe(30)
    expect(SCROLL_LOCK_FALLBACK_MS).toBe(30)
    expect(WHEEL_THRESHOLD_PX).toBe(24)
    expect(WHEEL_STEP_PX).toBe(100)
    expect(MAX_WHEEL_STEPS).toBe(4)
  })
})

describe('SECTION_ANCHOR_OFFSET_PX', () => {
  it('ancora o offset único de 64px do cabeçalho fixo', () => {
    expect(SECTION_ANCHOR_OFFSET_PX).toBe(64)
  })
})

describe('SECTION_PAGE_CLASS', () => {
  it('não reserva mais gutter lateral (sem xl:pr-60)', () => {
    expect(SECTION_PAGE_CLASS).not.toContain('xl:pr-60')
  })

  it('mantém o ritmo vertical e o respiro inferior em mobile', () => {
    expect(SECTION_PAGE_CLASS).toContain('space-y-8')
    expect(SECTION_PAGE_CLASS).toContain('pb-24')
    expect(SECTION_PAGE_CLASS).toContain('min-[1872px]:pb-0')
  })
})
