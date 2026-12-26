import { act, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRef } from 'react'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { PlanService } from '../application/plan-service'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  restoreSectionPageMocks,
  installScrollMocks,
} from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { FocusModeContext } from './focusMode'
import { PlanPage } from './PlanPage'
import { useFocusScrollLock } from './useFocusScrollLock'

interface FocusServices {
  service: PlanService
  sourcesService: BalanceSourcesService
  deletionService: DeletionService
}

function createFocusServices(): FocusServices {
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const generateId = () => `plan-${Math.random().toString(36).slice(2)}`

  const service = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId, now: () => new Date(2026, 11, 9) },
  )
  const sourcesService = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
  const deletionService = new DeletionService(
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    new InMemoryPurgeRepository(
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      transactionRepository,
    ),
  )
  return { service, sourcesService, deletionService }
}

type RenderOptions = {
  focusMode: boolean
  activeSection: { id: string; label: string } | null
}

function renderPlanFocused({ focusMode, activeSection }: RenderOptions) {
  const { service, sourcesService, deletionService } = createFocusServices()
  return render(
    <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection,
          setActiveSection: vi.fn(),
        }}
      >
        <PlanPage
          service={service}
          sourcesService={sourcesService}
          deletionService={deletionService}
        />
      </AppHeaderContext.Provider>
    </FocusModeContext.Provider>,
  )
}

function section(id: string): HTMLElement {
  const el = document.querySelector(`[data-section-id="${id}"]`)
  if (el === null) throw new Error(`seção ${id} não está no DOM`)
  return el as HTMLElement
}

describe('Modo foco v1 — isolamento de seção (T2)', () => {
  beforeEach(() => {
    createFocusServices()
  })

  afterEach(restoreSectionPageMocks)

  it('com Modo foco ligado, exibe apenas a seção ativa; as demais ficam no DOM, sem display:none', async () => {
    installScrollMocks()
    renderPlanFocused({
      focusMode: true,
      activeSection: { id: 'income-list', label: 'Receitas' },
    })

    await waitFor(() => {
      expect(section('income-list')).toBeInTheDocument()
    })

    const ativa = section('income-list')
    const fontes = section('balance-sources-list')
    const envelopes = section('envelope-list')

    // A seção ativa permanece visível.
    expect(ativa.style.opacity).toBe('')
    expect(ativa.style.visibility).toBe('')
    expect(ativa.style.pointerEvents).toBe('')
    expect(ativa.style.display).not.toBe('none')

    // As inativas permanecem no DOM...
    expect(fontes).toBeInTheDocument()
    expect(envelopes).toBeInTheDocument()
    // …mas ocultas visualmente, sem `display:none`.
    expect(fontes.style.opacity).toBe('0')
    expect(fontes.style.visibility).toBe('hidden')
    expect(fontes.style.pointerEvents).toBe('none')
    expect(fontes.style.display).not.toBe('none')
    expect(envelopes.style.opacity).toBe('0')
    expect(envelopes.style.visibility).toBe('hidden')
    expect(envelopes.style.pointerEvents).toBe('none')
    expect(envelopes.style.display).not.toBe('none')
    // Nenhuma seção usa display:none.
    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      expect(section(id).style.display).not.toBe('none')
    }
  })

  it('com Modo foco ligado e sem seção ativa (topo absoluto), exibe a primeira seção da lista', () => {
    installScrollMocks()
    renderPlanFocused({ focusMode: true, activeSection: null })

    const primeira = section('balance-sources-list')
    const receitas = section('income-list')
    const envelopes = section('envelope-list')

    expect(primeira.style.opacity).toBe('')
    expect(primeira.style.visibility).toBe('')
    expect(receitas.style.opacity).toBe('0')
    expect(receitas.style.visibility).toBe('hidden')
    expect(envelopes.style.opacity).toBe('0')
    expect(envelopes.style.visibility).toBe('hidden')
  })

  it('com Modo foco desligado, todas as seções continuam visíveis (100% atual)', async () => {
    renderPlanFocused({
      focusMode: false,
      activeSection: { id: 'envelope-list', label: 'Envelopes' },
    })

    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="balance-sources-list"]'),
      ).not.toBeNull()
    })
    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      const el = section(id)
      expect(el.style.opacity).toBe('')
      expect(el.style.visibility).toBe('')
      expect(el.style.pointerEvents).toBe('')
      expect(el.style.display).not.toBe('none')
    }
  })

  it('sem provider de Modo foco (teste direto de página), o isolamento não é ativado', async () => {
    const { service, sourcesService, deletionService } = createFocusServices()
    render(
      <PlanPage
        service={service}
        sourcesService={sourcesService}
        deletionService={deletionService}
      />,
    )

    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      const el = section(id)
      expect(el.style.opacity).toBe('')
      expect(el.style.visibility).toBe('')
      expect(el.style.display).not.toBe('none')
    }
  })
})

const SECAO_TOPO = 1000
const SECAO_ALTURA = 1900
const VIEWPORT = 768

function LockedSection({
  focusedSectionId,
}: {
  focusedSectionId: string | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusScrollLock({ pageRef: ref, focusedSectionId })
  return (
    <div ref={ref}>
      <section
        id="secao-foco"
        data-section-id="secao-foco"
        style={{ height: `${SECAO_ALTURA}px` }}
      >
        conteudo
      </section>
    </div>
  )
}

describe('useFocusScrollLock — rolagem restrita à seção focada', () => {
  let scrollTo: ReturnType<typeof vi.fn>

  beforeEach(() => {
    scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      configurable: true,
      value: scrollTo,
    })
  })

  afterEach(() => {
    restoreSectionPageMocks()
    vi.restoreAllMocks()
  })

  // Seção focada com topo absoluto em 1000px e 1900px de altura (fundo em
  // 2900px), viewport 768px, headerOffset 64px:
  //   limite inferior = 1000 - 64 - 24 = 912 (não revela a seção anterior)
  //   limite superior = 2900 - 768 = 2132 (não revela a próxima seção)

  function renderLock({
    focusedSectionId,
    focusMode = true,
    scrollY = 0,
  }: {
    focusedSectionId: string | null
    focusMode?: boolean
    scrollY?: number
  }) {
    Object.defineProperty(window, 'scrollY', {
      writable: true,
      configurable: true,
      value: scrollY,
    })
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: VIEWPORT,
    })
    // Geometria realista: o topo absoluto da seção é fixo (SECAO_TOPO);
    // rect.top acompanha o scrollY.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          top: SECAO_TOPO - window.scrollY,
          bottom: SECAO_TOPO - window.scrollY + SECAO_ALTURA,
          left: 0,
          right: 0,
          width: 0,
          height: SECAO_ALTURA,
          x: 0,
          y: SECAO_TOPO - window.scrollY,
          toJSON: () => ({}),
        }) as DOMRect,
    )
    render(
      <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
        <LockedSection focusedSectionId={focusedSectionId} />
      </FocusModeContext.Provider>,
    )
  }

  function scrollToViewport(y: number) {
    Object.defineProperty(window, 'scrollY', {
      writable: true,
      configurable: true,
      value: y,
    })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
  }

  it('não chama scrollTo quando o Modo foco está desligado', () => {
    renderLock({ focusedSectionId: 'secao-foco', focusMode: false })
    scrollToViewport(500)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('não trava quando não há seção focada', () => {
    renderLock({ focusedSectionId: null })
    scrollToViewport(500)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('trava o scroll abaixo do fundo da seção focada', () => {
    renderLock({ focusedSectionId: 'secao-foco', scrollY: 2500 })
    scrollToViewport(2500)

    // 2500 > 2132 → trava em 2132.
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ top: 2132, behavior: 'auto' }),
    )
  })

  it('trava o scroll acima do topo da seção focada', () => {
    renderLock({ focusedSectionId: 'secao-foco', scrollY: 100 })
    scrollToViewport(100)

    // 100 < 912 → trava em 912 (topo - headerOffset - respiro de âncora).
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ top: 912, behavior: 'auto' }),
    )
  })

  it('não chama scrollTo além do mount quando a rolagem está dentro dos limites da seção', () => {
    renderLock({ focusedSectionId: 'secao-foco', scrollY: 1500 })
    // 1500 está entre 936 e 2132: nada a travar.
    scrollToViewport(1500)
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
