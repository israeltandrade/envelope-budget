import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import type { BalanceSourceSummary } from '../core/balance'
import type { ExpenseEnvelope } from '../domain/plan'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installLayoutMock,
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
} from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { ArchivedItemsTable } from './ArchivedItemsTable'
import { BalanceSourcesTable } from './BalanceSourcesTable'
import { DashboardPage } from './DashboardPage'
import { DistributionChart } from './DistributionChart'
import { FocusModeContext } from './focusMode'
import { MovementHistory } from './MovementHistory'
import { PlanItemsTable } from './PlanItemsTable'
import { PlanPage } from './PlanPage'
import { ProgressListSection } from './ProgressListSection'
import { CircleDollarSign, Wallet } from './SectionIcons'
import { SectionNavigator } from './SectionNavigator'
import { useActiveSection, type ActiveSectionResult } from './useActiveSection'
import { useSectionFade } from './useSectionFade'

function FocusProvider({
  focusMode,
  children,
}: {
  focusMode: boolean
  children: ReactNode
}) {
  return (
    <FocusModeContext.Provider value={{ focusMode, setFocusMode: vi.fn() }}>
      {children}
    </FocusModeContext.Provider>
  )
}

function createMovementServices(count: number) {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository =
    new InMemoryPlannedItemRepository<ExpenseEnvelope>()
  const generateId = () => {
    nextId += 1
    return `movement-${nextId}`
  }

  sourceRepository.seed([
    makeSource({
      id: 'carteira',
      name: 'Carteira',
      initialBalance: 1_000_000,
      minimumBalance: 0,
    }),
  ])
  incomeRepository.seed([makeIncomeCategory({ id: 'salary', name: 'Salário' })])
  envelopeRepository.seed([makeEnvelope({ id: 'market', name: 'Mercado' })])
  transactionRepository.seed(
    Array.from({ length: count }, (_, index) => {
      const day = String((index % 28) + 1).padStart(2, '0')
      return makeTransaction({
        id: `t-${index + 1}`,
        type: 'EXPENSE',
        amount: 1_000 + index,
        date: `2026-11-${day}`,
        description: `Compra ${index + 1}`,
        sourceId: 'carteira',
        envelopeId: 'market',
      })
    }),
  )

  const service = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    { generateId },
  )
  const sourcesService = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
  const planService = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId, now: () => new Date(2026, 11, 9) },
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
  return { service, sourcesService, planService, deletionService }
}

function createPlanServices() {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const generateId = () => {
    nextId += 1
    return `plan-${nextId}`
  }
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

function sourceSummary(index: number): BalanceSourceSummary {
  const source = makeSource({
    id: `source-${index}`,
    name: `Fonte ${String(index).padStart(2, '0')}`,
    initialBalance: 100_000,
    minimumBalance: 20_000,
  })
  return {
    source,
    netMovement: 0,
    currentBalance: source.initialBalance,
    distanceToMinimum: source.initialBalance - source.minimumBalance,
    movementCount: 0,
  }
}

function renderMovementHistory(
  services: ReturnType<typeof createMovementServices>,
  focusMode: boolean,
) {
  return (
    <FocusProvider focusMode={focusMode}>
      <MovementHistory
        service={services.service}
        sourcesService={services.sourcesService}
        planService={services.planService}
        deletionService={services.deletionService}
      />
    </FocusProvider>
  )
}

function ActiveV2Harness({
  ids,
  suspended,
  onResult,
}: {
  ids: readonly string[]
  suspended: boolean
  onResult: (result: ActiveSectionResult) => void
}) {
  const result = useActiveSection({ sectionIds: ids, suspended })
  onResult(result)
  return <span data-testid="active-v2">{result.activeId ?? 'none'}</span>
}

function PlanFocusHarness({
  services,
  activeSection,
}: {
  services: ReturnType<typeof createPlanServices>
  activeSection: { id: string; label: string } | null
}) {
  const [focusMode, setFocusMode] = useState(false)
  return (
    <FocusModeContext.Provider value={{ focusMode, setFocusMode }}>
      <AppHeaderContext.Provider
        value={{
          headerOffset: 64,
          activeSection,
          setActiveSection: vi.fn(),
        }}
      >
        <button type="button" onClick={() => setFocusMode((value) => !value)}>
          Alternar foco
        </button>
        <main>
          <PlanPage
            service={services.service}
            sourcesService={services.sourcesService}
            deletionService={services.deletionService}
          />
        </main>
      </AppHeaderContext.Provider>
    </FocusModeContext.Provider>
  )
}

describe('Modo foco v2 — fade-in somente da seção entrante', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('useSectionFade com fadeInOnly emite in → idle sem fase out', () => {
    const notifyFade = vi.fn()
    const { result } = renderHook(() => useSectionFade())

    act(() => {
      result.current.startFade('fontes', 'receitas', notifyFade, {
        fadeInOnly: true,
      })
    })

    expect(result.current.phase).toBe('in')
    expect(result.current.exitingSectionId).toBe(null)
    expect(result.current.enteringSectionId).toBe('receitas')
    expect(notifyFade).toHaveBeenLastCalledWith('in', null, 'receitas')

    act(() => {
      vi.advanceTimersByTime(150)
    })

    expect(result.current.phase).toBe('idle')
    expect(result.current.enteringSectionId).toBe(null)
    expect(notifyFade).toHaveBeenLastCalledWith('idle', null, null)
    expect(notifyFade.mock.calls.map((call) => call[0])).toEqual(['in', 'idle'])
  })

  it('SectionNavigator usa fadeInOnly quando o Modo foco está ligado', () => {
    installScrollMocks()
    const onFadeChange = vi.fn()
    render(
      <FocusProvider focusMode>
        <SectionNavigator
          sections={[
            { id: 'fontes', label: 'Fontes de saldo', icon: Wallet },
            { id: 'receitas', label: 'Receitas', icon: CircleDollarSign },
          ]}
          onFadeChange={onFadeChange}
        />
      </FocusProvider>,
    )

    fireEvent.click(screen.getByRole('link', { name: 'Receitas' }))

    expect(onFadeChange.mock.calls.map((call) => call[0].phase)).toEqual(['in'])
    expect(onFadeChange).toHaveBeenLastCalledWith({
      phase: 'in',
      exitingSectionId: null,
      enteringSectionId: 'receitas',
    })

    act(() => {
      vi.advanceTimersByTime(150)
    })

    expect(onFadeChange.mock.calls.map((call) => call[0].phase)).toEqual([
      'in',
      'idle',
    ])
    restoreSectionPageMocks()
  })
})

describe('Modo foco v2 — scrollspy suspenso e retomado', () => {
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

  function setWindowMetrics(scrollY: number, scrollHeight = 3000) {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 800,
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

  async function flushRaf() {
    await act(async () => {
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve())
      })
    })
  }

  beforeEach(() => {
    setWindowMetrics(0)
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'innerHeight')
    Reflect.deleteProperty(window, 'scrollY')
    Reflect.deleteProperty(document.documentElement, 'scrollHeight')
  })

  it('ignora scroll/geometria enquanto suspenso e recalcula ao voltar após o reflow', async () => {
    const rects = new Map<string, Rect>([
      ['a', { top: 0, bottom: 500 }],
      ['b', { top: 532, bottom: 1032 }],
    ])
    mountSections(['a', 'b'], rects)
    let latest: ActiveSectionResult | null = null
    const onResult = (result: ActiveSectionResult) => {
      latest = result
    }
    const { rerender } = render(
      <ActiveV2Harness ids={['a', 'b']} suspended onResult={onResult} />,
    )
    expect(screen.getByTestId('active-v2')).toHaveTextContent('a')

    rects.set('a', { top: -500, bottom: 0 })
    rects.set('b', { top: 32, bottom: 532 })
    setWindowMetrics(500)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await flushRaf()
    expect(screen.getByTestId('active-v2')).toHaveTextContent('a')

    // Navegação explícita ainda muda a seção ativa durante o foco.
    act(() => {
      latest?.beginNavigation('b')
    })
    expect(screen.getByTestId('active-v2')).toHaveTextContent('b')

    // Retomar o scrollspy recalcula imediatamente com a geometria do reflow.
    rerender(
      <ActiveV2Harness
        ids={['a', 'b']}
        suspended={false}
        onResult={onResult}
      />,
    )
    expect(screen.getByTestId('active-v2')).toHaveTextContent('b')
  })
})

describe('Modo foco v2 — isolamento de layout, setas e folga no foco', () => {
  afterEach(restoreSectionPageMocks)

  it('blocos inativos saem do fluxo via classe hidden preservando estilos inline; setas centralizadas com gap de 48px e folga no wrapper', async () => {
    installScrollMocks()
    installLayoutMock({
      lastSectionId: 'balance-sources-list',
      lastSectionTop: 500,
      naturalContentBottom: 700,
    })
    setWindowHeight(800)
    const services = createPlanServices()

    render(
      <FocusProvider focusMode>
        <AppHeaderContext.Provider
          value={{
            headerOffset: 72,
            activeSection: null,
            setActiveSection: vi.fn(),
          }}
        >
          <main>
            <PlanPage
              service={services.service}
              sourcesService={services.sourcesService}
              deletionService={services.deletionService}
            />
          </main>
        </AppHeaderContext.Provider>
      </FocusProvider>,
    )

    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="balance-sources-list"]'),
      ).not.toBeNull()
    })

    const activeBlock = document.querySelector(
      '[data-section-block="balance-sources-list"]',
    ) as HTMLElement
    const inactiveBlock = document.querySelector(
      '[data-section-block="income-list"]',
    ) as HTMLElement
    const activeSection = document.querySelector(
      '[data-section-id="balance-sources-list"]',
    ) as HTMLElement
    const inactiveSection = document.querySelector(
      '[data-section-id="income-list"]',
    ) as HTMLElement

    expect(activeBlock).toHaveClass('flex', 'flex-col', 'gap-12')
    expect(activeBlock).not.toHaveClass('hidden')
    expect(inactiveBlock).toHaveClass('hidden')
    expect(activeSection).not.toHaveClass('hidden')
    expect(activeSection.style.opacity).toBe('')
    expect(inactiveSection).toBeInTheDocument()
    expect(inactiveSection).toHaveClass('hidden')
    expect(inactiveSection.style.opacity).toBe('0')
    expect(inactiveSection.style.visibility).toBe('hidden')
    expect(inactiveSection.style.pointerEvents).toBe('none')
    expect(inactiveSection.style.display).not.toBe('none')

    const nextArrow = screen.getByRole('button', {
      name: 'Próxima seção: Receitas',
    })
    expect(nextArrow.parentElement).toHaveClass('flex', 'justify-center')
    expect(activeBlock.contains(nextArrow)).toBe(true)

    // A folga final do foco é do bloco inteiro (depois da seta), não do card.
    await waitFor(() => {
      expect(activeBlock.style.marginBottom).toBe('504px')
    })
    expect(activeSection.style.marginBottom).toBe('')
  })

  it('ao ligar/desligar o foco reposiciona imediatamente (behavior auto) na âncora da seção focada', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const services = createPlanServices()

    const user = userEvent.setup()
    render(
      <PlanFocusHarness
        services={services}
        activeSection={{ id: 'income-list', label: 'Receitas' }}
      />,
    )
    await screen.findByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })

    await user.click(screen.getByRole('button', { name: 'Alternar foco' }))
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    })
    expect(scrollTo).not.toHaveBeenCalled()

    scrollIntoView.mockClear()
    await user.click(screen.getByRole('button', { name: 'Alternar foco' }))
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    })
  })

  it('na primeira seção, ao ligar o foco rola ao topo preservando o título da aba', async () => {
    const { scrollTo } = installScrollMocks()
    const services = createPlanServices()

    const user = userEvent.setup()
    render(<PlanFocusHarness services={services} activeSection={null} />)
    await screen.findByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })

    await user.click(screen.getByRole('button', { name: 'Alternar foco' }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
  })
})

describe('Modo foco v2 — paginação adaptada com teto de 5', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('Fontes de saldo: 5 por página no foco e volta a 10 ao desligar, resetando para a página 1', async () => {
    const user = userEvent.setup()
    const summaries = Array.from({ length: 12 }, (_, index) =>
      sourceSummary(index + 1),
    )
    const { rerender } = render(
      <FocusProvider focusMode>
        <BalanceSourcesTable summaries={summaries} />
      </FocusProvider>,
    )
    expect(screen.getByText('Mostrando 1–5 de 12')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(6)

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText('Mostrando 6–10 de 12')).toBeInTheDocument()

    rerender(
      <FocusProvider focusMode={false}>
        <BalanceSourcesTable summaries={summaries} />
      </FocusProvider>,
    )
    expect(await screen.findByText('Mostrando 1–10 de 12')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(11)
  })

  it('Receitas e Envelopes (PlanItemsTable): 5 por página no foco', () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      item: {
        id: `item-${index}`,
        name: `Item ${index + 1}`,
        plannedAmount: 1_000,
        isArchived: false,
      },
      share: 100,
      realized: 0,
      occasions: 0,
    }))
    const { rerender } = render(
      <FocusProvider focusMode>
        <PlanItemsTable rows={rows} variant="income" emptyMessage="vazio" />
      </FocusProvider>,
    )
    expect(screen.getByText('Mostrando 1–5 de 12')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(6)

    rerender(
      <FocusProvider focusMode>
        <PlanItemsTable rows={rows} variant="envelope" emptyMessage="vazio" />
      </FocusProvider>,
    )
    expect(screen.getByText('Mostrando 1–5 de 12')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(6)
  })

  it('Itens arquivados: 5 por página no foco', () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      kind: 'FNT' as const,
      id: `archived-${index}`,
      name: `Arquivado ${index + 1}`,
      movementCount: 0,
      onUnarchive: vi.fn(),
      onDelete: vi.fn(),
    }))
    render(
      <FocusProvider focusMode>
        <ArchivedItemsTable rows={rows} emptyMessage="vazio" />
      </FocusProvider>,
    )
    expect(screen.getByText('Mostrando 1–5 de 12')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(6)
  })

  it('Dashboard — DistributionChart e ProgressListSection: 5 por página no foco', () => {
    const distributionItems = Array.from({ length: 12 }, (_, index) => ({
      id: `dist-${index}`,
      name: `Distribuição ${index + 1}`,
      value: 100_000,
    }))
    const progressItems = Array.from({ length: 12 }, (_, index) => ({
      id: `progress-${index}`,
      name: `Progresso ${String(index + 1).padStart(2, '0')}`,
      planned: 10_000,
      realized: 5_000,
    }))

    render(
      <FocusProvider focusMode>
        <div>
          <DistributionChart
            items={distributionItems}
            donutAriaLabel="Distribuição"
            emptyMessage="vazio"
          />
          <ProgressListSection
            title="Receitas"
            subtitle="sub"
            totals={{ planned: 120_000, realized: 60_000 }}
            realizedLabel="Realizado"
            items={progressItems}
            emptyMessage="vazio"
          />
        </div>
      </FocusProvider>,
    )

    expect(screen.getAllByText('Mostrando 1–5 de 12')).toHaveLength(2)
    const distributionList = screen.getByText('Distribuição 1').closest('ul')
    expect(distributionList?.querySelectorAll('li')).toHaveLength(5)
    const progressList = screen.getByText('Progresso 01').closest('ul')
    expect(progressList?.querySelectorAll('li')).toHaveLength(5)
  })

  it('Dashboard — Alertas prioritários: as duas tabelas apresentam 5 por página no foco', async () => {
    installScrollMocks()
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository =
      new InMemoryPlannedItemRepository<ExpenseEnvelope>()
    const generateId = () => {
      nextId += 1
      return `dash-${nextId}`
    }
    const service = new DashboardService(
      new BalanceSourcesService(sourceRepository, transactionRepository, {
        generateId,
      }),
      new PlanService(
        incomeRepository,
        envelopeRepository,
        transactionRepository,
        { generateId, now: () => new Date(2026, 11, 9) },
      ),
    )
    sourceRepository.seed(
      Array.from({ length: 12 }, (_, index) =>
        makeSource({
          id: `source-${index + 1}`,
          name: `Fonte ${String(index + 1).padStart(2, '0')}`,
          initialBalance: 0,
          minimumBalance: 1_000,
        }),
      ),
    )
    envelopeRepository.seed(
      Array.from({ length: 12 }, (_, index) =>
        makeEnvelope({
          id: `envelope-${index + 1}`,
          name: `Envelope ${String(index + 1).padStart(2, '0')}`,
          plannedAmount: 1_000,
        }),
      ),
    )
    transactionRepository.seed(
      Array.from({ length: 12 }, (_, index) =>
        makeTransaction({
          id: `tx-${index + 1}`,
          type: 'EXPENSE',
          amount: 2_000,
          date: '2026-12-06',
          sourceId: 'source-1',
          envelopeId: `envelope-${index + 1}`,
        }),
      ),
    )

    render(
      <FocusProvider focusMode>
        <AppHeaderContext.Provider
          value={{
            headerOffset: 64,
            activeSection: { id: 'alerts', label: 'Alertas prioritários' },
            setActiveSection: vi.fn(),
          }}
        >
          <main>
            <DashboardPage service={service} />
          </main>
        </AppHeaderContext.Provider>
      </FocusProvider>,
    )

    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="alerts"]'),
      ).not.toBeNull()
      expect(screen.getByText('Envelopes estourados (12)')).toBeInTheDocument()
    })
    const alertsSection = document.querySelector(
      '[data-section-id="alerts"]',
    ) as HTMLElement
    expect(
      within(alertsSection).getAllByText('Mostrando 1–5 de 12'),
    ).toHaveLength(2)
    expect(
      alertsSection.querySelectorAll(
        'table[aria-label="Envelopes estourados"] tbody tr',
      ),
    ).toHaveLength(5)
    expect(
      alertsSection.querySelectorAll(
        'table[aria-label="Fontes abaixo do mínimo"] tbody tr',
      ),
    ).toHaveLength(5)
    restoreSectionPageMocks()
  })

  it('Extrato: usa 5 fixos com aviso no lugar do seletor no foco e restaura a preferência ao desligar', async () => {
    window.localStorage.setItem('extrato.page-size', '20')
    const services = createMovementServices(12)
    const { rerender } = render(renderMovementHistory(services, true))

    expect(await screen.findByText('Mostrando 1–5 de 12')).toBeInTheDocument()
    expect(screen.getByText('Modo foco: 5 por página')).toBeInTheDocument()
    expect(screen.queryByLabelText('Por página')).not.toBeInTheDocument()

    rerender(renderMovementHistory(services, false))
    expect(await screen.findByLabelText('Por página')).toHaveValue('20')
    expect(screen.getByText('Mostrando 1–12 de 12')).toBeInTheDocument()
    expect(window.localStorage.getItem('extrato.page-size')).toBe('20')
  })

  it('Extrato: alternar o foco volta a lista para a página 1', async () => {
    window.localStorage.clear()
    const services = createMovementServices(25)
    const user = userEvent.setup()
    const { rerender } = render(renderMovementHistory(services, false))

    await screen.findByText('Mostrando 1–10 de 25')
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument()

    rerender(renderMovementHistory(services, true))
    expect(await screen.findByText('Mostrando 1–5 de 25')).toBeInTheDocument()

    rerender(renderMovementHistory(services, false))
    expect(await screen.findByText('Mostrando 1–10 de 25')).toBeInTheDocument()
  })
})
