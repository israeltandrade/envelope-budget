import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import { formatBRL } from '../domain/money'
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
  setReducedMotion,
  setWindowHeight,
} from '../test/sectionPageMocks'
import { AppHeaderContext } from './appHeader'
import { MovementsPage } from './MovementsPage'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

/**
 * The page is composition: the intake of Movimentações has its own suite
 * (MovementIntake.test.tsx) and the Extrato has its own (MovementHistory
 * .test.tsx). What remains here is what the page owns — putting the two
 * on one screen and reloading the history after a registration.
 */
describe('MovementsPage', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let deletionService: DeletionService

  beforeEach(() => {
    window.localStorage.clear()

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
      {
        id: 'carteira',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
        isArchived: false,
      },
    ])
    incomeRepository.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 500_000,
      }),
    ])
    envelopeRepository.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 100_000 }),
    ])

    service = new MovementsService(
      transactionRepository,
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      { generateId },
    )
    sourcesService = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
    )
    planService = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      {
        generateId,
        now: () => new Date(2026, 11, 9),
      },
    )
    deletionService = new DeletionService(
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
  })

  afterEach(restoreSectionPageMocks)

  function renderPage() {
    return render(
      <MovementsPage
        service={service}
        sourcesService={sourcesService}
        planService={planService}
        deletionService={deletionService}
      />,
    )
  }

  it('puts the intake and the Extrato on the same screen', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()

    expect(
      await screen.findByRole('region', { name: 'Nova movimentação' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Extrato' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Compras')).toBeInTheDocument()
    expect(await screen.findByText(brl(4_000))).toBeInTheDocument()
    // The old truncated section is gone.
    expect(screen.queryByText('Movimentações recentes')).not.toBeInTheDocument()
  })

  it('reloads the Extrato after a registration', async () => {
    renderPage()
    const user = userEvent.setup()

    expect(
      await screen.findByText('Nenhuma Movimentação registrada ainda.'),
    ).toBeInTheDocument()

    const intake = () =>
      screen.getByRole('region', { name: 'Nova movimentação' })

    await user.selectOptions(within(intake()).getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      within(intake()).getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(within(intake()).getByLabelText('Valor'))
    await user.type(within(intake()).getByLabelText('Valor'), '40,00')
    await user.type(
      within(intake()).getByLabelText('Descrição'),
      'Compras da semana',
    )
    await user.selectOptions(
      within(intake()).getByLabelText('Envelope'),
      'Mercado',
    )
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
    expect(await screen.findByText('Compras da semana')).toBeInTheDocument()
    expect(
      screen.queryByText('Nenhuma Movimentação registrada ainda.'),
    ).not.toBeInTheDocument()
  })

  it('edits and deletes a movement from the Extrato', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()
    const user = userEvent.setup()

    // The Extrato also renders the date in the Brazilian order.
    expect(await screen.findByText('05/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-12-05')).not.toBeInTheDocument()

    const row = (await screen.findByText('Compras')).closest('tr')
    expect(row).not.toBeNull()
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Editar Movimentação: Compras (05/12/2026)',
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })
    const editSection = within(dialog as HTMLElement)
    await user.clear(editSection.getByLabelText('Valor'))
    await user.type(editSection.getByLabelText('Valor'), '50,00')
    await user.click(
      editSection.getByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement?.amount).toBe(5_000)
    })
    expect(await screen.findByText(brl(5_000))).toBeInTheDocument()

    const updatedRow = screen.getByText('Compras').closest('tr')
    await user.click(
      within(updatedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Excluir Movimentação: Compras (05/12/2026)',
      }),
    )

    // Wait for the confirmation dialog
    const deleteDialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente movimentação\?/,
    })
    await user.click(
      within(deleteDialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    await waitFor(() =>
      expect(screen.queryByText('Compras')).not.toBeInTheDocument(),
    )
    expect(await service.list({ includeArchived: true })).toHaveLength(0)
  })

  it('changes the movement type from the Extrato editor', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()
    const user = userEvent.setup()

    const row = (await screen.findByText('Compras')).closest('tr')
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Editar Movimentação: Compras (05/12/2026)',
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })
    const editSection = within(dialog as HTMLElement)
    await user.selectOptions(editSection.getByLabelText('Tipo'), 'Entrada')

    // The old Envelope reference is gone; the Receita picker takes its place.
    expect(editSection.queryByLabelText('Envelope')).not.toBeInTheDocument()
    expect(editSection.getByLabelText('Receita')).toBeInTheDocument()

    await user.selectOptions(editSection.getByLabelText('Receita'), 'Salário')
    await user.click(
      editSection.getByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement).toMatchObject({
        type: 'INCOME',
        incomeCategoryId: 'salary',
      })
      expect(movement?.envelopeId).toBeUndefined()
    })
  })

  it('collapses and expands the Nova movimentação section', async () => {
    renderPage()
    const user = userEvent.setup()

    const region = await screen.findByRole('region', {
      name: 'Nova movimentação',
    })
    const details = region.closest('details') as HTMLDetailsElement
    expect(details).toHaveAttribute('open')

    await user.click(within(details).getByText('Ocultar'))
    expect(details).not.toHaveAttribute('open')

    await user.click(within(details).getByText('Mostrar'))
    expect(details).toHaveAttribute('open')
  })

  it('shows column headers in the correct order', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()

    const headers = await screen.findAllByRole('columnheader')
    const headerNames = headers.map((h) => h.textContent?.trim())

    // Expected order: Seleção, Data, Descrição, Tipo, Fonte de saldo, REC / ENV / Transf. → FNT, Valor, Saldo atual, Ações
    expect(headerNames).toEqual([
      '',
      'Data',
      'Descrição',
      'Tipo',
      'Fonte de saldo',
      'REC / ENV / Transf. → FNT',
      'Valor',
      'Saldo atual',
      'Ações',
    ])
  })

  it('shows the contextualized Movimentações info lines in sentence case', async () => {
    renderPage()
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Sobre Movimentações' }),
    )

    const note = await screen.findByRole('note')
    expect(note.querySelectorAll('p')).toHaveLength(3)
    expect(note).toHaveTextContent(
      'Nova movimentação: registre uma entrada, uma saída ou uma transferência de saldo entre as fontes.',
    )
    expect(note).toHaveTextContent(
      'Tipos: ENTRADA realiza a receita prevista, SAÍDA consome o envelope e TRANSFERÊNCIA move o saldo entre as fontes.',
    )
    expect(note).toHaveTextContent(
      'Extrato: histórico consultável das movimentações, com filtros por período, tipo, fonte, categoria/envelope e faixa de valor.',
    )
  })

  it('renderiza um único SectionNavigator com os itens e ícones inline em ordem', () => {
    const { container } = renderPage()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    expect(screen.getAllByRole('navigation')).toHaveLength(1)

    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Nova movimentação',
      'Extrato',
    ])
    expect(links[0]).toHaveAttribute('href', '#movement-form')
    expect(links[0]).toHaveAttribute('aria-current', 'location')
    expect(links[1]).toHaveAttribute('href', '#extrato')
    expect(links[1]).not.toHaveAttribute('aria-current')

    // O rótulo nunca estoura a borda do card: `min-w-0 flex-1` permite quebra
    // controlada (`truncate`) sem o círculo do ícone (shrink-0) ser cortado.
    for (const link of links) {
      const label = link.querySelector('span.min-w-0')
      expect(label).not.toBeNull()
      expect(label).toHaveClass('min-w-0', 'flex-1', 'truncate')
      const circle = link.querySelector('span.rounded-full')
      expect(circle).toHaveClass('shrink-0')
    }

    for (const link of links) {
      const icon = link.querySelector('svg')
      expect(icon).not.toBeNull()
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      expect(icon).toHaveAttribute('focusable', 'false')
      expect(icon).toHaveAttribute('viewBox', '0 0 24 24')
      expect(icon).toHaveAttribute('fill', 'none')
      expect(icon).toHaveAttribute('stroke', 'currentColor')
      expect(icon).toHaveAttribute('stroke-width', '2')
      expect(icon).toHaveAttribute('stroke-linecap', 'round')
      expect(icon).toHaveAttribute('stroke-linejoin', 'round')
    }

    const wrapper = container.querySelector('.space-y-8') as HTMLElement | null
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
    expect(
      within(wrapper as HTMLElement).getByRole('heading', {
        level: 2,
        name: 'Movimentações',
      }),
    ).toBeInTheDocument()
    expect(
      within(wrapper as HTMLElement).getByRole('button', {
        name: 'Sobre Movimentações',
      }),
    ).toBeInTheDocument()
  })

  it('primeiro item rola a página ao topo, abre o Disclosure e não chama scrollIntoView', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const user = userEvent.setup()
    renderPage()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    const firstLink = within(nav).getByRole('link', {
      name: 'Nova movimentação',
    })
    const details = document.querySelector(
      '[data-section-id="movement-form"] details',
    ) as HTMLDetailsElement
    expect(details.open).toBe(true)
    await user.click(details.querySelector('summary') as HTMLElement)
    expect(details.open).toBe(false)

    await user.click(firstLink)

    expect(details.open).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(firstLink).toHaveAttribute('aria-current', 'location')
  })

  it('primeiro item respeita prefers-reduced-motion', async () => {
    installScrollMocks()
    setReducedMotion(true)
    const user = userEvent.setup()
    renderPage()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    await user.click(
      within(nav).getByRole('link', { name: 'Nova movimentação' }),
    )
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'auto',
    })
  })

  it('item Extrato abre o Disclosure fechado e rola até o título com block start', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const user = userEvent.setup()
    renderPage()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    const extratoLink = within(nav).getByRole('link', { name: 'Extrato' })
    const section = document.querySelector(
      '[data-section-id="extrato"]',
    ) as HTMLElement
    const details = section.querySelector('details') as HTMLDetailsElement
    expect(details.open).toBe(true)
    await user.click(details.querySelector('summary') as HTMLElement)
    expect(details.open).toBe(false)

    await user.click(extratoLink)

    expect(details.open).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(scrollTo).not.toHaveBeenCalled()
    expect(section.style.scrollMarginTop).toBe(
      'calc(var(--app-header-offset, 64px) + 24px)',
    )
    expect(extratoLink).toHaveAttribute('aria-current', 'location')
  })

  it('mantém a seção ativa no cabeçalho (inclusive a 1ª no topo) e limpa ao desmontar', async () => {
    installScrollMocks()
    const setActiveSection = vi.fn()
    const user = userEvent.setup()
    const { unmount } = render(
      <AppHeaderContext.Provider
        value={{ headerOffset: 72, activeSection: null, setActiveSection }}
      >
        <MovementsPage
          service={service}
          sourcesService={sourcesService}
          planService={planService}
          deletionService={deletionService}
        />
      </AppHeaderContext.Provider>,
    )

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    // A 1ª seção é publicada no topo absoluto.
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'movement-form',
        label: 'Nova movimentação',
      })
    })

    await user.click(within(nav).getByRole('link', { name: 'Extrato' }))
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'extrato',
        label: 'Extrato',
      })
    })

    await user.click(
      within(nav).getByRole('link', { name: 'Nova movimentação' }),
    )
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'movement-form',
        label: 'Nova movimentação',
      })
    })

    await user.click(within(nav).getByRole('link', { name: 'Extrato' }))
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'extrato',
        label: 'Extrato',
      })
    })

    unmount()
    expect(setActiveSection).toHaveBeenLastCalledWith(null)
  })

  it('aplica a folga final dinâmica em Extrato, recalcula em resize e zera quando o conteúdo basta', async () => {
    const layout = installLayoutMock({
      lastSectionId: 'extrato',
      lastSectionTop: 500,
      naturalContentBottom: 700,
    })
    setWindowHeight(800)
    render(
      <AppHeaderContext.Provider
        value={{
          headerOffset: 72,
          activeSection: null,
          setActiveSection: vi.fn(),
        }}
      >
        <main>
          <MovementsPage
            service={service}
            sourcesService={sourcesService}
            planService={planService}
            deletionService={deletionService}
          />
        </main>
      </AppHeaderContext.Provider>,
    )

    const extratoSection = document.querySelector(
      '[data-section-id="extrato"]',
    ) as HTMLElement
    const formSection = document.querySelector(
      '[data-section-id="movement-form"]',
    ) as HTMLElement
    // Alvo = 72 + 24 = 96; rolagem necessária = 500 - 96 = 404; com viewport
    // 800 e conteúdo natural 700 faltam 404 + 800 - 700 = 504px.
    await waitFor(() => {
      expect(extratoSection.style.marginBottom).toBe('504px')
    })
    expect(extratoSection.style.minHeight).toBe('')
    expect(extratoSection.className).not.toContain('min-h')
    expect(formSection.style.marginBottom).toBe('')

    layout.naturalContentBottom = 2000
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(extratoSection.style.marginBottom).toBe('')
    })

    layout.naturalContentBottom = 900
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    // 404 + 800 - 900 = 304px.
    await waitFor(() => {
      expect(extratoSection.style.marginBottom).toBe('304px')
    })
  })

  it('mantém o wrapper de página em space-y-8 e adiciona uma camada aninhada space-y-10 entre o formulário e o extrato', async () => {
    renderPage()
    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="movement-form"]'),
      ).not.toBeNull()
      expect(
        document.querySelector('[data-section-id="extrato"]'),
      ).not.toBeNull()
    })
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Movimentações',
    })
    const outer = heading.closest('.space-y-8') as HTMLElement
    expect(outer).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
    const breathing = outer.querySelector('.space-y-10')
    expect(breathing).not.toBeNull()
    for (const id of ['movement-form', 'extrato']) {
      expect(
        breathing!.querySelector(`[data-section-id="${id}"]`),
      ).not.toBeNull()
    }
    expect(breathing!.contains(heading)).toBe(false)
  })
})
