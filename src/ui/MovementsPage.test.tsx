import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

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
import { MovementsPage } from './MovementsPage'

describe('MovementsPage (UI smoke)', () => {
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
      makeIncomeCategory({ id: 'salary', name: 'Salário', plannedAmount: 500_000 }),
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

  it('records a Saída that debits the source and consumes the envelope', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '40,00')
    await user.type(screen.getByLabelText('Descrição'), 'Compras da semana')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(
      await screen.findByText('Saída registrada.'),
    ).toBeInTheDocument()

    const movements = await service.list()
    expect(movements).toHaveLength(1)
    expect(movements[0]).toMatchObject({
      type: 'EXPENSE',
      amount: 4_000,
      sourceId: 'carteira',
      envelopeId: 'market',
      description: 'Compras da semana',
    })
  })

  it('records an Entrada that credits the source and realizes the category', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada')
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '100,00')
    await user.type(screen.getByLabelText('Descrição'), 'Salário de dezembro')
    await user.selectOptions(
      screen.getByLabelText('Categoria de Receita'),
      'Salário',
    )
    await user.click(screen.getByRole('button', { name: 'Registrar Entrada' }))

    expect(
      await screen.findByText('Entrada registrada.'),
    ).toBeInTheDocument()

    const movements = await service.list()
    expect(movements[0]).toMatchObject({
      type: 'INCOME',
      amount: 10_000,
      sourceId: 'carteira',
      incomeCategoryId: 'salary',
    })
  })

  it('rejects a zero amount with a blocking error', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '0,00')
    await user.type(screen.getByLabelText('Descrição'), 'Sem valor')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(
      await screen.findByText(/valor maior que zero/i),
    ).toBeInTheDocument()
  })

  it('registers a Transferência that moves money without changing the total', async () => {
    const user = userEvent.setup()
    const bank = await sourcesService.create({
      name: 'Banco',
      initialBalance: 10_000,
      minimumBalance: 0,
    })
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência')
    await user.selectOptions(
      screen.getByLabelText('Fonte (origem)'),
      'Carteira',
    )
    await user.selectOptions(
      screen.getByLabelText('Fonte (destino)'),
      'Banco',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '50,00')
    await user.type(screen.getByLabelText('Descrição'), 'Move para o banco')
    await user.click(
      screen.getByRole('button', { name: 'Registrar Transferência' }),
    )

    expect(
      await screen.findByText('Transferência registrada.'),
    ).toBeInTheDocument()

    const movements = await service.list()
    expect(movements[0]).toMatchObject({
      type: 'TRANSFER',
      amount: 5_000,
      sourceId: 'carteira',
      destinationSourceId: bank.id,
    })

    // Total geral is unchanged: the transfer only moves money between sources.
    const summaries = await sourcesService.list()
    const total = summaries.reduce(
      (sum, entry) => sum + entry.currentBalance,
      0,
    )
    expect(total).toBe(110_000)
  })

  it('rejects an empty description', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '10,00')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(
      await screen.findByText('Descrição é obrigatória.'),
    ).toBeInTheDocument()
  })
})
