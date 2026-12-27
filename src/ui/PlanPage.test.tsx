import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { PlanService } from '../application/plan-service'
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
import { PlanPage } from './PlanPage'
import { SECTION_SCROLL_MARGIN_TOP } from './sectionNavigation'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('PlanPage (UI smoke)', () => {
  let service: PlanService
  let sourcesService: BalanceSourcesService
  let deletionService: DeletionService

  beforeEach(() => {
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const generateId = () => {
      nextId += 1
      return `plan-${nextId}`
    }

    service = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      {
        generateId,
        now: () => new Date(2026, 11, 9),
      },
    )
    sourcesService = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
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
    render(
      <PlanPage
        service={service}
        sourcesService={sourcesService}
        deletionService={deletionService}
      />,
    )
  }

  async function openCreateDialog(buttonName: string) {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: buttonName }))
    // Wait for dialog to appear
    await screen.findByRole('dialog')
    return user
  }

  async function addItemViaDialog(
    user: ReturnType<typeof userEvent.setup>,
    dialogTitle: string,
    name: string,
    amount: string,
    submitLabel: string,
  ) {
    const dialog = screen.getByRole('dialog', { name: dialogTitle })
    await user.type(within(dialog).getByLabelText('Nome'), name)
    await user.clear(within(dialog).getByLabelText('Valor previsto'))
    await user.type(within(dialog).getByLabelText('Valor previsto'), amount)
    await user.click(within(dialog).getByRole('button', { name: submitLabel }))
    // Wait for dialog to close
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  }

  async function addItem(
    buttonName: string,
    dialogTitle: string,
    submitLabel: string,
    name: string,
    amount: string,
  ) {
    const user = await openCreateDialog(buttonName)
    await addItemViaDialog(user, dialogTitle, name, amount, submitLabel)
  }

  function rowFor(name: string): HTMLTableRowElement {
    return screen.getByText(name).closest('tr') as HTMLTableRowElement
  }

  async function sectionRegion(name: string): Promise<HTMLElement> {
    // A disclosure content region is identified by the heading it contains
    return screen.findByRole('region', { name: new RegExp(name, 'i') })
  }

  it('creates categories and envelopes, showing totals, shares and the planned balance', async () => {
    renderPage()

    await addItem(
      'Nova receita',
      'Nova receita',
      'Adicionar receita',
      'Salário',
      '4.000,00',
    )
    await addItem(
      'Nova receita',
      'Nova receita',
      'Adicionar receita',
      'Vendas',
      '1.000,00',
    )
    await addItem(
      'Novo envelope',
      'Novo envelope',
      'Adicionar envelope',
      'Mercado',
      '1.500,00',
    )

    // Wait for tables to load and show the created items
    await screen.findByText('Salário')
    await screen.findByText('Vendas')
    await screen.findByText('Mercado')

    const receitasSection = await sectionRegion('Receitas')
    const salaryRow = within(
      within(receitasSection)
        .getByText('Salário')
        .closest('tr') as HTMLTableRowElement,
    )
    expect(salaryRow.getByText(brl(400_000))).toBeInTheDocument()
    expect(salaryRow.getByText('80,0%')).toBeInTheDocument()
    expect(salaryRow.getByText(brl(0))).toBeInTheDocument()

    const salesRow = within(
      within(receitasSection)
        .getByText('Vendas')
        .closest('tr') as HTMLTableRowElement,
    )
    expect(salesRow.getByText('20,0%')).toBeInTheDocument()

    const marketRow = within(rowFor('Mercado'))
    expect(marketRow.getByText('100,0%')).toBeInTheDocument()

    // Edit via dialog
    const user = userEvent.setup()
    await user.click(
      within(rowFor('Salário')).getByRole('button', { name: 'Editar' }),
    )
    const editDialog = await screen.findByRole('dialog', {
      name: 'Editar receita',
    })
    await user.clear(within(editDialog).getByLabelText('Valor previsto'))
    await user.type(
      within(editDialog).getByLabelText('Valor previsto'),
      '3.000,00',
    )
    await user.click(
      within(editDialog).getByRole('button', { name: 'Salvar alterações' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    // Percentages should update after editing
    expect(within(rowFor('Salário')).getByText('75,0%')).toBeInTheDocument()
    expect(within(rowFor('Vendas')).getByText('25,0%')).toBeInTheDocument()

    await user.click(
      within(rowFor('Vendas')).getByRole('button', { name: 'Arquivar' }),
    )

    // Wait for the archive confirmation dialog
    const archiveDialog = await screen.findByRole('dialog', {
      name: /Arquivar "Vendas"\?/,
    })
    expect(archiveDialog).toBeInTheDocument()

    // Confirm the archive action
    await user.click(
      within(archiveDialog).getByRole('button', { name: 'Arquivar' }),
    )

    await screen.findByText(/Itens arquivados \(1\)/)

    await user.click(screen.getByText(/Itens arquivados \(1\)/))
    // The unified list shows items with their FNT/REC/ENV pill and name.
    // "Vendas" is a Receita (REC), so it has the REC pill.
    expect(
      await screen.findByRole('row', { name: /Vendas/ }),
    ).toBeInTheDocument()

    await user.click(
      within(await screen.findByRole('row', { name: /Vendas/ })).getByRole(
        'button',
        { name: /^Desarquivar/ },
      ),
    )

    await waitFor(() => {
      expect(screen.queryByText(/Itens arquivados/)).not.toBeInTheDocument()
    })
    expect(
      within(rowFor('Vendas')).getByRole('button', { name: 'Editar' }),
    ).toBeInTheDocument()
  })

  it('shows an envelope with over-budget spending in red', async () => {
    const income = new InMemoryPlannedItemRepository()
    const envelopes = new InMemoryPlannedItemRepository()
    const transactions = new InMemoryTransactionRepository()

    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 5_000 }),
    ])
    transactions.seed([
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 7_000,
        date: '2026-12-05',
      }),
    ])

    const spendingService = new PlanService(income, envelopes, transactions, {
      generateId: () => 'unused',
      now: () => new Date(2026, 11, 9),
    })

    const sourceRepository = new InMemoryBalanceSourceRepository()
    const spendingSourcesService = new BalanceSourcesService(
      sourceRepository,
      transactions,
      { generateId: () => 'unused' },
    )
    const spendingDeletionService = new DeletionService(
      sourceRepository,
      income,
      envelopes,
      transactions,
      new InMemoryPurgeRepository(
        sourceRepository,
        income,
        envelopes,
        transactions,
      ),
    )

    render(
      <PlanPage
        service={spendingService}
        sourcesService={spendingSourcesService}
        deletionService={spendingDeletionService}
      />,
    )

    const row = await screen.findByText('Mercado')
    const rowScope = within(row.closest('tr') as HTMLTableRowElement)

    expect(rowScope.getByText(brl(7_000))).toBeInTheDocument()
    expect(rowScope.getByText(brl(5_000))).toBeInTheDocument()

    // Estouro: barra de progresso vermelha 100% com percentual 140%.
    const pct = rowScope.getByText('140,0%')
    expect(pct).toHaveClass('text-rose-600')
    const fill = pct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(fill).toHaveClass('bg-rose-600')
    expect(fill).toHaveStyle({ width: '100%' })
    // Não existe mais o texto "Acima em ..."
    expect(rowScope.queryByText('Estouro')).not.toBeInTheDocument()
    expect(rowScope.queryByText(/Estouro de/)).not.toBeInTheDocument()
  })

  it('formats percentages with one decimal and handles zero and no-ceiling rows', async () => {
    const income = new InMemoryPlannedItemRepository()
    const envelopes = new InMemoryPlannedItemRepository()
    const transactions = new InMemoryTransactionRepository()

    income.seed([
      makeIncomeCategory({
        id: 'income-zero',
        name: 'Receita zerada',
        plannedAmount: 0,
      }),
      makeIncomeCategory({
        id: 'income-no-base',
        name: 'Receita sem base',
        plannedAmount: 0,
      }),
      makeIncomeCategory({
        id: 'income-partial',
        name: 'Receita parcial',
        plannedAmount: 10_000,
      }),
    ])
    envelopes.seed([
      makeEnvelope({
        id: 'env-no-ceiling-zero',
        name: 'Envelope sem teto zerado',
        plannedAmount: 0,
      }),
      makeEnvelope({
        id: 'env-no-ceiling-spent',
        name: 'Envelope sem teto gasto',
        plannedAmount: 0,
      }),
      makeEnvelope({
        id: 'env-partial',
        name: 'Envelope parcial',
        plannedAmount: 10_000,
      }),
      makeEnvelope({
        id: 'env-exact',
        name: 'Envelope no limite',
        plannedAmount: 10_000,
      }),
    ])
    transactions.seed([
      makeTransaction({
        id: 'income-no-base-tx',
        type: 'INCOME',
        sourceId: 'source-1',
        incomeCategoryId: 'income-no-base',
        amount: 1_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 'income-partial-tx',
        type: 'INCOME',
        sourceId: 'source-1',
        incomeCategoryId: 'income-partial',
        amount: 2_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 'env-no-ceiling-spent-tx',
        type: 'EXPENSE',
        sourceId: 'source-1',
        envelopeId: 'env-no-ceiling-spent',
        amount: 500,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 'env-partial-tx',
        type: 'EXPENSE',
        sourceId: 'source-1',
        envelopeId: 'env-partial',
        amount: 2_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        id: 'env-exact-tx',
        type: 'EXPENSE',
        sourceId: 'source-1',
        envelopeId: 'env-exact',
        amount: 10_000,
        date: '2026-12-05',
      }),
    ])

    const pageService = new PlanService(income, envelopes, transactions, {
      generateId: () => 'unused',
      now: () => new Date(2026, 11, 9),
    })
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const pageSourcesService = new BalanceSourcesService(
      sourceRepository,
      transactions,
      { generateId: () => 'unused' },
    )
    const pageDeletionService = new DeletionService(
      sourceRepository,
      income,
      envelopes,
      transactions,
      new InMemoryPurgeRepository(
        sourceRepository,
        income,
        envelopes,
        transactions,
      ),
    )

    render(
      <PlanPage
        service={pageService}
        sourcesService={pageSourcesService}
        deletionService={pageDeletionService}
      />,
    )

    const progressCell = async (name: string) => {
      const row = (await screen.findByText(name)).closest('tr') as HTMLElement
      // A coluna de seleção (nova, primeira coluna) desloca o progresso para o índice 6.
      return within(row.querySelectorAll('td')[6] as HTMLElement)
    }

    const zeroIncome = await progressCell('Receita zerada')
    expect(zeroIncome.getByText('—')).toHaveClass('text-slate-500')

    const noBaseIncome = await progressCell('Receita sem base')
    const noBasePct = noBaseIncome.getByText('100,0%+')
    expect(noBasePct).toHaveClass('text-emerald-700')
    const noBaseFill = noBasePct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(noBaseFill).toHaveClass('bg-emerald-700')
    expect(noBaseFill).toHaveStyle({ width: '100%' })

    const partialIncome = await progressCell('Receita parcial')
    expect(partialIncome.getByText('20,0%')).toHaveClass('text-slate-600')

    const noCeilingZero = await progressCell('Envelope sem teto zerado')
    expect(noCeilingZero.getByText('Sem teto')).toHaveClass('text-slate-500')

    const noCeilingSpent = await progressCell('Envelope sem teto gasto')
    // Quando plannedAmount=0 mas há gasto, mostra barra 100% + 100,0%+
    const noCeilingPct = noCeilingSpent.getByText('100,0%+')
    expect(noCeilingPct).toHaveClass('text-rose-600')
    const noCeilingFill = noCeilingPct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(noCeilingFill).toHaveClass('bg-rose-600')
    expect(noCeilingFill).toHaveStyle({ width: '100%' })
    // Não existe "Sem teto" quando há gasto com planned=0
    expect(noCeilingSpent.queryByText('Sem teto')).not.toBeInTheDocument()

    const partialEnvelope = await progressCell('Envelope parcial')
    // Linha de envelope parcial: 20% do previsto (abaixo de 75%) fica neutro.
    const pct = partialEnvelope.getByText('20,0%')
    expect(pct).toHaveClass('text-slate-600')
    const fill = pct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(fill).toHaveClass('bg-slate-400')
    expect(fill).toHaveStyle({ width: '20%' })

    const exactEnvelope = await progressCell('Envelope no limite')
    const exactPct = exactEnvelope.getByText('100,0%')
    expect(exactPct).toHaveClass('text-amber-500')
    const exactFill = exactPct.parentElement?.querySelector(
      '[aria-hidden="true"]',
    ) as HTMLElement
    expect(exactFill).toHaveClass('bg-amber-500')
    expect(exactFill).toHaveStyle({ width: '100%' })
  })

  it('shows a validation error for a duplicated name', async () => {
    const user = userEvent.setup()
    await service.createEnvelope({ name: 'Mercado', plannedAmount: 0 })
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Novo envelope' }))
    const dialog = await screen.findByRole('dialog', { name: 'Novo envelope' })
    await user.type(within(dialog).getByLabelText('Nome'), 'mercado')
    await user.click(
      within(dialog).getByRole('button', { name: 'Adicionar envelope' }),
    )

    expect(
      await screen.findByText('Já existe um Envelope com esse nome.'),
    ).toBeInTheDocument()
  })

  it('shows a single unified list for archived items with FNT/REC/ENV pills', async () => {
    const source = await sourcesService.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await sourcesService.archive(source.id)
    const income = await service.createIncomeCategory({
      name: 'Salário',
      plannedAmount: 0,
    })
    await service.archiveIncomeCategory(income.id)
    const envelope = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 0,
    })
    await service.archiveEnvelope(envelope.id)

    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByText(/Itens arquivados \(3\)/))

    // The unified list shows items with FNT/REC/ENV pills.
    // Fonte, Receita and Envelope are in the same table.
    expect(
      await screen.findByRole('row', { name: /Carteira/ }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('row', { name: /Salário/ }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('row', { name: /Mercado/ }),
    ).toBeInTheDocument()
  })

  it('collapses Fontes, Receitas and Envelopes hiding the creation strip with the body', async () => {
    const user = userEvent.setup()
    renderPage()

    const cases = [
      { title: 'Fontes de saldo', action: 'Nova fonte' },
      { title: 'Receitas', action: 'Nova receita' },
      { title: 'Envelopes', action: 'Novo envelope' },
    ] as const

    for (const { title, action } of cases) {
      const details = screen
        .getByRole('heading', { level: 3, name: title })
        .closest('details') as HTMLDetailsElement
      const summary = details.querySelector('summary') as HTMLElement
      const create = screen.getByRole('button', { name: action })

      // A criação não está no cabeçalho: vive na faixa dentro do corpo colapsável.
      expect(summary.contains(create)).toBe(false)
      expect(details.contains(create)).toBe(true)

      expect(details).toHaveAttribute('open')
      await user.click(within(details).getByText('Ocultar'))

      // Recolher esconde faixa e conteúdo juntos: apenas o header permanece.
      expect(details).not.toHaveAttribute('open')
      expect(summary.textContent).toContain(title)
    }
  })
  it('renderiza o SectionNavigator com as três seções fixas e sem Itens arquivados quando vazio', () => {
    renderPage()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Fontes de saldo',
      'Receitas',
      'Envelopes',
    ])
    expect(within(nav).getByRole('link', { name: 'Receitas' })).toHaveAttribute(
      'href',
      '#income-list',
    )
  })

  it('inclui Itens arquivados no SectionNavigator apenas quando há itens arquivados', async () => {
    const income = await service.createIncomeCategory({
      name: 'Salário',
      plannedAmount: 0,
    })
    await service.archiveIncomeCategory(income.id)
    renderPage()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(
      await within(nav).findByRole('link', { name: 'Itens arquivados' }),
    ).toHaveAttribute('href', '#archived-items')
    expect(
      within(nav).getByRole('link', { name: 'Fontes de saldo' }),
    ).toBeInTheDocument()
    expect(
      within(nav).getByRole('link', { name: 'Receitas' }),
    ).toBeInTheDocument()
    expect(
      within(nav).getByRole('link', { name: 'Envelopes' }),
    ).toBeInTheDocument()
  })

  it('marca as âncoras das seções com respiro do cabeçalho e mantém o h2 no fluxo', () => {
    renderPage()
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    const wrapper = heading.closest('.space-y-8')
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
    expect(heading.closest('details')).toBeNull()

    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      const section = document.querySelector(
        `[data-section-id="${id}"]`,
      ) as HTMLElement
      expect(section).not.toBeNull()
      expect(section.style.scrollMarginTop).toBe(SECTION_SCROLL_MARGIN_TOP)
    }
  })

  it('primeiro item rola a página ao topo, abre o Disclosure e não chama scrollIntoView', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const user = userEvent.setup()
    renderPage()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const firstLink = within(nav).getByRole('link', {
      name: 'Fontes de saldo',
    })
    const details = document.querySelector(
      '[data-section-id="balance-sources-list"] details',
    ) as HTMLDetailsElement
    await user.click(details.querySelector('summary') as HTMLElement)
    expect(details.open).toBe(false)

    await user.click(firstLink)

    expect(details.open).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(firstLink).toHaveAttribute('aria-current', 'location')
    expect(window.location.hash).toBe('')
  })

  it('mantém a seção ativa no cabeçalho (inclusive a 1ª no topo) e republica ao navegar', async () => {
    installScrollMocks()
    const setActiveSection = vi.fn()
    const user = userEvent.setup()
    render(
      <AppHeaderContext.Provider
        value={{ headerOffset: 72, activeSection: null, setActiveSection }}
      >
        <PlanPage
          service={service}
          sourcesService={sourcesService}
          deletionService={deletionService}
        />
      </AppHeaderContext.Provider>,
    )
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    // A 1ª seção permanece no breadcrumb mesmo no topo absoluto.
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'balance-sources-list',
        label: 'Fontes de saldo',
      })
    })

    await user.click(within(nav).getByRole('link', { name: 'Receitas' }))
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'income-list',
        label: 'Receitas',
      })
    })

    await user.click(within(nav).getByRole('link', { name: 'Fontes de saldo' }))
    await waitFor(() => {
      expect(setActiveSection).toHaveBeenLastCalledWith({
        id: 'balance-sources-list',
        label: 'Fontes de saldo',
      })
    })
  })

  it('aplica a folga final dinâmica em Envelopes quando não há itens arquivados', async () => {
    installLayoutMock({
      lastSectionId: 'envelope-list',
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
          <PlanPage
            service={service}
            sourcesService={sourcesService}
            deletionService={deletionService}
          />
        </main>
      </AppHeaderContext.Provider>,
    )

    const envelopeSection = document.querySelector(
      '[data-section-id="envelope-list"]',
    ) as HTMLElement
    // Alvo = 72 + 24 = 96; rolagem necessária = 500 - 96 = 404; com viewport
    // 800 e conteúdo natural 700 faltam 404 + 800 - 700 = 504px.
    await waitFor(() => {
      expect(envelopeSection.style.marginBottom).toBe('504px')
    })
    expect(envelopeSection.style.minHeight).toBe('')
    expect(envelopeSection.className).not.toContain('min-h')
    expect(
      (
        document.querySelector(
          '[data-section-id="balance-sources-list"]',
        ) as HTMLElement
      ).style.marginBottom,
    ).toBe('')
    expect(
      (document.querySelector('[data-section-id="income-list"]') as HTMLElement)
        .style.marginBottom,
    ).toBe('')
    expect(
      document.querySelector('[data-section-id="archived-items"]'),
    ).toBeNull()
  })

  it('aplica a folga final dinâmica em Itens arquivados quando há arquivados, e não em Envelopes', async () => {
    const income = await service.createIncomeCategory({
      name: 'Salário',
      plannedAmount: 0,
    })
    await service.archiveIncomeCategory(income.id)
    installLayoutMock({
      lastSectionId: 'archived-items',
      lastSectionTop: 900,
      naturalContentBottom: 1000,
    })
    setWindowHeight(800)
    render(
      <main>
        <PlanPage
          service={service}
          sourcesService={sourcesService}
          deletionService={deletionService}
        />
      </main>,
    )

    await waitFor(() => {
      expect(
        document.querySelector('[data-section-id="archived-items"]'),
      ).not.toBeNull()
    })
    const archivedSection = document.querySelector(
      '[data-section-id="archived-items"]',
    ) as HTMLElement
    // Fallback 64 + 24 = 88; rolagem necessária = 900 - 88 = 812; com viewport
    // 800 e conteúdo natural 1000 faltam 812 + 800 - 1000 = 612px.
    await waitFor(() => {
      expect(archivedSection.style.marginBottom).toBe('612px')
    })
    expect(archivedSection.style.minHeight).toBe('')
    expect(archivedSection.className).not.toContain('min-h')
    expect(
      (
        document.querySelector(
          '[data-section-id="envelope-list"]',
        ) as HTMLElement
      ).style.marginBottom,
    ).toBe('')
    expect(
      await screen.findByRole('link', { name: 'Itens arquivados' }),
    ).toHaveAttribute('href', '#archived-items')
  })

  it('não aplica folga quando o conteúdo restante já permite rolar a última seção até o alvo', async () => {
    installLayoutMock({
      lastSectionId: 'envelope-list',
      lastSectionTop: 500,
      naturalContentBottom: 2000,
    })
    setWindowHeight(800)
    render(
      <main>
        <PlanPage
          service={service}
          sourcesService={sourcesService}
          deletionService={deletionService}
        />
      </main>,
    )

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: 'Fontes e planejamento',
        }),
      ).toBeInTheDocument()
    })
    const envelopeSection = document.querySelector(
      '[data-section-id="envelope-list"]',
    ) as HTMLElement
    expect(envelopeSection.style.marginBottom).toBe('')
    expect(envelopeSection.style.minHeight).toBe('')
  })

  it('abre a seleção consolidada de batch deletion e exclui itens arquivados selecionados', async () => {
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const transactionRepository = new InMemoryTransactionRepository()

    const seededSource = makeSource({
      id: 'source-carteira',
      name: 'Carteira teste',
      isArchived: true,
    })
    await sourceRepository.add(seededSource)
    const seededCategory = makeIncomeCategory({
      id: 'income-salario',
      name: 'Salário',
      isArchived: false,
    })
    await incomeRepository.add(seededCategory)
    const seededTransaction = makeTransaction({
      id: 'movement-1',
      description: 'Lançamento de teste',
      type: 'INCOME',
      amount: 2_500,
      sourceId: 'source-carteira',
      incomeCategoryId: 'income-salario',
      date: '2026-01-01',
      isArchived: true,
    })
    transactionRepository.seed([seededTransaction])

    const batchService = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId: () => 'unused', now: () => new Date(2026, 11, 9) },
    )
    const batchSourcesService = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId: () => 'unused' },
    )
    const batchDeletionService = new DeletionService(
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

    render(
      <PlanPage
        service={batchService}
        sourcesService={batchSourcesService}
        deletionService={batchDeletionService}
      />,
    )

    const user = userEvent.setup()
    // Expande a seção de Itens arquivados
    await user.click(await screen.findByText(/Itens arquivados \(1\)/))

    // Marca a linha do item arquivado
    await user.click(
      await screen.findByRole('checkbox', {
        name: 'Selecionar Carteira teste',
      }),
    )
    expect(screen.getByText('1 item selecionado')).toBeInTheDocument()

    // O botão Excluir selecionados abre o dialog consolidado
    await user.click(
      screen.getByRole('button', { name: 'Excluir selecionados' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente 1 item\?/,
    })
    expect(dialog).toHaveTextContent('Carteira teste')
    expect(dialog).toHaveTextContent(/Lançamento de teste/)
    expect(dialog).toHaveTextContent('não pode ser desfeita')

    // Confirma a exclusão em lote
    await user.click(
      screen.getByRole('button', { name: 'Excluir permanentemente' }),
    )

    // O dialog fecha e a linha arquivada foi removida
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect((await sourceRepository.listAll()).length).toBe(0)
    expect((await transactionRepository.listAll()).length).toBe(0)
  })

  it('desarquiva em lote itens arquivados FNT/REC/ENV e limpa a seleção', async () => {
    const user = userEvent.setup()
    const source = await sourcesService.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await sourcesService.archive(source.id)
    const income = await service.createIncomeCategory({
      name: 'Salário',
      plannedAmount: 1000,
    })
    await service.archiveIncomeCategory(income.id)
    const envelope = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100,
    })
    await service.archiveEnvelope(envelope.id)
    renderPage()

    await user.click(await screen.findByText(/Itens arquivados \(3\)/))
    await user.click(
      await screen.findByRole('checkbox', { name: 'Selecionar Carteira' }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Salário' }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Mercado' }),
    )

    expect(screen.getByText('3 itens selecionados')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Excluir selecionados' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Desarquivar selecionados' }),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Desarquivar selecionados' }),
    )

    await waitFor(() => {
      expect(screen.queryByText(/Itens arquivados/)).not.toBeInTheDocument()
      expect(screen.queryByText(/selecionad/)).not.toBeInTheDocument()
    })

    expect(
      (await sourcesService.list({ includeArchived: true })).every(
        ({ source: item }) => !item.isArchived,
      ),
    ).toBe(true)
    const plan = await service.getPlan()
    expect(plan.incomeCategories.every(({ item }) => !item.isArchived)).toBe(
      true,
    )
    expect(plan.envelopes.every(({ item }) => !item.isArchived)).toBe(true)
    expect(
      within(await sectionRegion('Fontes de saldo')).getByText('Carteira'),
    ).toBeInTheDocument()
  })

  it('reporta erro parcial no desarquivamento em lote e limpa a seleção', async () => {
    const user = userEvent.setup()
    const source = await sourcesService.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await sourcesService.archive(source.id)
    const envelope = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100,
    })
    await service.archiveEnvelope(envelope.id)
    vi.spyOn(service, 'unarchiveEnvelope').mockRejectedValueOnce(
      new Error('falha ao desarquivar'),
    )
    renderPage()

    await user.click(await screen.findByText(/Itens arquivados \(2\)/))
    await user.click(
      await screen.findByRole('checkbox', { name: 'Selecionar Carteira' }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Mercado' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Desarquivar selecionados' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Alguns itens não foram desarquivados: falha ao desarquivar',
    )
    await waitFor(() => {
      expect(screen.getByText(/Itens arquivados \(1\)/)).toBeInTheDocument()
      expect(screen.queryByText(/selecionad/)).not.toBeInTheDocument()
    })
    expect(
      (await sourcesService.list({ includeArchived: true })).filter(
        ({ source: item }) => item.isArchived,
      ),
    ).toHaveLength(0)
  })

  it('permite seleção múltipla e arquivamento em lote nas seções ativas com isolamento de estado', async () => {
    const user = userEvent.setup()
    await service.createIncomeCategory({ name: 'Salário', plannedAmount: 1000 })
    await service.createIncomeCategory({ name: 'Bônus', plannedAmount: 500 })
    renderPage()

    const receitasSection = await sectionRegion('Receitas')

    await within(receitasSection).findByText('Salário')
    await within(receitasSection).findByText('Bônus')

    // Marca as duas receitas
    await user.click(
      within(receitasSection).getByRole('checkbox', {
        name: 'Selecionar Salário',
      }),
    )
    await user.click(
      within(receitasSection).getByRole('checkbox', {
        name: 'Selecionar Bônus',
      }),
    )

    expect(screen.getByText('2 itens selecionados')).toBeInTheDocument()

    // Clica em "Arquivar selecionados"
    await user.click(
      within(receitasSection).getByRole('button', {
        name: 'Arquivar selecionados',
      }),
    )

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Salário')
    expect(dialog).toHaveTextContent('Bônus')

    // Confirma o arquivamento
    await user.click(within(dialog).getByRole('button', { name: 'Arquivar' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    // Os itens saem da lista ativa e a seleção é limpa
    await waitFor(() => {
      expect(
        within(receitasSection).queryByText('Salário'),
      ).not.toBeInTheDocument()
      expect(
        within(receitasSection).queryByText('Bônus'),
      ).not.toBeInTheDocument()
    })
    expect(screen.queryByText('2 itens selecionados')).not.toBeInTheDocument()
  })

  it('marca o cabeçalho como indeterminado por seção conforme a seleção da página', async () => {
    const user = userEvent.setup()
    await sourcesService.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await sourcesService.create({
      name: 'Banco',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await service.createIncomeCategory({ name: 'Salário', plannedAmount: 1000 })
    await service.createIncomeCategory({ name: 'Bônus', plannedAmount: 500 })
    const mercado = await service.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100,
    })
    await service.archiveEnvelope(mercado.id)
    const lazer = await service.createEnvelope({
      name: 'Lazer',
      plannedAmount: 200,
    })
    await service.archiveEnvelope(lazer.id)
    await service.createEnvelope({ name: 'Transporte', plannedAmount: 150 })
    renderPage()

    const fontes = await sectionRegion('Fontes de saldo')
    const receitas = await sectionRegion('Receitas')
    const envelopes = await sectionRegion('Envelopes')

    const fontesHeader = within(fontes).getByRole('checkbox', {
      name: /Selecionar todas as Fontes de saldo/i,
    }) as HTMLInputElement
    const receitasHeader = within(receitas).getByRole('checkbox', {
      name: /Selecionar todas as Receitas/i,
    }) as HTMLInputElement
    const envelopesHeader = within(envelopes).getByRole('checkbox', {
      name: /Selecionar todos os Envelopes/i,
    }) as HTMLInputElement

    for (const header of [fontesHeader, receitasHeader, envelopesHeader]) {
      expect(header).not.toBeChecked()
      expect(header.indeterminate).toBe(false)
    }

    // Uma de duas Receitas: cabeçalho de Receitas fica indeterminado.
    await user.click(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Salário' }),
    )
    expect(receitasHeader).not.toBeChecked()
    expect(receitasHeader.indeterminate).toBe(true)
    expect(fontesHeader.indeterminate).toBe(false)
    expect(envelopesHeader.indeterminate).toBe(false)

    // Todas as Receitas: cabeçalho marcado, não indeterminado.
    await user.click(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Bônus' }),
    )
    expect(receitasHeader).toBeChecked()
    expect(receitasHeader.indeterminate).toBe(false)

    // Uma de duas Fontes: cabeçalho de Fontes indeterminado sem afetar Receitas.
    await user.click(
      within(fontes).getByRole('checkbox', {
        name: /Selecionar Fonte de saldo: Carteira/i,
      }),
    )
    expect(fontesHeader).not.toBeChecked()
    expect(fontesHeader.indeterminate).toBe(true)
    expect(receitasHeader).toBeChecked()
    expect(envelopesHeader.indeterminate).toBe(false)

    // Itens arquivados: uma de duas linhas deixa o cabeçalho indeterminado.
    await user.click(await screen.findByText(/Itens arquivados \(2\)/))
    const arquivados = await sectionRegion('Itens arquivados')
    const arquivadosHeader = within(arquivados).getByRole('checkbox', {
      name: 'Select all on this page',
    }) as HTMLInputElement
    expect(arquivadosHeader).not.toBeChecked()
    expect(arquivadosHeader.indeterminate).toBe(false)

    await user.click(
      within(arquivados).getByRole('checkbox', { name: 'Selecionar Mercado' }),
    )
    expect(arquivadosHeader).not.toBeChecked()
    expect(arquivadosHeader.indeterminate).toBe(true)
    expect(receitasHeader).toBeChecked()
    expect(fontesHeader.indeterminate).toBe(true)
  })

  it('isola a seleção entre Fontes de saldo, Receitas, Envelopes e Itens arquivados', async () => {
    const user = userEvent.setup()
    await sourcesService.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    await service.createIncomeCategory({ name: 'Salário', plannedAmount: 1000 })
    await service.createEnvelope({ name: 'Mercado', plannedAmount: 100 })
    const bonus = await service.createIncomeCategory({
      name: 'Bônus',
      plannedAmount: 500,
    })
    await service.archiveIncomeCategory(bonus.id)
    renderPage()

    const fontes = await sectionRegion('Fontes de saldo')
    const receitas = await sectionRegion('Receitas')
    const envelopes = await sectionRegion('Envelopes')

    await user.click(
      within(fontes).getByRole('checkbox', {
        name: /Selecionar Fonte de saldo: Carteira/i,
      }),
    )
    expect(within(fontes).getByText('1 item selecionado')).toBeInTheDocument()
    expect(within(receitas).queryByText(/selecionad/)).not.toBeInTheDocument()
    expect(within(envelopes).queryByText(/selecionad/)).not.toBeInTheDocument()

    await user.click(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Salário' }),
    )
    expect(within(receitas).getByText('1 item selecionado')).toBeInTheDocument()
    expect(within(fontes).getByText('1 item selecionado')).toBeInTheDocument()
    expect(within(envelopes).queryByText(/selecionad/)).not.toBeInTheDocument()

    await user.click(await screen.findByText(/Itens arquivados \(1\)/))
    await user.click(
      await screen.findByRole('checkbox', { name: 'Selecionar Bônus' }),
    )
    const arquivadosBar = screen.getByRole('region', {
      name: 'Seleção de itens arquivados',
    })
    expect(
      within(arquivadosBar).getByText('1 item selecionado'),
    ).toBeInTheDocument()
    expect(within(fontes).getByText('1 item selecionado')).toBeInTheDocument()
    expect(within(receitas).getByText('1 item selecionado')).toBeInTheDocument()

    // Limpar apenas Receitas preserva Fontes e Itens arquivados.
    await user.click(
      within(receitas).getByRole('button', { name: 'Limpar seleção' }),
    )
    expect(within(receitas).queryByText(/selecionad/)).not.toBeInTheDocument()
    expect(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Salário' }),
    ).not.toBeChecked()
    expect(within(fontes).getByText('1 item selecionado')).toBeInTheDocument()
    expect(
      within(fontes).getByRole('checkbox', {
        name: /Selecionar Fonte de saldo: Carteira/i,
      }),
    ).toBeChecked()
    expect(
      within(arquivadosBar).getByText('1 item selecionado'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: 'Selecionar Bônus' }),
    ).toBeChecked()
  })

  it('limpa a seleção quando o item selecionado sai da lista ativa após refetch', async () => {
    const user = userEvent.setup()
    await service.createIncomeCategory({ name: 'Salário', plannedAmount: 1000 })
    await service.createIncomeCategory({ name: 'Bônus', plannedAmount: 500 })
    renderPage()

    const receitas = await sectionRegion('Receitas')
    await user.click(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Salário' }),
    )
    expect(within(receitas).getByText('1 item selecionado')).toBeInTheDocument()

    const salarioRow = within(receitas)
      .getByText('Salário')
      .closest('tr') as HTMLTableRowElement
    await user.click(
      within(salarioRow).getByRole('button', { name: 'Arquivar' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Arquivar' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(within(receitas).queryByText('Salário')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(within(receitas).queryByText(/selecionad/)).not.toBeInTheDocument()
    })
    expect(
      within(receitas).getByRole('checkbox', { name: 'Selecionar Bônus' }),
    ).not.toBeChecked()
  })

  it('mantém o wrapper de página em space-y-8 e adiciona uma camada aninhada space-y-10 entre os cartões de seção', () => {
    renderPage()
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })
    const outer = heading.closest('.space-y-8') as HTMLElement
    expect(outer).toHaveClass('space-y-8', 'pb-24', 'min-[1872px]:pb-0')
    const breathing = outer.querySelector('.space-y-10')
    expect(breathing).not.toBeNull()
    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      expect(
        breathing!.querySelector(`[data-section-id="${id}"]`),
      ).not.toBeNull()
    }
    expect(breathing!.contains(heading)).toBe(false)
  })
})
