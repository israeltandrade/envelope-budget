import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

describe('App smoke (Fontes de Saldo)', () => {
  let service: BalanceSourcesService
  let movementsService: MovementsService
  let planService: PlanService
  let dashboardService: DashboardService
  let deletionService: DeletionService
  let backupService: BackupService

  beforeEach(() => {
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

  it('creates, lists, edits, archives and unarchives a Balance Source', async () => {
    const user = userEvent.setup()
    renderApp()

    expect(
      screen.getByRole('heading', { name: 'Fontes de Saldo' }),
    ).toBeInTheDocument()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await user.type(screen.getByLabelText('Nome'), 'Carteira')
    await user.clear(screen.getByLabelText('Saldo Inicial'))
    await user.type(screen.getByLabelText('Saldo Inicial'), '1.234,56')
    await user.clear(screen.getByLabelText('Saldo Mínimo'))
    await user.type(screen.getByLabelText('Saldo Mínimo'), '500,00')
    await user.click(screen.getByRole('button', { name: 'Adicionar Fonte' }))

    // Re-query the row fresh just before interacting with it: the create
    // triggers a refresh that replaces the <tr> DOM node, so a reference
    // captured earlier can go stale between renders.
    const sourceRow = () =>
      screen.getByText('Carteira').closest('tr') as HTMLTableRowElement

    await screen.findByText('Carteira')
    expect(sourceRow()).not.toBeNull()
    expect(within(sourceRow()).getAllByText(brl(123_456))).toHaveLength(2)
    expect(
      within(sourceRow()).getByText(brl(123_456 - 50_000)),
    ).toBeInTheDocument()

    await screen.findByRole('button', { name: 'Editar' })
    await user.click(
      within(sourceRow()).getByRole('button', { name: 'Editar' }),
    )

    const editRow = screen
      .getByRole('button', { name: 'Salvar' })
      .closest('tr') as HTMLTableRowElement
    const editScope = within(editRow)
    expect(editScope.getByLabelText('Nome')).toHaveValue('Carteira')

    await user.clear(editScope.getByLabelText('Nome'))
    await user.type(editScope.getByLabelText('Nome'), 'Carteira principal')
    await user.clear(editScope.getByLabelText('Saldo Mínimo'))
    await user.type(editScope.getByLabelText('Saldo Mínimo'), '1.300,00')
    await user.click(editScope.getByRole('button', { name: 'Salvar' }))

    await screen.findByText('Carteira principal')
    const editedRow = screen
      .getByText('Carteira principal')
      .closest('tr') as HTMLTableRowElement
    expect(within(editedRow).getByText(/65,44/)).toHaveClass('text-rose-600')

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(await screen.findByRole('button', { name: 'Arquivar' }))

    expect(confirmSpy).toHaveBeenCalled()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await user.click(await screen.findByText(/Fontes arquivadas \(1\)/))

    // Re-query each action button fresh: archiving/unarchiving refresh the
    // table and replace the <tr> nodes, so a captured row reference can go
    // stale between the click and the re-render.
    expect(await screen.findByText('Arquivada')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Desarquivar' }))

    await screen.findByRole('button', { name: 'Editar' })
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(screen.queryByText(/Fontes arquivadas/)).not.toBeInTheDocument()

    confirmSpy.mockRestore()
  })

  it('formats amounts on blur and adjusts excess decimals immediately', async () => {
    const user = userEvent.setup()
    renderApp()

    const initial = screen.getByLabelText('Saldo Inicial')
    await user.click(initial)
    await user.keyboard('500')
    await user.tab()

    expect(initial).toHaveValue('500,00')

    const minimum = screen.getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    await waitFor(() => expect(minimum).toHaveValue('0,00'))
    expect(screen.getByRole('status')).toHaveTextContent(
      /ajustado para no máximo 2 casas decimais/,
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cleans stray characters and separators on blur', async () => {
    const user = userEvent.setup()
    renderApp()

    const initial = screen.getByLabelText('Saldo Inicial')
    await user.clear(initial)
    await user.keyboard(',1500,00')
    await user.tab()

    await waitFor(() => expect(initial).toHaveValue('1.500,00'))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('dismisses the adjustment warning after a few seconds', async () => {
    const user = userEvent.setup()
    renderApp()

    const minimum = screen.getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    await waitFor(() => expect(minimum).toHaveValue('0,00'))
    expect(screen.getByRole('status')).toBeInTheDocument()

    await waitFor(
      () => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument()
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

    await user.type(screen.getByLabelText('Nome'), 'carteira')
    await user.click(screen.getByRole('button', { name: 'Adicionar Fonte' }))

    expect(
      await screen.findByText('Já existe uma Fonte de Saldo com esse nome.'),
    ).toBeInTheDocument()
  })

  it('opens the Receitas e Envelopes screen', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(
      screen.getByRole('button', { name: 'Receitas e Envelopes' }),
    )

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Receitas e Envelopes',
      }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/Período:/)).toBeInTheDocument()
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
    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '40,00')
    await user.type(screen.getByLabelText('Descrição'), 'Compras da semana')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()

    // The success card offers the natural next step: the Extrato.
    await user.click(screen.getByRole('button', { name: 'Ver no Extrato' }))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Extrato' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Compras da semana')).toBeInTheDocument()

    // The data also reached the plan where realized values are shown.
    await user.click(
      screen.getByRole('button', { name: 'Receitas e Envelopes' }),
    )
    await screen.findByRole('heading', {
      level: 2,
      name: 'Receitas e Envelopes',
    })

    const row = (await screen.findByText('Mercado')).closest('tr')
    expect(row).not.toBeNull()
    expect(
      within(row as HTMLTableRowElement).getByText(brl(4_000)),
    ).toBeInTheDocument()
    expect(
      within(row as HTMLTableRowElement).getByText(brl(100_000 - 4_000)),
    ).toBeInTheDocument()
    expect(
      within(row as HTMLTableRowElement).getByText(/consumido/i),
    ).toBeInTheDocument()
    expect(
      within(row as HTMLTableRowElement).getByText(/4% consumido/),
    ).toBeInTheDocument()

    // The source balance updated in place.
    await user.click(screen.getByRole('button', { name: 'Fontes de Saldo' }))
    const sourceRow = (await screen.findByText('Carteira')).closest('tr')
    expect(
      within(sourceRow as HTMLTableRowElement).getByText(
        brl(100_000 - 4_000),
      ),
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

    await user.click(await screen.findByText(/Fontes arquivadas \(1\)/))
    await user.click(
      await screen.findByRole('button', {
        name: 'Excluir permanentemente',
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
