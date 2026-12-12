import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { MovementsPage } from './MovementsPage'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('MovementsPage (UI smoke)', () => {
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
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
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
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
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
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência')
    await user.selectOptions(
      screen.getByLabelText('Fonte (origem)'),
      'Carteira',
    )
    await user.selectOptions(screen.getByLabelText('Fonte (destino)'), 'Banco')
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

  it('starts with placeholders and clears every choice after registering', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    expect(screen.getByLabelText('Tipo')).toHaveValue('')
    expect(screen.getByLabelText('Fonte de Saldo')).toHaveValue('')
    // The placeholder is only the closed-select indication, not an option.
    expect(
      screen.queryByRole('option', {
        name: 'Selecione Entrada / Saída / Transferência',
      }),
    ).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    // Creation is offered even though the seeded lists already have options.
    expect(
      screen.getByRole('button', { name: 'Criar Envelope' }),
    ).toBeInTheDocument()
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '12,00')
    await user.type(screen.getByLabelText('Descrição'), 'Padaria')
    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    await user.click(screen.getByRole('button', { name: 'Registrar Saída' }))

    await screen.findByText('Saída registrada.')

    expect(screen.getByLabelText('Tipo')).toHaveValue('')
    expect(screen.getByLabelText('Fonte de Saldo')).toHaveValue('')
    expect(screen.getByLabelText('Descrição')).toHaveValue('')
    expect(screen.queryByLabelText('Envelope')).not.toBeInTheDocument()
  })

  it('hides consequent fields and makes placeholders non-selectable', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    // The placeholder is only the closed-select indication; it is not an
    // option the user can pick from the dropdown.
    expect(
      screen.queryByRole('option', {
        name: 'Selecione Entrada / Saída / Transferência',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('option', { name: 'Selecione a Fonte de Saldo' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Envelope')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Receita')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Fonte (destino)')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência')

    expect(screen.getByLabelText('Fonte (origem)')).toHaveValue('')
    expect(screen.getByLabelText('Fonte (destino)')).toHaveValue('')
    expect(
      screen.queryByRole('option', { name: 'Selecione a Fonte de destino' }),
    ).not.toBeInTheDocument()
  })

  it('marks every required field with a red label when submitting empty', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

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
    expect(screen.getByLabelText('Tipo')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(screen.getByLabelText('Fonte de Saldo')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(screen.getByText('Tipo').closest('label')).toHaveClass(
      'text-rose-600',
    )
    expect(screen.getByText('Fonte de Saldo').closest('label')).toHaveClass(
      'text-rose-600',
    )
  })

  it('registers a movement without a description', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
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

  it('creates a missing Envelope inline without losing the typed movement', async () => {
    envelopeRepository.clear()
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.selectOptions(
      screen.getByLabelText('Fonte de Saldo'),
      'Carteira',
    )
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '35,00')
    await user.type(screen.getByLabelText('Descrição'), 'Feira')

    await user.click(screen.getByRole('button', { name: 'Criar Envelope' }))
    const dialog = await screen.findByRole('dialog')

    await user.type(within(dialog).getByLabelText('Nome'), 'Feira')
    // The value typed in the movement is the starting point for the plan.
    expect(within(dialog).getByLabelText('Valor Previsto')).toHaveValue('35,00')
    await user.click(
      within(dialog).getByRole('button', { name: 'Criar Envelope' }),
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
    expect(screen.getByLabelText('Valor')).toHaveValue('35,00')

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
    renderPage()

    await screen.findByText('Registrar Movimentação')

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.clear(screen.getByLabelText('Valor'))
    await user.type(screen.getByLabelText('Valor'), '20,00')
    await user.type(screen.getByLabelText('Descrição'), 'Padaria')

    await user.click(
      screen.getByRole('button', { name: 'Criar Fonte de Saldo' }),
    )
    const dialog = await screen.findByRole('dialog')

    await user.type(within(dialog).getByLabelText('Nome'), 'Banco')
    await user.click(
      within(dialog).getByRole('button', { name: 'Criar Fonte' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    const summaries = await sourcesService.list({ includeArchived: true })
    const source = summaries[0]?.source
    expect(source?.name).toBe('Banco')
    await waitFor(() =>
      expect(screen.getByLabelText('Fonte de Saldo')).toHaveValue(source!.id),
    )
    expect(screen.getByLabelText('Descrição')).toHaveValue('Padaria')
    expect(screen.getByLabelText('Valor')).toHaveValue('20,00')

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
})
