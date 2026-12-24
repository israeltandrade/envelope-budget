import { render, screen, waitFor, within } from '@testing-library/react'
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
import { App } from './App'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

const originalScrollTo = Object.getOwnPropertyDescriptor(window, 'scrollTo')
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  Element.prototype,
  'scrollIntoView',
)

describe('App smoke (Fontes e planejamento)', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let scrollTo: ReturnType<typeof vi.fn>
  let scrollIntoView: ReturnType<typeof vi.fn>

  afterEach(() => {
    if (originalScrollTo !== undefined) {
      Object.defineProperty(window, 'scrollTo', originalScrollTo)
    } else {
      Reflect.deleteProperty(window, 'scrollTo')
    }
    if (originalScrollIntoView !== undefined) {
      Object.defineProperty(
        Element.prototype,
        'scrollIntoView',
        originalScrollIntoView,
      )
    } else {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
  })

  beforeEach(() => {
    scrollTo = vi.fn()
    scrollIntoView = vi.fn()
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollTo,
    })
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    })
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

  it('exibe o contexto da seção ativa no cabeçalho só fora do topo e mantém Backup limpo', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()

    const sectionsNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(
      within(sectionsNav).getByRole('link', { name: 'Receitas' }),
    )

    const indicator = await within(header).findByText('Receitas')
    expect(indicator).toHaveClass(
      'shrink-0',
      'whitespace-nowrap',
      'text-sm',
      'font-medium',
      'text-slate-600',
    )
    const separator = within(indicator).getByText('›')
    expect(separator).toHaveClass('text-slate-400')
    expect(separator).toHaveAttribute('aria-hidden', 'true')
    const title = within(header).getByRole('heading', {
      level: 1,
      name: 'Finanças por envelopes',
    })
    expect(title).toBeInTheDocument()
    expect(title.parentElement).toBe(indicator.parentElement)
    expect(title.parentElement).toHaveClass(
      'flex',
      'min-w-0',
      'items-center',
      'gap-2.5',
    )
    expect(title.parentElement).not.toHaveClass('items-baseline')

    await user.click(
      within(sectionsNav).getByRole('link', { name: 'Fontes de saldo' }),
    )
    await waitFor(() => {
      expect(within(header).queryByText(/›/)).not.toBeInTheDocument()
    })
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })

    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()
    expect(within(header).getByText('Envelope Budget')).toBeInTheDocument()
    expect(
      within(header)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fontes e planejamento', 'Movimentações', 'Dashboard', 'Backup'])
  })

  it('navega por seções em Movimentações e Dashboard, exibe o indicador fora da primeira e limpa ao trocar de aba', async () => {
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
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual(['Registrar movimentação', 'Extrato'])
    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()

    await user.click(
      within(movementsNav).getByRole('link', { name: 'Extrato' }),
    )
    const extratoIndicator = await within(header).findByText('Extrato')
    expect(extratoIndicator).toHaveClass(
      'text-sm',
      'font-medium',
      'text-slate-600',
    )
    expect(within(extratoIndicator).getByText('›')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })

    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()

    const dashboardNav = await screen.findByRole('navigation', {
      name: 'Seções do Dashboard',
    })
    expect(
      within(dashboardNav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual([
      'Resumo financeiro',
      'Previsto × Realizado',
      'Distribuição',
      'Alertas prioritários',
    ])
    expect(within(header).queryByText(/›/)).not.toBeInTheDocument()

    await user.click(
      within(dashboardNav).getByRole('link', { name: 'Distribuição' }),
    )
    const distributionIndicator =
      await within(header).findByText('Distribuição')
    expect(distributionIndicator).toHaveClass(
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
    await waitFor(() => {
      expect(within(header).queryByText(/›/)).not.toBeInTheDocument()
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
    await screen.findByText('Registrar movimentação')

    const intake = () =>
      screen.getByRole('region', { name: 'Registrar movimentação' })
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
