import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import {
  makeEnvelope,
  makeIncomeCategory,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { ExtratoPage } from './ExtratoPage'

describe('ExtratoPage (UI smoke)', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService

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
    envelopeRepository.seed([
      makeEnvelope({ id: 'market', name: 'Mercado' }),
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
      { generateId, now: () => new Date(2026, 11, 9) },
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
      />,
    )
  }

  it('lists movements with filters and current source balance', async () => {
    await seedExpenses()
    renderPage()

    const rows = await screen.findAllByText('Compras')
    expect(rows.length).toBeGreaterThan(0)
    // There should be a balance cell in the list.
    // Same source balance shown on both rows.
    expect(await screen.findAllByText('R$ 1.600,00')).toHaveLength(2)

    // Filter by type hides the other type.
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    expect(await screen.findAllByText('Compras')).toHaveLength(1)
    expect(await screen.findByText('R$ 400,00')).toBeInTheDocument()
    // The income row should not be in the filtered table body.
    const tableBody = screen.getByRole('table').querySelector('tbody')
    expect(tableBody).not.toHaveTextContent('Salário')
  })

  it('edits a movement amount and it reflects in balances', async () => {
    await seedExpenses()
    renderPage()

    const user = userEvent.setup()
    const [firstPurchase] = await screen.findAllByText('Compras')
    expect(firstPurchase).toBeDefined()
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()
    await user.click(within(row as HTMLTableRowElement).getByRole('button', { name: 'Editar' }))

    const editRow = screen.getByRole('button', { name: 'Salvar' }).closest('tr')
    await user.clear(within(editRow as HTMLElement).getByLabelText('Valor'))
    await user.type(within(editRow as HTMLElement).getByLabelText('Valor'), '1.000,00')
    await user.click(within(editRow as HTMLElement).getByRole('button', { name: 'Salvar' }))

    // The old value (R$ 40,00) is gone; the new amount (R$ 1.000,00) is shown.
    expect(screen.queryByText('R$ 40,00')).not.toBeInTheDocument()
    expect(screen.getAllByText('R$ 1.000,00').length).toBeGreaterThan(0)
  })

  it('archives and unarchives a movement after confirmation', async () => {
    await seedExpenses()
    renderPage()

    const user = userEvent.setup()
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    // Archive
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', { name: 'Arquivar' }),
    )
    expect(confirmSpy).toHaveBeenCalled()

    // Wait for the row to disappear (refresh triggered)
    await waitFor(() => expect(screen.queryByText('Compras')).not.toBeInTheDocument())

    // Enable "include archived" to see it again
    await user.click(screen.getByLabelText('Incluir arquivadas'))
    await waitFor(() => expect(screen.getByText('Compras')).toBeInTheDocument())

    // Unarchive
    const archivedRow = (await screen.findByText('Compras')).closest('tr')
    expect(archivedRow).not.toBeNull()
    await user.click(
      within(archivedRow as HTMLTableRowElement).getByRole('button', { name: 'Desarquivar' }),
    )

    // Should reappear in active list
    await user.click(screen.getByLabelText('Incluir arquivadas')) // uncheck
    await waitFor(() => expect(screen.getByText('Compras')).toBeInTheDocument())

    confirmSpy.mockRestore()
  })
})
