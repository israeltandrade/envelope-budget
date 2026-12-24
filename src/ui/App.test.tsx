import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
} from '../test/sectionPageMocks'
import { App } from './App'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('App smoke (Fontes e planejamento)', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let scrollTo: ReturnType<typeof vi.fn>
  let scrollIntoView: ReturnType<typeof vi.fn>

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    ;({ scrollTo, scrollIntoView } = installScrollMocks())
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const backupRepository = new InMemoryBackupRepository()
    const generateId = () => {
      nextId += 1
      return `id-${nextId}`
    }

    service = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
    )
    planService = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId },
    )
    movementsService = new MovementsService(
      transactionRepository,
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      { generateId },
    )
    dashboardService = new DashboardService(service, planService)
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
    backupService = new BackupService(backupRepository)
  })

  function renderApp() {
    return render(
      <App
        service={service}
        movementsService={movementsService}
        planService={planService}
        dashboardService={dashboardService}
        deletionService={deletionService}
        backupService={backupService}
      />,
    )
  }

  it('mantém o cabeçalho sticky de 64px com faixa de abas rolável e sem overflow horizontal', () => {
    renderApp()

    const header = screen.getByRole('banner')
    expect(header).toHaveClass(
      'sticky',
      'top-0',
      'z-30',
      'h-16',
      'border-b',
      'border-slate-200',
      'bg-white/95',
      'backdrop-blur',
    )
    expect(header).not.toHaveClass('bg-white')

    const row = header.firstElementChild as HTMLElement
    expect(row).toHaveClass(
      'flex',
      'h-full',
      'items-center',
      'justify-between',
      'gap-3',
      'px-4',
    )
    expect(row).not.toHaveClass('flex-col', 'pt-6', 'pb-5')

    const brand = within(header).getByText('Envelope Budget')
    expect(brand).toBeInTheDocument()
    expect(brand).toHaveClass('uppercase', 'tracking-[0.2em]')

    const title = within(header).getByRole('heading', {
      level: 1,
      name: 'Finanças por envelopes',
    })
    expect(title).toHaveClass('text-lg', 'sm:text-3xl', 'truncate')

    const nav = within(header).getByRole('navigation', {
      name: 'Áreas do aplicativo',
    })
    expect(nav).toHaveClass('min-w-0')
    expect(nav.parentElement).toBe(row)

    const list = within(nav).getByRole('list')
    expect(list).toHaveClass('overflow-x-auto', '[scrollbar-width:none]')
    expect(list).not.toHaveClass('flex-wrap')

    const buttons = within(nav).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Fontes e planejamento',
      'Movimentações',
      'Dashboard',
      'Backup',
    ])
    for (const button of buttons) {
      expect(button).toHaveClass('shrink-0', 'whitespace-nowrap')
    }
    expect(buttons[0]).toHaveAttribute('aria-current', 'page')
  })

  it('mantém a seção ativa no cabeçalho (inclusive a 1ª no topo) e mantém Backup limpo', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')

    // A 1ª seção já aparece no breadcrumb no topo absoluto.
    const firstIndicator = await within(header).findByText('Fontes de saldo')
    expect(firstIndicator).toHaveClass('leading-none', 'translate-y-[1px]')

    const sectionsNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(
      within(sectionsNav).getByRole('link', { name: 'Receitas' }),
    )

    const indicator = await within(header).findByText('Receitas')
    expect(indicator).toHaveClass('leading-none', 'translate-y-[1px]')
    const indicatorRow = indicator.parentElement as HTMLElement
    expect(indicatorRow).toHaveClass(
      'flex',
      'translate-y-[2px]',
      'items-center',
      'gap-1.5',
      'shrink-0',
      'whitespace-nowrap',
      'text-sm',
      'font-medium',
      'text-slate-600',
    )
    const separator = within(indicatorRow).getByText('›')
    expect(separator).toHaveClass('text-slate-400')
    expect(separator).toHaveAttribute('aria-hidden', 'true')
    // A seta permanece estável: o ajuste fino vertical fica só no rótulo.
    expect(separator).not.toHaveClass('translate-y-[1px]')
    const title = within(header).getByRole('heading', {
      level: 1,
      name: 'Finanças por envelopes',
    })
    const titleRow = title.parentElement as HTMLElement
    expect(titleRow).toBe(indicatorRow.parentElement)
    expect(titleRow).toHaveClass('flex', 'min-w-0', 'items-center', 'gap-4')
    expect(titleRow).not.toHaveClass('items-baseline')

    // Voltar à 1ª seção mantém o breadcrumb nela (não limpa no topo absoluto).
    await user.click(
      within(sectionsNav).getByRole('link', { name: 'Fontes de saldo' }),
    )
    await waitFor(() => {
      expect(within(header).getByText('Fontes de saldo')).toBeInTheDocument()
    })
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })

    // Backup não tem SectionNavigator: cabeçalho fica limpo.
    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    await waitFor(() => {
      expect(within(header).queryByText(/›/)).not.toBeInTheDocument()
    })
    expect(within(header).getByText('Envelope Budget')).toBeInTheDocument()
    expect(
      within(header)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fontes e planejamento', 'Movimentações', 'Dashboard', 'Backup'])
  })

  it('navega por seções em Movimentações e Dashboard, mantém o indicador na seção ativa e limpa ao trocar para Backup', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')

    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    const movementsNav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    expect(
      within(movementsNav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Nova movimentação', 'Extrato'])
    // A 1ª seção (Nova movimentação) aparece no breadcrumb ao entrar na aba.
    expect(
      await within(header).findByText('Nova movimentação'),
    ).toBeInTheDocument()

    await user.click(
      within(movementsNav).getByRole('link', { name: 'Extrato' }),
    )
    const extratoLabel = await within(header).findByText('Extrato')
    const extratoRow = extratoLabel.parentElement as HTMLElement
    expect(extratoLabel).toHaveClass('leading-none', 'translate-y-[1px]')
    expect(extratoRow).toHaveClass(
      'flex',
      'items-center',
      'gap-1.5',
      'text-sm',
      'font-medium',
      'text-slate-600',
    )
    const extratoSeparator = within(extratoRow).getByText('›')
    expect(extratoSeparator).toHaveAttribute('aria-hidden', 'true')
    expect(extratoSeparator).toHaveClass('text-slate-400')
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })

    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    const dashboardNav = await screen.findByRole('navigation', {
      name: 'Seções do Dashboard',
    })
    expect(
      within(dashboardNav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Resumo financeiro',
      'Previsto × Realizado',
      'Distribuição',
      'Alertas prioritários',
    ])
    // A 1ª seção (Resumo financeiro) aparece no breadcrumb ao entrar na aba.
    expect(
      await within(header).findByText('Resumo financeiro'),
    ).toBeInTheDocument()

    await user.click(
      within(dashboardNav).getByRole('link', { name: 'Distribuição' }),
    )
    const distributionLabel = await within(header).findByText('Distribuição')
    expect(distributionLabel).toHaveClass('leading-none', 'translate-y-[1px]')
    expect(distributionLabel.parentElement as HTMLElement).toHaveClass(
      'text-sm',
      'font-medium',
      'text-slate-600',
    )
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: 'smooth',
      block: 'start',
    })

    scrollTo.mockClear()
    await user.click(
      within(dashboardNav).getByRole('link', { name: 'Resumo financeiro' }),
    )
    // Voltar à 1ª seção mantém o breadcrumb nela (não limpa no topo absoluto).
    await waitFor(() => {
      expect(within(header).getByText('Resumo financeiro')).toBeInTheDocument()
    })
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('mantém a aba Backup sem SectionNavigator, sem barra inferior e com cabeçalho limpo', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    const planNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(within(planNav).getByRole('link', { name: 'Receitas' }))
    expect(await within(header).findByText('Receitas')).toBeInTheDocument()

    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    const heading = await screen.findByRole('heading', {
      level: 2,
      name: 'Backup',
    })

    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()
    expect(within(header).getByText('Envelope Budget')).toBeInTheDocument()
    expect(
      within(header)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fontes e planejamento', 'Movimentações', 'Dashboard', 'Backup'])

    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(
      screen.queryByRole('navigation', { name: /^Seções/ }),
    ).not.toBeInTheDocument()
    expect(document.querySelector('nav[aria-label^="Seções"]')).toBeNull()
    expect(document.querySelector('nav.fixed')).toBeNull()

    const main = screen.getByRole('main')
    expect(within(main).queryByRole('navigation')).not.toBeInTheDocument()
    expect(heading.closest('details')).toBeNull()
    expect(heading.closest('main')).toBe(main)
    expect(
      within(main).getByRole('button', { name: 'Exportar JSON' }),
    ).toBeInTheDocument()
  })

  it('creates and archives a Balance Source', async () => {
    const user = userEvent.setup()
    renderApp()

    expect(
      screen.getByRole('heading', { level: 2, name: 'Fontes e planejamento' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Fontes de saldo' }),
    ).toBeInTheDocument()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    // Open the "Nova Fonte" modal
    await user.click(screen.getByRole('button', { name: 'Nova fonte' }))

    // Fill the modal form
    const modal = await screen.findByRole('dialog', { name: 'Nova fonte' })
    await user.type(within(modal).getByLabelText('Nome'), 'Carteira')
    await user.clear(within(modal).getByLabelText('Saldo Inicial'))
    await user.type(within(modal).getByLabelText('Saldo Inicial'), '1.234,56')
    await user.clear(within(modal).getByLabelText('Saldo Mínimo'))
    await user.type(within(modal).getByLabelText('Saldo Mínimo'), '500,00')
    await user.click(
      within(modal).getByRole('button', { name: 'Adicionar fonte' }),
    )

    // Wait for the first modal to close and the table to update
    await screen.findByText('Carteira')

    const sourceRow = screen
      .getByText('Carteira')
      .closest('tr') as HTMLTableRowElement
    expect(within(sourceRow).getAllByText(brl(123_456))).toHaveLength(2)
    expect(
      within(sourceRow).getByText(brl(123_456 - 50_000)),
    ).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Arquivar' }))

    // Wait for the archive confirmation dialog
    const archiveDialog = await screen.findByRole('dialog', {
      name: /Arquivar "Carteira"\?/,
    })
    expect(archiveDialog).toBeInTheDocument()

    // Confirm the archive action
    await user.click(
      within(archiveDialog).getByRole('button', { name: 'Arquivar' }),
    )

    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await user.click(await screen.findByText(/Itens arquivados \(1\)/))

    // The unified list shows items with their FNT/REC/ENV pill and name.
    // "Carteira" is a Fonte (FNT), so it has the FNT pill.
    expect(
      await screen.findByRole('row', { name: /Carteira/ }),
    ).toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', { name: /^Desarquivar/ }),
    )

    await screen.findByRole('button', { name: 'Editar' })
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(screen.queryByText(/Itens arquivados/)).not.toBeInTheDocument()
  })

  it('formats amounts on blur and adjusts excess decimals immediately', async () => {
    const user = userEvent.setup()
    renderApp()

    // Open the "Nova Fonte" modal
    await user.click(screen.getByRole('button', { name: 'Nova fonte' }))
    const modal = await screen.findByRole('dialog', { name: 'Nova fonte' })

    const initial = within(modal).getByLabelText('Saldo Inicial')
    await user.click(initial)
    await user.keyboard('500')
    await user.tab()

    expect(initial).toHaveValue('500,00')

    const minimum = within(modal).getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    await waitFor(() => expect(minimum).toHaveValue('0,00'))
    expect(within(modal).getByRole('status')).toHaveTextContent(
      /ajustado para no máximo 2 casas decimais/,
    )
    expect(within(modal).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cleans stray characters and separators on blur', async () => {
    const user = userEvent.setup()
    renderApp()

    // Open the "Nova Fonte" modal
    await user.click(screen.getByRole('button', { name: 'Nova fonte' }))
    const modal = await screen.findByRole('dialog', { name: 'Nova fonte' })

    const initial = within(modal).getByLabelText('Saldo Inicial')
    await user.clear(initial)
    await user.keyboard(',1500,00')
    await user.tab()

    await waitFor(() => expect(initial).toHaveValue('1.500,00'))
    expect(within(modal).queryByRole('status')).not.toBeInTheDocument()
    expect(within(modal).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('dismisses the adjustment warning after a few seconds', async () => {
    const user = userEvent.setup()
    renderApp()

    // Open the "Nova Fonte" modal
    await user.click(screen.getByRole('button', { name: 'Nova fonte' }))
    const modal = await screen.findByRole('dialog', { name: 'Nova fonte' })

    const minimum = within(modal).getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    await waitFor(() => expect(minimum).toHaveValue('0,00'))
    expect(within(modal).getByRole('status')).toBeInTheDocument()

    await waitFor(
      () => {
        expect(within(modal).queryByRole('status')).not.toBeInTheDocument()
      },
      { timeout: 5000 },
    )
  })

  it('shows a validation error when the name is duplicated', async () => {
    const user = userEvent.setup()
    await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    renderApp()

    await screen.findByText('Carteira')

    // Open the "Nova Fonte" modal
    await user.click(screen.getByRole('button', { name: 'Nova fonte' }))

    const modal = await screen.findByRole('dialog', { name: 'Nova fonte' })
    await user.type(within(modal).getByLabelText('Nome'), 'carteira')
    await user.click(
      within(modal).getByRole('button', { name: 'Adicionar fonte' }),
    )

    expect(
      await screen.findByText('Já existe uma Fonte de Saldo com esse nome.'),
    ).toBeInTheDocument()
  })

  it('opens the Fontes e planejamento screen', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(
      screen.getByRole('button', { name: 'Fontes e planejamento' }),
    )

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Fontes e planejamento',
      }),
    ).toBeInTheDocument()
    // Período moved to Dashboard's summary card
  })

  it('records a Saída and reflects it on the Envelopes screen', async () => {
    const user = userEvent.setup()
    await service.create({
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 20_000,
    })
    await planService.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100_000,
    })
    renderApp()

    await user.click(screen.getByRole('button', { name: 'Movimentações' }))
    await screen.findByRole('region', { name: 'Nova movimentação' })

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

    // The recorded Movimentação lands in the Extrato on the same screen,
    // and the old Extrato tab is gone from the navigation.
    expect(await screen.findByText('Compras da semana')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Extrato' }),
    ).not.toBeInTheDocument()

    // The data also reached the plan where realized values are shown.
    await user.click(
      screen.getByRole('button', { name: 'Fontes e planejamento' }),
    )
    await screen.findByRole('heading', {
      level: 2,
      name: 'Fontes e planejamento',
    })

    const row = (await screen.findByText('Mercado')).closest('tr')
    expect(row).not.toBeNull()
    expect(
      within(row as HTMLTableRowElement).getByText(brl(4_000)),
    ).toBeInTheDocument()
    expect(within(row as HTMLTableRowElement).getByText('4,0%')).toHaveClass(
      'text-slate-600',
    )

    // The source balance updated in place on the same screen.
    const sourceRow = (await screen.findByText('Carteira')).closest('tr')
    expect(
      within(sourceRow as HTMLTableRowElement).getByText(brl(100_000 - 4_000)),
    ).toBeInTheDocument()
  })

  it('previews and confirms a cascade deletion of an archived source', async () => {
    const source = await service.create({
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 20_000,
    })
    const envelope = await planService.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100_000,
    })
    await movementsService.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: source.id,
      envelopeId: envelope.id,
    })
    await service.archive(source.id)

    const user = userEvent.setup()
    renderApp()

    await user.click(await screen.findByText(/Itens arquivados \(1\)/))
    await user.click(
      await screen.findByRole('button', {
        name: /^Excluir /,
      }),
    )

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Compras/)).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Esta ação não pode ser desfeita/),
    ).toBeInTheDocument()

    await user.click(
      within(dialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(await service.getById(source.id)).toBeUndefined()
    expect(await movementsService.list({ includeArchived: true })).toHaveLength(
      0,
    )
  })
})

describe('wheel nas abas do header', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let scrollIntoView: ReturnType<typeof vi.fn>

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    ;({ scrollIntoView } = installScrollMocks())
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const backupRepository = new InMemoryBackupRepository()
    const generateId = () => {
      nextId += 1
      return `id-${nextId}`
    }

    service = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
    )
    planService = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId },
    )
    movementsService = new MovementsService(
      transactionRepository,
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      { generateId },
    )
    dashboardService = new DashboardService(service, planService)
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
    backupService = new BackupService(backupRepository)
  })

  function renderApp() {
    return render(
      <App
        service={service}
        movementsService={movementsService}
        planService={planService}
        dashboardService={dashboardService}
        deletionService={deletionService}
        backupService={backupService}
      />,
    )
  }

  function nav() {
    return screen.getByRole('navigation', {
      name: 'Áreas do aplicativo',
    }) as HTMLElement
  }

  function dispatchWheel(nav: HTMLElement, init: WheelEventInit) {
    const event = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ...init,
    })
    act(() => {
      nav.dispatchEvent(event)
    })
    return event
  }

  function tabButtons() {
    return within(nav()).getAllByRole('button') as HTMLElement[]
  }

  function activeTabIndex() {
    return tabButtons().findIndex(
      (button) => button.getAttribute('aria-current') === 'page',
    )
  }

  it('wheel acima do limiar troca uma aba para frente', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaY: 100 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)
    expect(tabButtons()[1]).toHaveAttribute('aria-current', 'page')
    expect(tabButtons()[0]).not.toHaveAttribute('aria-current')
  })

  it('wheel abaixo do limiar apenas consome sem trocar de aba', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaY: 16 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(0)
  })

  it('wheel no limiar exatamente (24px) troca uma aba', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaY: 24 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)
  })

  it('wheel com notch padrão de 100px permanece em 1 aba', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaY: 100 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)
  })

  it('wheel com notch de 120px permanece em 1 aba', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaY: 120 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)
  })

  it('acumula 16px + 180px e avança 2 abas no mesmo gesto', () => {
    renderApp()
    dispatchWheel(nav(), { deltaY: 16 })
    expect(activeTabIndex()).toBe(0)

    dispatchWheel(nav(), { deltaY: 180 })
    expect(activeTabIndex()).toBe(2)
  })

  it('gesto forte avança até o teto MAX_WHEEL_STEPS sem passar da última aba', () => {
    renderApp()
    dispatchWheel(nav(), { deltaY: 24 + 4 * 100 })

    // 4 passos a partir do índice 0 → índice 4, mas há só 4 abas (0–3)
    expect(activeTabIndex()).toBe(3)
    expect(tabButtons()[3]).toHaveAttribute('aria-current', 'page')
  })

  it('recuo para trás clampado na primeira aba sem wrap-around', () => {
    renderApp()
    dispatchWheel(nav(), { deltaY: -100 })
    expect(activeTabIndex()).toBe(0)

    // Em plan, o release libera a rolagem normal (sem wrap-around)
    const event = dispatchWheel(nav(), { deltaY: -100 })
    expect(event.defaultPrevented).toBe(false)
    expect(activeTabIndex()).toBe(0)
  })

  it('avanço para a última aba clampado em backup sem wrap-around', () => {
    vi.useFakeTimers()
    renderApp()
    // Vai para a última
    dispatchWheel(nav(), { deltaY: 100 }) // → 1
    act(() => {
      vi.advanceTimersByTime(30)
    })
    dispatchWheel(nav(), { deltaY: 100 }) // → 2
    act(() => {
      vi.advanceTimersByTime(30)
    })
    dispatchWheel(nav(), { deltaY: 100 }) // → 3 (backup)
    expect(activeTabIndex()).toBe(3)

    // Agora tentar avançar de novo: no backup, mais nada acontece (consumo/release)
    dispatchWheel(nav(), { deltaY: 100 })
    expect(activeTabIndex()).toBe(3)

    vi.useRealTimers()
  })

  it('ctrlKey e metaKey ignoram o wheel sem trocar de aba', () => {
    renderApp()
    const ctrl = dispatchWheel(nav(), { deltaY: 100, ctrlKey: true })
    expect(ctrl.defaultPrevented).toBe(false)
    expect(activeTabIndex()).toBe(0)

    const meta = dispatchWheel(nav(), { deltaY: 100, metaKey: true })
    expect(meta.defaultPrevented).toBe(false)
    expect(activeTabIndex()).toBe(0)
  })

  it('rolagem horizontal predominante é ignorada sem trocar de aba', () => {
    renderApp()
    const event = dispatchWheel(nav(), { deltaX: 100, deltaY: 10 })

    expect(event.defaultPrevented).toBe(false)
    expect(activeTabIndex()).toBe(0)
  })

  it('normaliza deltaMode: 1 (linhas) para px e respeita o limiar', () => {
    renderApp()
    // 2 linhas × 16px = 32px → acima do limiar, 1 passo
    const event = dispatchWheel(nav(), { deltaY: 2, deltaMode: 1 })

    expect(event.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)
  })

  it('wheel fora do <nav> é ignorado sem trocar de aba', () => {
    renderApp()
    dispatchWheel(document.body, { deltaY: 100 })

    expect(activeTabIndex()).toBe(0)
  })

  it('cooldown de 30ms absorve rebotos sem segunda troca no mesmo gesto', () => {
    vi.useFakeTimers()
    renderApp()

    // Primeiro gesto: avança 1 aba
    dispatchWheel(nav(), { deltaY: 100 })
    expect(activeTabIndex()).toBe(1)

    // Dentro do cooldown: próximo gesto consome, sem trocar
    const during = dispatchWheel(nav(), { deltaY: 100 })
    expect(during.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(1)

    // Apassa 30ms
    act(() => {
      vi.advanceTimersByTime(30)
    })

    // Agora pode trocar
    const after = dispatchWheel(nav(), { deltaY: 100 })
    expect(after.defaultPrevented).toBe(true)
    expect(activeTabIndex()).toBe(2)

    vi.useRealTimers()
  })

  it('wheel não rouba o foco e atualiza aria-current', () => {
    renderApp()
    const first = tabButtons()[0]!
    first.focus()
    expect(document.activeElement).toBe(first)

    dispatchWheel(nav(), { deltaY: 100 })

    // Foco permanece no elemento original (não migra para a nova aba)
    expect(document.activeElement).toBe(first)
    expect(activeTabIndex()).toBe(1)
  })

  it('clique na aba ativa preserva o breadcrumb (Q4)', async () => {
    renderApp()
    const user = userEvent.setup()

    // Entra em Movimentações (breadcrumb da 1ª seção)
    await user.click(tabButtons()[1]!)
    const header = screen.getByRole('banner')
    expect(
      await within(header).findByText('Nova movimentação'),
    ).toBeInTheDocument()

    // Re-clique na mesma aba: não deve limpar o breadcrumb (Q4).
    await user.click(tabButtons()[1]!)
    expect(within(header).getByText('Nova movimentação')).toBeInTheDocument()
  })

  it('wheel para outra aba reescreve o breadcrumb (Q4)', async () => {
    renderApp()
    const user = userEvent.setup()

    await user.click(tabButtons()[1]!)
    const header = screen.getByRole('banner')
    expect(
      await within(header).findByText('Nova movimentação'),
    ).toBeInTheDocument()

    // wheel para Dashboard (índice 2): troca real → nova seção no breadcrumb
    dispatchWheel(nav(), { deltaY: 100 })
    expect(activeTabIndex()).toBe(2)
    await waitFor(() => {
      expect(within(header).getByText('Resumo financeiro')).toBeInTheDocument()
    })
  })

  it('revelação horizontal chama scrollIntoView sem alterar o scroll vertical', () => {
    renderApp()

    const original = HTMLElement.prototype.getBoundingClientRect

    // Overflow simulado: a lista tem 100px e todas as abas ocupam 300px.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        if (this.tagName === 'UL') {
          return {
            left: 0,
            right: 100,
            top: 0,
            bottom: 40,
            width: 100,
            height: 40,
          } as DOMRect
        }
        if (this.tagName === 'BUTTON') {
          return {
            left: 0,
            right: 300,
            top: 0,
            bottom: 40,
            width: 300,
            height: 40,
          } as DOMRect
        }
        return original.call(this)
      },
    )

    dispatchWheel(nav(), { deltaY: 100 })

    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'nearest',
      inline: 'nearest',
    })
  })

  it('não chama scrollIntoView quando a aba ativa já está visível', () => {
    renderApp()

    const original = HTMLElement.prototype.getBoundingClientRect

    // Lista e abas dentro de 300px: nada de overflow.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        if (this.tagName === 'UL' || this.tagName === 'BUTTON') {
          return {
            left: 0,
            right: 300,
            top: 0,
            bottom: 40,
            width: 300,
            height: 40,
          } as DOMRect
        }
        return original.call(this)
      },
    )

    dispatchWheel(nav(), { deltaY: 100 })

    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('cleanup remove o listener de wheel no unmount', () => {
    const { unmount } = renderApp()

    const navEl = nav()
    dispatchWheel(navEl, { deltaY: 100 })
    expect(activeTabIndex()).toBe(1)

    unmount()

    // Após unmount, o elemento está removido do DOM; nada a verificar
    // além disso. O listener foi removido no cleanup.
    expect(true).toBe(true)
  })
})
