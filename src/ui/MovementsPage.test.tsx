import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import { formatBRL } from '../domain/money'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { MovementsPage } from './MovementsPage'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

/**
 * The page is composition: the intake of Movimentações has its own suite
 * (MovementIntake.test.tsx). What remains here is what the page owns —
 * the recent list, the inline editor and archiving.
 */
describe('MovementsPage', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService

  beforeEach(() => {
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
  })

  function renderPage() {
    render(
      <MovementsPage
        service={service}
        sourcesService={sourcesService}
        planService={planService}
      />,
    )
  }

  it('edits and archives a movement directly from the recent list', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()
    const user = userEvent.setup()

    // The recent list also renders the date in the Brazilian order.
    expect(await screen.findByText('05/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-12-05')).not.toBeInTheDocument()

    const row = (await screen.findByText('Compras')).closest('tr')
    expect(row).not.toBeNull()
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Editar',
      }),
    )

    const editRow = screen
      .getByRole('button', { name: 'Salvar' })
      .closest('tr') as HTMLTableRowElement
    await user.clear(within(editRow).getByLabelText('Valor'))
    await user.type(within(editRow).getByLabelText('Valor'), '50,00')
    await user.click(within(editRow).getByRole('button', { name: 'Salvar' }))

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement?.amount).toBe(5_000)
    })
    expect(await screen.findByText(brl(5_000))).toBeInTheDocument()

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const updatedRow = screen.getByText('Compras').closest('tr')
    await user.click(
      within(updatedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Arquivar',
      }),
    )

    await waitFor(() =>
      expect(screen.queryByText('Compras')).not.toBeInTheDocument(),
    )
    expect(await service.list()).toHaveLength(0)
    confirmSpy.mockRestore()
  })

  it('changes the movement type from the recent list editor', async () => {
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
        name: 'Editar',
      }),
    )

    const editRow = screen
      .getByRole('button', { name: 'Salvar' })
      .closest('tr') as HTMLTableRowElement
    await user.selectOptions(within(editRow).getByLabelText('Tipo'), 'Entrada')

    // The old Envelope reference is gone; the Receita picker takes its place.
    expect(within(editRow).queryByLabelText('Envelope')).not.toBeInTheDocument()
    expect(within(editRow).getByLabelText('Receita')).toBeInTheDocument()

    await user.selectOptions(
      within(editRow).getByLabelText('Receita'),
      'Salário',
    )
    await user.click(within(editRow).getByRole('button', { name: 'Salvar' }))

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement).toMatchObject({
        type: 'INCOME',
        incomeCategoryId: 'salary',
      })
      expect(movement?.envelopeId).toBeUndefined()
    })
  })

  it('renders the intake and the recent list from its services', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()

    expect(
      await screen.findByText('Registrar Movimentação'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Movimentações recentes'),
    ).toBeInTheDocument()
    expect(await screen.findByText(brl(4_000))).toBeInTheDocument()
  })
})
