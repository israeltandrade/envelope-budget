import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { formatCentsForInput } from '../domain/money'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { MovementIntake } from './MovementIntake'

describe('MovementIntake', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let sourceRepository: InMemoryBalanceSourceRepository
  let envelopeRepository: InMemoryPlannedItemRepository<ExpenseEnvelope>

  beforeEach(() => {
    let nextId = 0
    sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    envelopeRepository = new InMemoryPlannedItemRepository()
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

  function renderIntake() {
    render(
      <MovementIntake
        movementsService={service}
        sourcesService={sourcesService}
        planService={planService}
        onCreated={() => {}}
      />,
    )
  }

  it('records a Saída that debits the source and consumes the envelope', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '40,00')
    await user.type(screen.getByLabelText('Descrição'), 'Compras da semana')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()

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
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '100,00')
    await user.type(screen.getByLabelText('Descrição'), 'Salário de dezembro')
    await user.selectOptions(screen.getByLabelText('Receita'), 'Salário')
    await user.click(screen.getByRole('button', { name: 'Registrar Entrada' }))

    expect(await screen.findByText('Entrada registrada.')).toBeInTheDocument()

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
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '0,00')
    await user.type(screen.getByLabelText('Descrição'), 'Sem valor')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText(/valor maior que zero/i)).toBeInTheDocument()
  })

  it('registers a Transferência that moves money without changing the total', async () => {
    const user = userEvent.setup()
    const bank = await sourcesService.create({
      name: 'Banco',
      initialBalance: 10_000,
      minimumBalance: 0,
    })
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo (origem)'),
      'Carteira',
    )
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo (destino)'),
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

  it('starts with placeholders and clears every choice after registering', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    // When kind is empty, the message should be shown
    expect(
      screen.queryByText('Escolha o tipo para exibir os campos restantes.'),
    ).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    // Creation is offered even though the seeded lists already have options.
    expect(
      screen.getByRole('button', { name: 'Criar envelope' }),
    ).toBeInTheDocument()
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '12,00')
    await user.type(screen.getByLabelText('Descrição'), 'Padaria')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    await screen.findByText('Saída registrada.')

    // After registering, form resets and kind is empty again
    expect(
      screen.queryByText('Escolha o tipo para exibir os campos restantes.'),
    ).toBeInTheDocument()
  })

  it('hides consequent fields when kind is empty and shows them when selected', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    // When kind is empty, no conditional fields should appear
    expect(screen.queryByLabelText('Envelope')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Receita')).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('Fonte de saldo (destino)'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Escolha o tipo para exibir os campos restantes.'),
    ).toBeInTheDocument()
    // The helper is a neutral instruction: no alert semantics in the initial
    // state — rose alerts are reserved for post-submit validation errors.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')

    // Now the conditional fields should appear and the helper is gone
    expect(screen.getByLabelText('Fonte de saldo')).toBeInTheDocument()
    expect(screen.getByLabelText('Envelope')).toBeInTheDocument()
    expect(screen.queryByLabelText('Receita')).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('Fonte de saldo (destino)'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Escolha o tipo para exibir os campos restantes.'),
    ).not.toBeInTheDocument()
  })

  it('shows Fonte de saldo (origem) and Fonte de saldo (destino) for Transferência', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência')

    // For transfer, we should see the origin and destination source fields
    expect(screen.getByLabelText('Fonte de saldo (origem)')).toBeInTheDocument()
    expect(
      screen.getByLabelText('Fonte de saldo (destino)'),
    ).toBeInTheDocument()
  })

  it('marks every required field with a red label when submitting empty', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.click(screen.getByRole('button', { name: 'Registrar' }))

    // Every pending field is listed, not just the first one.
    expect(
      await screen.findByText(
        'Selecione o tipo: Entrada, Saída ou Transferência.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Informe um valor maior que zero (ex.: 1.234,56).'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Selecione uma Fonte de Saldo.'),
    ).toBeInTheDocument()
  })

  it('registers a movement without a description', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '10,00')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
    const [movement] = await service.list()
    expect(movement).toMatchObject({ amount: 1_000, description: '' })
  })

  it('formats the Valor with R$ on blur', async () => {
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    const amount = screen.getByLabelText('Valor')
    await user.clear(amount)
    await user.type(amount, '299,55')
    await user.tab()

    expect(amount).toHaveValue(formatCentsForInput(29_955))
  })

  it('creates a missing Envelope inline without losing the typed movement', async () => {
    envelopeRepository.clear()
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '35,00')
    await user.type(screen.getByLabelText('Descrição'), 'Feira')

    await user.click(screen.getByRole('button', { name: 'Criar envelope' }))
    const dialog = await screen.findByRole('dialog')

    await user.type(within(dialog).getByLabelText('Nome'), 'Feira')
    // The value typed in the movement is the starting point for the plan.
    expect(within(dialog).getByLabelText('Valor previsto')).toHaveValue(
      formatCentsForInput(3_500),
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Criar envelope' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    const plan = await planService.getPlan()
    const envelope = plan.envelopes.find((line) => line.item.name === 'Feira')
    expect(envelope).toBeDefined()

    // The new Envelope is already selected and nothing typed was lost.
    await waitFor(() =>
      expect(screen.getByLabelText('Envelope')).toHaveValue(envelope!.item.id),
    )
    expect(screen.getByLabelText('Descrição')).toHaveValue('Feira')
    expect(screen.getByLabelText('Valor')).toHaveValue(
      formatCentsForInput(3_500),
    )

    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))
    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()

    const [movement] = await service.list()
    expect(movement).toMatchObject({
      amount: 3_500,
      description: 'Feira',
      envelopeId: envelope!.item.id,
    })
  })

  it('creates a missing Fonte de Saldo inline and keeps the form data', async () => {
    sourceRepository.clear()
    const user = userEvent.setup()
    renderIntake()

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '20,00')
    await user.type(screen.getByLabelText('Descrição'), 'Padaria')

    await user.click(
      screen.getByRole('button', { name: 'Criar fonte de saldo' }),
    )
    const dialog = await screen.findByRole('dialog')

    await user.type(within(dialog).getByLabelText('Nome'), 'Banco')
    await user.click(
      within(dialog).getByRole('button', { name: 'Criar fonte' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    const summaries = await sourcesService.list({ includeArchived: true })
    const source = summaries[0]?.source
    expect(source?.name).toBe('Banco')
    await waitFor(() =>
      expect(screen.getByLabelText('Fonte de saldo')).toHaveValue(source!.id),
    )
    expect(screen.getByLabelText('Descrição')).toHaveValue('Padaria')
    expect(screen.getByLabelText('Valor')).toHaveValue(
      formatCentsForInput(2_000),
    )

    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
    const [movement] = await service.list()
    expect(movement).toMatchObject({
      amount: 2_000,
      description: 'Padaria',
      sourceId: source!.id,
    })
  })

  it('signals onCreated after registering', async () => {
    const onCreated = vi.fn()
    const user = userEvent.setup()
    render(
      <MovementIntake
        movementsService={service}
        sourcesService={sourcesService}
        planService={planService}
        onCreated={onCreated}
      />,
    )

    await screen.findByText('Nova movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '10,00')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
    expect(onCreated).toHaveBeenCalled()
  })
})
