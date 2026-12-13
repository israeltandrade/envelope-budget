import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { ExtratoPage } from './ExtratoPage'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('ExtratoPage (UI smoke)', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let deletionService: DeletionService

  beforeEach(() => {
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const generateId = () => {
      nextId += 1
      return `id-${nextId}`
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
      makeIncomeCategory({ id: 'salary', name: 'Salário' }),
    ])
    envelopeRepository.seed([makeEnvelope({ id: 'market', name: 'Mercado' })])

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
      { generateId, now: () => new Date(2026, 11, 9) },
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

  async function seedExpenses() {
    await service.createExpense({
      amount: 40_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    await service.createIncome({
      amount: 100_000,
      date: '2026-12-01',
      description: 'Salário',
      sourceId: 'carteira',
      incomeCategoryId: 'salary',
    })
  }

  function renderPage() {
    render(
      <ExtratoPage
        service={service}
        sourcesService={sourcesService}
        planService={planService}
        deletionService={deletionService}
      />,
    )
  }

  it('lists movements with filters and current source balance', async () => {
    await seedExpenses()
    renderPage()

    const rows = await screen.findAllByText('Compras')
    expect(rows.length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Filtros' })).toBeInTheDocument()
    // There should be a balance cell in the list.
    // Same source balance shown on both rows.
    expect(
      await screen.findAllByText(brl(100_000 + 100_000 - 40_000)),
    ).toHaveLength(2)

    // Dates are shown in the Brazilian day/month/year order.
    expect(screen.getByText('05/12/2026')).toBeInTheDocument()
    expect(screen.getByText('01/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-12-05')).not.toBeInTheDocument()

    // Filter by type hides the other type.
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    expect(await screen.findAllByText('Compras')).toHaveLength(1)
    expect(await screen.findByText(brl(40_000))).toBeInTheDocument()
    // The income row should not be in the filtered table body.
    const tableBody = screen.getByRole('table').querySelector('tbody')
    expect(tableBody).not.toHaveTextContent('Salário')
  })

  it('sorts the active list by column and restores the default order', async () => {
    await seedExpenses()
    renderPage()
    const user = userEvent.setup()
    const activeRegion = () =>
      screen.getByRole('region', { name: 'Movimentações ativas' })

    const descriptions = () =>
      Array.from(activeRegion().querySelectorAll('tbody tr'))
        .map((row) => row.textContent ?? '')
        .map((text) => (text.includes('Compras') ? 'Compras' : 'Salário'))

    // Default order: newest first (05/12 before 01/12).
    await screen.findAllByText('Compras')
    expect(descriptions()).toEqual(['Compras', 'Salário'])

    // First click: ascending by date; reset bar appears.
    await user.click(
      within(activeRegion()).getByRole('button', { name: 'Data' }),
    )
    expect(descriptions()).toEqual(['Salário', 'Compras'])
    expect(screen.getByText('Voltar à ordem padrão')).toBeInTheDocument()

    // Second click: descending.
    await user.click(
      within(activeRegion()).getByRole('button', { name: 'Data' }),
    )
    expect(descriptions()).toEqual(['Compras', 'Salário'])

    // Third click: toggles back to ascending.
    await user.click(
      within(activeRegion()).getByRole('button', { name: 'Data' }),
    )
    expect(descriptions()).toEqual(['Salário', 'Compras'])
    expect(screen.getByText('Voltar à ordem padrão')).toBeInTheDocument()

    // Only the dedicated button restores the default order.
    await user.click(screen.getByText('Voltar à ordem padrão'))
    expect(descriptions()).toEqual(['Compras', 'Salário'])
    expect(screen.queryByText('Voltar à ordem padrão')).not.toBeInTheDocument()
  })

  it('edits a movement amount and it reflects in balances', async () => {
    await seedExpenses()
    renderPage()

    const user = userEvent.setup()
    const [firstPurchase] = await screen.findAllByText('Compras')
    expect(firstPurchase).toBeDefined()
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Editar',
      }),
    )

    const editRow = screen.getByRole('button', { name: 'Salvar' }).closest('tr')
    await user.clear(within(editRow as HTMLElement).getByLabelText('Valor'))
    await user.type(
      within(editRow as HTMLElement).getByLabelText('Valor'),
      '1.000,00',
    )
    await user.click(
      within(editRow as HTMLElement).getByRole('button', { name: 'Salvar' }),
    )

    // The old expense amount is gone; the edited amount is shown. The save
    // settles asynchronously, so wait for the table to reflect it.
    await waitFor(() => {
      expect(screen.queryByText(brl(40_000))).not.toBeInTheDocument()
      expect(screen.getAllByText(brl(100_000)).length).toBeGreaterThan(0)
    })
  })

  it('archives and unarchives a movement in its own archived section', async () => {
    await seedExpenses()
    renderPage()

    const activeRegion = () =>
      screen.getByRole('region', { name: 'Movimentações ativas' })
    const user = userEvent.setup()
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    // Archive
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Arquivar',
      }),
    )
    expect(confirmSpy).toHaveBeenCalled()

    // The active table no longer shows it.
    await waitFor(() =>
      expect(
        within(activeRegion()).queryByText('Compras'),
      ).not.toBeInTheDocument(),
    )

    // Open the archived section to see it again.
    await user.click(await screen.findByText(/Movimentações arquivadas \(1\)/))
    const archivedRegion = screen.getByRole('region', {
      name: 'Movimentações arquivadas',
    })
    await waitFor(() =>
      expect(within(archivedRegion).getByText('Compras')).toBeInTheDocument(),
    )

    // Unarchive
    const archivedRow = within(archivedRegion)
      .getByText('Compras')
      .closest('tr')
    expect(archivedRow).not.toBeNull()
    await user.click(
      within(archivedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Desarquivar',
      }),
    )

    // It comes back to the active table and the archived section disappears.
    await waitFor(() =>
      expect(within(activeRegion()).getByText('Compras')).toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(
        screen.queryByText(/Movimentações arquivadas/),
      ).not.toBeInTheDocument(),
    )

    confirmSpy.mockRestore()
  })

  it('permanently deletes an archived movement after showing the cascade preview', async () => {
    await seedExpenses()
    renderPage()

    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr') as HTMLTableRowElement

    await user.click(within(row).getByRole('button', { name: 'Arquivar' }))
    await user.click(await screen.findByText(/Movimentações arquivadas \(1\)/))

    const archivedRegion = screen.getByRole('region', {
      name: 'Movimentações arquivadas',
    })
    await user.click(
      within(archivedRegion).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByText(/Compras/).length).toBeGreaterThan(0)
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
    const remaining = await service.list({ includeArchived: true })
    expect(remaining.map((movement) => movement.description)).not.toContain(
      'Compras',
    )

    confirmSpy.mockRestore()
  })
})
