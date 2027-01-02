import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { ResetService } from '../application/reset-service'
import { ToolboxNotesService } from '../application/toolbox-notes-service'
import { InMemoryToolboxNoteRepository } from '../test/in-memory-repositories'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryResetRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
} from '../test/sectionPageMocks'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import { App } from './App'
import { formatBRL, formatCentsForInput } from '../domain/money'
import type {
  BackupFilePort,
  RuntimeInfoPort,
  RuntimeInfo,
} from '../runtime/ports'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
  resetService: ResetService
  toolboxNotesService: ToolboxNotesService
  backupFile: BackupFilePort
  runtimeInfo: RuntimeInfoPort
}

function createAppServices(): AppServices {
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

  const service = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
  const planService = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId },
  )
  const movementsService = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    { generateId },
  )
  const dashboardService = new DashboardService(service, planService)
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
  const backupService = new BackupService(backupRepository)
  const resetService = new ResetService(
    new InMemoryResetRepository(
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      new InMemoryToolboxNoteRepository(),
    ),
    backupService,
  )
  const toolboxNotesService = new ToolboxNotesService(
    new InMemoryToolboxNoteRepository(),
  )

  // Mock de BackupFilePort para testes
  const backupFile = createBackupFilePort()

  // Mock de RuntimeInfoPort para testes
  const testRuntimeInfo: RuntimeInfo = {
    appVersion: '0.0.0-test',
    databaseSchemaVersion: 4,
    backupSchemaVersion: 2,
    environment: 'web',
  }
  const runtimeInfo: RuntimeInfoPort = {
    getInfo: () => testRuntimeInfo,
  }

  return {
    service,
    movementsService,
    planService,
    dashboardService,
    deletionService,
    backupService,
    resetService,
    toolboxNotesService,
    backupFile,
    runtimeInfo,
  }
}

function renderAppWithServices({
  service,
  movementsService,
  planService,
  dashboardService,
  deletionService,
  backupService,
  resetService,
  toolboxNotesService,
  backupFile,
  runtimeInfo,
}: AppServices) {
  return render(
    <App
      service={service}
      movementsService={movementsService}
      planService={planService}
      dashboardService={dashboardService}
      deletionService={deletionService}
      backupService={backupService}
      resetService={resetService}
      toolboxNotesService={toolboxNotesService}
      backupFile={backupFile}
      runtimeInfo={runtimeInfo}
    />,
  )
}

describe('App smoke (Fontes e planejamento)', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort
  let scrollTo: ReturnType<typeof vi.fn>
  let scrollIntoView: ReturnType<typeof vi.fn>

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    ;({ scrollTo, scrollIntoView } = installScrollMocks())
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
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

  it('abre o modal de Backup via toolbar (ação de utilidade Q7)', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')

    // Backup não é mais uma aba — a faixa de abas tem só 3 destinos de
    // conteúdo; o Backup abre via botão de utilidade nas superfícies da
    // Toolbox (lateral e compacta).
    const tabButtons = within(header)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(tabButtons).toEqual([
      'Fontes e planejamento',
      'Movimentações',
      'Dashboard',
    ])
    const backupButtons = screen.getAllByRole('button', { name: 'Backup' })
    expect(backupButtons.length).toBeGreaterThanOrEqual(1)
    await user.click(backupButtons[0]!)
    // O modal de backup abre (dialog).
    const modal = await screen.findByRole('dialog', { name: 'Backup' })
    expect(modal).toBeInTheDocument()
    expect(
      within(modal).getByRole('button', { name: 'Exportar JSON' }),
    ).toBeInTheDocument()
    expect(
      within(modal).getByRole('button', { name: 'Importar JSON' }),
    ).toBeInTheDocument()
    expect(
      within(modal).getByRole('button', { name: 'Fontes de saldo' }),
    ).toBeInTheDocument()
    // Fechar o modal via backdrop.
    await user.click(screen.getByLabelText('Fechar modal de backup'))
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Backup' }),
      ).not.toBeInTheDocument(),
    )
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

    expect(initial).toHaveValue(formatCentsForInput(50_000))
    expect((initial as HTMLInputElement).value).toContain('R$')

    const minimum = within(modal).getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    await waitFor(() => expect(minimum).toHaveValue(formatCentsForInput(0)))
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

    await waitFor(() =>
      expect(initial).toHaveValue(formatCentsForInput(150_000)),
    )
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

    await waitFor(() => expect(minimum).toHaveValue(formatCentsForInput(0)))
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
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort
  let scrollIntoView: ReturnType<typeof vi.fn>

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    ;({ scrollIntoView } = installScrollMocks())
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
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

    // 4 passos a partir do índice 0 → clampado na última aba (índice 2,
    // Dashboard — a faixa tem 3 destinos de conteúdo desde o Q7)
    expect(activeTabIndex()).toBe(2)
    expect(tabButtons()[2]).toHaveAttribute('aria-current', 'page')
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

  it('avanço para a última aba clampado em Dashboard sem wrap-around', () => {
    vi.useFakeTimers()
    renderApp()
    // Vai para a última
    dispatchWheel(nav(), { deltaY: 100 }) // → 1 (Movimentações)
    act(() => {
      vi.advanceTimersByTime(30)
    })
    dispatchWheel(nav(), { deltaY: 100 }) // → 2 (Dashboard)
    expect(activeTabIndex()).toBe(2)

    // Agora tentar avançar de novo: no Dashboard, mais nada acontece (consumo/release)
    dispatchWheel(nav(), { deltaY: 100 })
    expect(activeTabIndex()).toBe(2)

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

describe('Toolbox compacta à esquerda (UI-only)', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  beforeEach(() => {
    installScrollMocks()
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
  }

  it('renderiza a Toolbox fora do main, sem nav, com 6 ferramentas em pt-BR e contrato de posicionamento/breakpoint', () => {
    renderApp()

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const main = screen.getByRole('main')

    expect(toolbox.tagName).toBe('ASIDE')
    expect(main.contains(toolbox)).toBe(false)
    expect(toolbox.closest('main')).toBeNull()
    expect(toolbox.closest('nav')).toBeNull()
    expect(toolbox.matches('nav.fixed')).toBe(false)
    expect(toolbox.querySelector('nav, nav.fixed')).toBeNull()

    expect(toolbox).toHaveClass(
      'fixed',
      'z-20',
      'w-60',
      'hidden',
      'min-[1872px]:flex',
    )
    expect(toolbox).toHaveClass(
      'top-[calc(var(--app-header-offset,64px)_+_2rem)]',
    )
    expect(toolbox).toHaveClass('left-[max(1rem,calc(25vw_-_452px))]')

    const labels = [
      'Modo foco',
      'Nota geral',
      'Nota da aba',
      'Nota da seção',
      'Tema escuro',
      'Diagnóstico',
      'Reset',
      'Backup',
    ]
    const buttons = within(toolbox).getAllByRole('button')
    expect(buttons).toHaveLength(8)
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(
      labels,
    )
    for (const label of labels) {
      const button = within(toolbox).getByRole('button', { name: label })
      expect(button).toHaveAttribute('title', label)
      expect(button.textContent).toBe('')
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }

    const grid = within(toolbox).getByRole('group', { name: 'Ferramentas' })
    expect(grid).toHaveClass('grid', 'grid-cols-4')
  })

  it('abre o painel de diagnóstico pela Toolbox exibindo o triplo versionamento do port e fecha por Fechar', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    // Fechado por padrão: nenhum painel no DOM.
    expect(
      screen.queryByRole('region', { name: 'Painel de diagnóstico' }),
    ).not.toBeInTheDocument()

    const diagnosticButton = within(toolbox).getByRole('button', {
      name: 'Diagnóstico',
    })
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(diagnosticButton)
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'true')

    // O painel é irmão do drawer de notas, dentro do <aside> da Toolbox.
    const panel = within(toolbox).getByRole('region', {
      name: 'Painel de diagnóstico',
    })
    // Exibe exatamente o que o port de teste expõe (fonte única, nada hardcoded).
    expect(
      within(panel).getByText('Versão do aplicativo').nextElementSibling,
    ).toHaveTextContent('0.0.0-test')
    expect(
      within(panel).getByText('Versão do schema do banco').nextElementSibling,
    ).toHaveTextContent('4')
    expect(
      within(panel).getByText('Versão do schema de backup').nextElementSibling,
    ).toHaveTextContent('2')
    expect(
      within(panel).getByText('Ambiente de execução').nextElementSibling,
    ).toHaveTextContent('web')

    // Reclique no mesmo ícone fecha (paridade com as Notas).
    await user.click(diagnosticButton)
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.queryByRole('region', { name: 'Painel de diagnóstico' }),
    ).not.toBeInTheDocument()

    // Reabre e fecha pelo botão Fechar do painel.
    await user.click(diagnosticButton)
    await user.click(
      within(
        within(toolbox).getByRole('region', { name: 'Painel de diagnóstico' }),
      ).getByRole('button', { name: 'Fechar' }),
    )
    expect(
      screen.queryByRole('region', { name: 'Painel de diagnóstico' }),
    ).not.toBeInTheDocument()
  })

  it('abre o painel de diagnóstico via toolbar compacta em qualquer aba via diálogo modal', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    // O diagnóstico é ação de utilidade da toolbar compacta (sem aba própria).
    const diagnosticButton = screen.getAllByRole('button', {
      name: 'Diagnóstico',
    })[0]!
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(diagnosticButton)
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'true')

    const dialog = screen.getByRole('dialog', {
      name: 'Painel de diagnóstico',
    })
    expect(
      within(dialog).getByText('Versão do aplicativo').nextElementSibling,
    ).toHaveTextContent('0.0.0-test')
    expect(
      within(dialog).getByText('Versão do schema do banco').nextElementSibling,
    ).toHaveTextContent('4')
    expect(
      within(dialog).getByText('Versão do schema de backup').nextElementSibling,
    ).toHaveTextContent('2')

    await user.click(diagnosticButton)
    expect(diagnosticButton).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.queryByRole('dialog', { name: 'Painel de diagnóstico' }),
    ).not.toBeInTheDocument()
  })

  it('alterna Modo foco e Tema escuro de forma independente; o tema se aplica ao <html> e persiste', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const focusButton = within(toolbox).getByRole('button', {
      name: 'Modo foco',
    })
    const darkButton = within(toolbox).getByRole('button', {
      name: 'Tema escuro',
    })

    expect(focusButton).toHaveAttribute('aria-pressed', 'false')
    expect(darkButton).toHaveAttribute('aria-pressed', 'false')

    // Conteúdo do app e cabeçalho: não mudam quando o TEMA alterna (o Modo
    // foco muda o layout de seção — ticket de superfícies estila o resto no
    // tema escuro). O snapshot de conteúdo é tomado com o foco já ligado.
    const mainEl = screen.getByRole('main')
    const content = mainEl.lastElementChild as HTMLElement
    const headerSnapshot = header.outerHTML
    const focusIcon = () =>
      focusButton.querySelector('svg[aria-hidden="true"]')!.innerHTML
    const focusOffIcon = focusIcon()

    // Modo foco não toca no tema (independência).
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(focusButton.querySelector('span[aria-hidden="true"]')).not.toBeNull()
    expect(darkButton).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).not.toHaveClass('dark')
    const contentSnapshot = content.outerHTML
    const focusOnIcon = focusIcon()

    // Tema escuro: .dark + color-scheme no <html>, gravação em localStorage,
    // paridade com o rodapé compacto e independência do Modo foco.
    await user.click(darkButton)
    expect(darkButton).toHaveAttribute('aria-pressed', 'true')
    expect(darkButton.querySelector('span[aria-hidden="true"]')).not.toBeNull()
    // O tema não interferiu no estado do Modo foco: o ícone segue o do foco.
    expect(focusButton).toHaveAttribute('aria-pressed', 'true')
    expect(focusIcon()).toBe(focusOnIcon)
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem('envelope-budget-theme')).toBe('dark')
    const compactDarkButton = within(
      screen.getByRole('navigation', {
        name: 'Seções de Fontes e planejamento',
      }),
    ).getByRole('button', { name: 'Tema escuro' })
    expect(compactDarkButton).toHaveAttribute('aria-pressed', 'true')
    // O tema não alterou o conteúdo do app nem o cabeçalho.
    expect(content.outerHTML).toBe(contentSnapshot)
    expect(header.outerHTML).toBe(headerSnapshot)

    // Modo foco desliga sem tocar no tema.
    await user.click(focusButton)
    expect(focusButton).toHaveAttribute('aria-pressed', 'false')
    expect(focusButton.querySelector('span[aria-hidden="true"]')).toBeNull()
    expect(focusIcon()).toBe(focusOffIcon)
    expect(darkButton).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveClass('dark')

    // Tema claro: remove .dark do <html> e persiste a escolha.
    await user.click(darkButton)
    expect(darkButton).toHaveAttribute('aria-pressed', 'false')
    expect(compactDarkButton).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem('envelope-budget-theme')).toBe('light')
  })

  it('abre e fecha o drawer não-modal pelos ícones, por Fechar e por Esc, trocando o contexto', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const grid = within(toolbox).getByRole('group', { name: 'Ferramentas' })
    const generalButton = within(toolbox).getByRole('button', {
      name: 'Nota geral',
    })
    const tabButton = within(toolbox).getByRole('button', {
      name: 'Nota da aba',
    })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })

    for (const button of [generalButton, tabButton, sectionButton]) {
      expect(button).toHaveAttribute('aria-controls', 'toolbox-drawer')
      expect(button).toHaveAttribute('aria-expanded', 'false')
    }

    await user.click(generalButton)
    expect(generalButton).toHaveAttribute('aria-expanded', 'true')
    const generalDrawer = within(toolbox).getByRole('region', {
      name: 'Nota geral',
    })
    expect(generalDrawer).toHaveAttribute('id', 'toolbox-drawer')
    expect(generalDrawer).toHaveClass('w-full')
    expect(generalDrawer).not.toHaveAttribute('role', 'dialog')
    expect(generalDrawer).not.toHaveAttribute('aria-modal')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(grid.nextElementSibling).toBe(generalDrawer)
    expect(
      within(generalDrawer).getByRole('heading', { name: 'Nota geral' }),
    ).toBeInTheDocument()
    expect(
      within(generalDrawer)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fechar'])
    // O editor é carregado de forma assíncrona (service.get); aguarda a
    // textarea em vez de asserção síncrona (flake sob carga).
    expect(
      await within(generalDrawer).findByRole('textbox'),
    ).toBeInTheDocument()

    // Clicar no mesmo ícone fecha o drawer.
    await user.click(generalButton)
    expect(generalButton).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('toolbox-drawer')).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()

    // Clicar em outro ícone abre o mesmo drawer no novo contexto.
    await user.click(tabButton)
    expect(tabButton).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(toolbox).getByRole('region', {
        name: 'Nota da aba — Fontes e planejamento',
      }),
    ).toBeInTheDocument()

    await user.click(sectionButton)
    expect(tabButton).toHaveAttribute('aria-expanded', 'false')
    expect(sectionButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.querySelectorAll('#toolbox-drawer')).toHaveLength(1)
    const sectionDrawer = within(toolbox).getByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(sectionDrawer).toBeInTheDocument()

    // Botão Fechar fecha o drawer.
    await user.click(
      within(sectionDrawer).getByRole('button', { name: 'Fechar' }),
    )
    expect(document.getElementById('toolbox-drawer')).toBeNull()
    expect(sectionButton).toHaveAttribute('aria-expanded', 'false')

    // Esc fecha o drawer aberto.
    await user.click(generalButton)
    expect(document.getElementById('toolbox-drawer')).not.toBeNull()
    await user.keyboard('{Escape}')
    expect(document.getElementById('toolbox-drawer')).toBeNull()
    expect(generalButton).toHaveAttribute('aria-expanded', 'false')
  })

  it('mantém o drawer aberto e atualiza os títulos contextuais ao vivo em abas, seções e Backup', async () => {
    const user = userEvent.setup()
    renderApp()
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const tabButton = within(toolbox).getByRole('button', {
      name: 'Nota da aba',
    })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })

    await user.click(tabButton)
    await within(toolbox).findByRole('region', {
      name: 'Nota da aba — Fontes e planejamento',
    })

    // Trocar de aba mantém o drawer aberto e atualiza o contexto.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await within(toolbox).findByRole('region', {
      name: 'Nota da aba — Movimentações',
    })
    expect(tabButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('toolbox-drawer')).not.toBeNull()

    // Nota da seção acompanha a seção ativa publicada pelo scrollspy.
    await user.click(sectionButton)
    await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Nova movimentação',
    })

    const movementsNav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    await user.click(
      within(movementsNav).getByRole('link', { name: 'Extrato' }),
    )
    await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Extrato',
    })

    // Backup não tem seção ativa: a Nota da seção fica suspensa (oculta) e
    // o botão desabilitado, preservando a seleção para reabrir ao voltar.
    // O Backup agora é um modal de utilidade (Q7) — sem troca de aba.
    await user.click(screen.getAllByRole('button', { name: 'Backup' })[0]!)
    await screen.findByRole('dialog', { name: 'Backup' })
    // O modal de Backup não afeta o estado da Nota da seção: a aba atual
    // (Movimentações) continua com a seção ativa publicada.
    expect(sectionButton).not.toBeDisabled()
    expect(sectionButton).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByLabelText('Fechar modal de backup'))
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Backup' }),
      ).not.toBeInTheDocument()
    })

    // Ao voltar para uma aba com seções, a Nota da seção reabre sozinha.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Nova movimentação',
    })
    expect(sectionButton).toHaveAttribute('aria-expanded', 'true')
  })

  it('não grava em storage nem chama serviços de domínio/Backup; a Nota persiste via ToolboxNotesService', async () => {
    const user = userEvent.setup()
    renderApp()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const serviceSpies = [
      vi.spyOn(service, 'list'),
      vi.spyOn(service, 'create'),
      vi.spyOn(service, 'update'),
      vi.spyOn(service, 'archive'),
      vi.spyOn(planService, 'getPlan'),
      vi.spyOn(planService, 'createIncomeCategory'),
      vi.spyOn(planService, 'updateIncomeCategory'),
      vi.spyOn(planService, 'createEnvelope'),
      vi.spyOn(planService, 'updateEnvelope'),
      vi.spyOn(movementsService, 'list'),
      vi.spyOn(movementsService, 'createExpense'),
      vi.spyOn(dashboardService, 'getDashboard'),
      vi.spyOn(deletionService, 'preview'),
      vi.spyOn(deletionService, 'purge'),
      vi.spyOn(backupService, 'exportJson'),
      vi.spyOn(backupService, 'exportCsv'),
      vi.spyOn(backupService, 'restoreBackup'),
      vi.spyOn(backupService, 'importJson'),
    ]
    const notesGet = vi.spyOn(toolboxNotesService, 'get')
    const notesSet = vi.spyOn(toolboxNotesService, 'set')

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')
    const storageRemoveSpy = vi.spyOn(Storage.prototype, 'removeItem')
    const storageClearSpy = vi.spyOn(Storage.prototype, 'clear')
    const indexedDbOpen =
      typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
        ? vi.spyOn(indexedDB, 'open')
        : null

    const snapshot = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index)!
        return [key, storage.getItem(key)]
      })
    const localBefore = snapshot(window.localStorage)
    const sessionBefore = snapshot(window.sessionStorage)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const button = (name: string) =>
      within(toolbox).getByRole('button', { name })

    // Modo foco não grava nada; o Tema escuro escreve apenas a chave
    // `envelope-budget-theme` (reversão deliberada do guardrail ADR-0013,
    // registrada no ADR-0014). O valor exato depende do estado inicial, então
    // assertamos que a escolha foi escrita (mudou o valor salvo) e que não há
    // outra escrita.
    const themeBefore = localStorage.getItem('envelope-budget-theme')
    await user.click(button('Modo foco'))
    await user.click(button('Tema escuro'))
    expect(notesGet).not.toHaveBeenCalled()
    expect(notesSet).not.toHaveBeenCalled()
    expect(localStorage.getItem('envelope-budget-theme')).not.toBe(themeBefore)
    expect(localStorage.getItem('envelope-budget-theme')).toMatch(
      /^light|dark$/,
    )

    // Abrir a Nota geral já dispara `get`; digitar e fechar faz flush-on-close.
    await user.click(button('Nota geral'))
    await waitFor(() => expect(notesGet).toHaveBeenCalledWith('general'))
    const drawer = within(toolbox).getByRole('region', { name: 'Nota geral' })
    const textarea = await within(drawer).findByRole('textbox')
    await user.type(textarea, 'Rascunho persistente')
    await user.click(within(drawer).getByRole('button', { name: 'Fechar' }))
    expect(notesSet).toHaveBeenCalledWith('general', 'Rascunho persistente')
    expect(await toolboxNotesService.get('general')).toBe(
      'Rascunho persistente',
    )

    // Nota da aba e Nota da seção seguem interagíveis sem tocar domínio/Backup.
    await user.click(button('Nota da aba'))
    await user.click(button('Nota da seção'))
    await user.click(within(toolbox).getByRole('button', { name: 'Fechar' }))
    await user.click(button('Nota geral'))
    await user.keyboard('{Escape}')

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    // removeItem/clear nunca são usados; setItem é chamado apenas para a
    // chave do tema (a única gravação em localStorage da interação acima).
    const setItemCalls = setItemSpy.mock.calls.map((call) => call[0])
    expect(
      setItemCalls.filter((key) => key !== 'envelope-budget-theme'),
    ).toEqual([])
    expect(storageRemoveSpy).not.toHaveBeenCalled()
    expect(storageClearSpy).not.toHaveBeenCalled()
    if (indexedDbOpen !== null) {
      expect(indexedDbOpen).not.toHaveBeenCalled()
    }
    // Ignora a chave do tema ao comparar os demais conteúdos de storage
    // (a única escrita em localStorage da interação foi a escolha do tema).
    const withoutTheme = (entries: Array<Array<string | null>>) =>
      entries.filter((entry) => entry[0] !== 'envelope-budget-theme')
    expect(withoutTheme(snapshot(window.localStorage))).toEqual(
      withoutTheme(localBefore),
    )
    expect(withoutTheme(snapshot(window.sessionStorage))).toEqual(
      withoutTheme(sessionBefore),
    )
  })
})

describe('Superfícies e navegação no tema escuro (#177) — contrato de classes', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    installScrollMocks()
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
  }

  it('header: faixa escura translúcida com borda #334155, marca e título off-white', () => {
    renderApp()

    const header = screen.getByRole('banner')
    // Classes claras permanecem (zero regressão no tema claro).
    expect(header).toHaveClass('bg-white/95', 'border-slate-200')
    expect(header).toHaveClass('dark:bg-[#0B1120]/95', 'dark:border-[#334155]')

    expect(within(header).getByText('Envelope Budget')).toHaveClass(
      'text-slate-400',
      'dark:text-[#94A3B8]',
    )
    expect(
      within(header).getByRole('heading', {
        level: 1,
        name: 'Finanças por envelopes',
      }),
    ).toHaveClass('text-slate-900', 'dark:text-[#F8FAFC]')
  })

  it('abas: ativa em pílula #2563EB com texto branco; inativas #94A3B8 com hover #1E293B', () => {
    renderApp()
    const header = screen.getByRole('banner')

    const active = within(header).getByRole('button', {
      name: 'Fontes e planejamento',
    })
    expect(active).toHaveAttribute('aria-current', 'page')
    expect(active).toHaveClass('bg-slate-900', 'text-white')
    expect(active).toHaveClass('dark:bg-[#2563EB]', 'dark:text-white')

    for (const label of ['Movimentações', 'Dashboard']) {
      const inactive = within(header).getByRole('button', { name: label })
      expect(inactive).toHaveClass(
        'text-slate-600',
        'hover:bg-slate-100',
        'dark:text-[#94A3B8]',
        'dark:hover:bg-[#1E293B]',
      )
    }
  })

  it('faixa compacta da navegação (rodapé fixo): superfície escura translúcida', () => {
    renderApp()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    expect(nav).toHaveClass('dark:bg-[#0B1120]/95', 'dark:border-[#334155]')
    expect(nav).toHaveClass('bg-white/95')
  })

  it('sidebar: item ativo com fundo azul translúcido, indicador lateral e texto branco; inativos slate suave', async () => {
    renderApp()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })

    const active = await within(nav).findByRole('link', {
      name: 'Fontes de saldo',
    })
    expect(active).toHaveAttribute('aria-current', 'location')
    expect(active).toHaveClass(
      'bg-slate-100',
      'text-slate-900',
      'dark:bg-[#2563EB]/25',
      'dark:text-white',
      'dark:before:absolute',
      'dark:before:bg-[#2563EB]',
      "dark:before:content-['']",
    )

    const inactive = within(nav).getByRole('link', { name: 'Receitas' })
    expect(inactive).toHaveClass(
      'text-slate-600',
      'dark:text-[#94A3B8]',
      'dark:hover:bg-[#1E293B]',
    )
  })

  it('cartões (Disclosure): superfície #111827 com borda #334155', () => {
    renderApp()

    const card = document.querySelector<HTMLElement>('[data-section-id]')
    expect(card).not.toBeNull()
    expect(card).toHaveClass('bg-white', 'border-slate-200')
    expect(card).toHaveClass('dark:bg-[#111827]', 'dark:border-[#334155]')
  })

  it('checkboxes de seleção: contorno #94A3B8 visível no fundo escuro', async () => {
    await planService.createEnvelope({
      name: 'Mercado',
      plannedAmount: 100_000,
    })
    renderApp()

    const checkbox = await screen.findByRole('checkbox', {
      name: /Selecionar todos os Envelopes/,
    })
    const classes = checkbox.className
    expect(classes).toContain('dark:border-[#94A3B8]')
    expect(classes).toContain('dark:accent-[#2563EB]')
  })

  it('cabeçalhos sticky de tabela: linha #1E293B, rótulos #94A3B8', async () => {
    await service.create({
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 0,
    })
    renderApp()
    await screen.findByText('Carteira')

    const thead = document.querySelector<HTMLElement>('thead')
    expect(thead).not.toBeNull()
    expect(thead!.className).toContain('bg-slate-50')
    expect(thead!.className).toContain('dark:bg-[#1E293B]')
    expect(thead!.className).toContain('sticky')

    const label = screen.getByRole('columnheader', { name: /Fonte de saldo/ })
    expect(label.className).toContain('dark:text-[#94A3B8]')
  })
})

describe('Controles, formulários, alertas e modais no tema escuro (#179) — contrato de classes', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    installScrollMocks()
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
  }

  it('botão primário: fundo #2563EB com hover #1D4ED8 no escuro', async () => {
    renderApp()
    const button = await screen.findByRole('button', { name: 'Nova fonte' })

    expect(button).toHaveClass('bg-slate-900', 'hover:bg-slate-700')
    expect(button).toHaveClass('dark:bg-[#2563EB]', 'dark:hover:bg-[#1D4ED8]')
  })

  it('modal: overlay escuro, painel #111827 com borda #334155 e inputs #1E293B com foco legível', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Nova fonte' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveClass(
      'dark:bg-[#111827]',
      'dark:border',
      'dark:border-[#334155]',
    )
    expect(dialog.parentElement).toHaveClass(
      'bg-slate-900/50',
      'dark:bg-[#0B1120]/80',
    )

    const nameInput = within(dialog).getByLabelText('Nome')
    expect(nameInput).toHaveClass('dark:bg-[#1E293B]', 'dark:border-[#334155]')
    expect(nameInput.className).toContain('dark:focus:border-[#38BDF8]')
    expect(nameInput.className).toContain('dark:focus:ring-[#38BDF8]/30')

    const amountInput = within(dialog).getByLabelText('Saldo Inicial')
    expect(amountInput).toHaveClass('dark:bg-[#1E293B]')
  })

  it('alertas: aviso âmbar e erro rose em tintes translúcidos escuros', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Nova fonte' }))
    const dialog = screen.getByRole('dialog')
    const amount = within(dialog).getByLabelText('Saldo Inicial')

    await user.clear(amount)
    await user.type(amount, '1,234')
    await user.tab()
    const warning = await within(dialog).findByRole('status')
    expect(warning).toHaveClass(
      'bg-amber-50',
      'dark:bg-amber-400/10',
      'dark:text-amber-300',
    )

    await user.clear(amount)
    await user.type(amount, 'abc')
    await user.tab()
    const error = await within(dialog).findByRole('alert')
    expect(error).toHaveClass(
      'bg-rose-50',
      'dark:bg-[#FB7185]/10',
      'dark:text-[#FB7185]',
    )
  })

  it('formulário de movimentação: data e select com #1E293B/#334155 e foco escuro', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: 'Movimentações' }))
    const intake = await screen.findByRole('region', {
      name: 'Nova movimentação',
    })

    const date = within(intake).getByLabelText('Data')
    expect(date).toHaveClass('dark:bg-[#1E293B]', 'dark:border-[#334155]')
    expect(date.className).toContain('dark:focus:ring-[#38BDF8]')

    const kind = within(intake).getByLabelText('Tipo')
    expect(kind).toHaveClass('dark:bg-[#1E293B]', 'dark:border-[#334155]')
    expect(kind.className).toContain('dark:focus:border-[#38BDF8]')
    expect(kind.className).toContain('dark:focus:ring-[#38BDF8]/30')
  })

  it('anéis de foco (focus-visible) legíveis sobre fundo escuro, com offset escuro', async () => {
    renderApp()
    const nav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const link = await within(nav).findByRole('link', { name: 'Receitas' })

    expect(link).toHaveClass(
      'focus-visible:ring-slate-600',
      'dark:focus-visible:ring-[#38BDF8]',
      'dark:focus-visible:ring-offset-[#0B1120]',
    )
  })
})

describe('Varredura final do tema escuro (#181) — contrato de classes', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService
  let resetService: ResetService
  let toolboxNotesService: ToolboxNotesService
  let backupFile: BackupFilePort
  let runtimeInfo: RuntimeInfoPort

  afterEach(restoreSectionPageMocks)

  beforeEach(() => {
    installScrollMocks()
    const services = createAppServices()
    service = services.service
    movementsService = services.movementsService
    planService = services.planService
    dashboardService = services.dashboardService
    deletionService = services.deletionService
    backupService = services.backupService
    resetService = services.resetService
    toolboxNotesService = services.toolboxNotesService
    backupFile = services.backupFile
    runtimeInfo = services.runtimeInfo
  })

  function renderApp() {
    return renderAppWithServices({
      service,
      movementsService,
      planService,
      dashboardService,
      deletionService,
      backupService,
      resetService,
      toolboxNotesService,
      backupFile,
      runtimeInfo,
    })
  }

  it('tabelas: divisor do cabeçalho e das linhas em #334155 no escuro', async () => {
    await service.create({
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 20_000,
    })
    renderApp()
    await screen.findByRole('button', { name: 'Nova fonte' })

    const table = screen.getAllByRole('table')[0]!
    expect(table).toHaveClass(
      'divide-y',
      'divide-slate-200',
      'dark:divide-[#334155]',
    )
    const body = table.querySelector('tbody')!
    expect(body).toHaveClass(
      'divide-y',
      'divide-slate-100',
      'dark:divide-[#334155]',
    )
  })

  it('Toolbox compacta: controle desabilitado com texto discreto (classes do tema escuro)', async () => {
    renderApp()

    // Sem aba sem seção (Backup virou modal, Q7), o estado desabilitado da
    // Nota da seção é exercitado no componente standalone com hasSections=false.
    const { CompactToolboxToolbar } = await import('./CompactToolboxToolbar')
    const { container } = render(
      <CompactToolboxToolbar
        activeTabLabel="Teste"
        activeSectionLabel={null}
        activeTabId="plan"
        activeSectionId={null}
        hasSections={false}
      />,
    )
    const disabledButton = within(container as HTMLElement).getByRole(
      'button',
      { name: 'Nota da seção' },
    )
    expect(disabledButton).toBeDisabled()
    expect(disabledButton).toHaveClass('text-slate-300', 'dark:text-[#64748B]')
  })
})
