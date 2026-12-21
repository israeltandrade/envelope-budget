import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import { formatBRL } from '../domain/money'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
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
 * (MovementIntake.test.tsx) and the Extrato has its own (MovementHistory
 * .test.tsx). What remains here is what the page owns — putting the two
 * on one screen and reloading the history after a registration.
 */
describe('MovementsPage', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let deletionService: DeletionService

  beforeEach(() => {
    window.localStorage.clear()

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

  function renderPage() {
    render(
      <MovementsPage
        service={service}
        sourcesService={sourcesService}
        planService={planService}
        deletionService={deletionService}
      />,
    )
  }

  it('puts the intake and the Extrato on the same screen', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()

    expect(
      await screen.findByText('Registrar movimentação'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Extrato' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Compras')).toBeInTheDocument()
    expect(await screen.findByText(brl(4_000))).toBeInTheDocument()
    // The old truncated section is gone.
    expect(screen.queryByText('Movimentações recentes')).not.toBeInTheDocument()
  })

  it('reloads the Extrato after a registration', async () => {
    renderPage()
    const user = userEvent.setup()

    expect(
      await screen.findByText('Nenhuma Movimentação registrada ainda.'),
    ).toBeInTheDocument()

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
    expect(await screen.findByText('Compras da semana')).toBeInTheDocument()
    expect(
      screen.queryByText('Nenhuma Movimentação registrada ainda.'),
    ).not.toBeInTheDocument()
  })

  it('edits and deletes a movement from the Extrato', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()
    const user = userEvent.setup()

    // The Extrato also renders the date in the Brazilian order.
    expect(await screen.findByText('05/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-12-05')).not.toBeInTheDocument()

    const row = (await screen.findByText('Compras')).closest('tr')
    expect(row).not.toBeNull()
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Editar Movimentação: Compras (05/12/2026)',
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })
    const editSection = within(dialog as HTMLElement)
    await user.clear(editSection.getByLabelText('Valor'))
    await user.type(editSection.getByLabelText('Valor'), '50,00')
    await user.click(
      editSection.getByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement?.amount).toBe(5_000)
    })
    expect(await screen.findByText(brl(5_000))).toBeInTheDocument()

    const updatedRow = screen.getByText('Compras').closest('tr')
    await user.click(
      within(updatedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Excluir Movimentação: Compras (05/12/2026)',
      }),
    )

    // Wait for the confirmation dialog
    const deleteDialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente movimentação\?/,
    })
    await user.click(
      within(deleteDialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    await waitFor(() =>
      expect(screen.queryByText('Compras')).not.toBeInTheDocument(),
    )
    expect(await service.list({ includeArchived: true })).toHaveLength(0)
  })

  it('changes the movement type from the Extrato editor', async () => {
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
        name: 'Editar Movimentação: Compras (05/12/2026)',
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })
    const editSection = within(dialog as HTMLElement)
    await user.selectOptions(editSection.getByLabelText('Tipo'), 'Entrada')

    // The old Envelope reference is gone; the Receita picker takes its place.
    expect(editSection.queryByLabelText('Envelope')).not.toBeInTheDocument()
    expect(editSection.getByLabelText('Receita')).toBeInTheDocument()

    await user.selectOptions(editSection.getByLabelText('Receita'), 'Salário')
    await user.click(
      editSection.getByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(async () => {
      const [movement] = await service.list()
      expect(movement).toMatchObject({
        type: 'INCOME',
        incomeCategoryId: 'salary',
      })
      expect(movement?.envelopeId).toBeUndefined()
    })
  })

  it('collapses and expands the Registrar movimentação section', async () => {
    renderPage()
    const user = userEvent.setup()

    const region = await screen.findByRole('region', {
      name: 'Registrar movimentação',
    })
    const details = region.closest('details') as HTMLDetailsElement
    expect(details).toHaveAttribute('open')

    await user.click(within(details).getByText('Ocultar'))
    expect(details).not.toHaveAttribute('open')

    await user.click(within(details).getByText('Mostrar'))
    expect(details).toHaveAttribute('open')
  })

  it('shows column headers in the correct order', async () => {
    await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderPage()

    const headers = await screen.findAllByRole('columnheader')
    const headerNames = headers.map((h) => h.textContent?.trim())

    // Expected order: Seleção, Data, Descrição, Tipo, Fonte de saldo, REC / ENV / Transf. → FNT, Valor, Saldo atual, Ações
    expect(headerNames).toEqual([
      '',
      'Data',
      'Descrição',
      'Tipo',
      'Fonte de saldo',
      'REC / ENV / Transf. → FNT',
      'Valor',
      'Saldo atual',
      'Ações',
    ])
  })

  it('shows the six Movimentações info lines in sentence case', async () => {
    renderPage()
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Sobre Movimentações' }),
    )

    const note = await screen.findByRole('note')
    expect(note.querySelectorAll('p')).toHaveLength(6)
    expect(note).toHaveTextContent(
      'Fontes de saldo: Onde o dinheiro fica guardado no dia a dia (ex.: conta bancária, carteira).',
    )
    expect(note).toHaveTextContent(
      'Saldo mínimo: Referência de segurança para acompanhar quando uma fonte se aproxima do limite.',
    )
    expect(note).toHaveTextContent(
      'Receitas: Entradas previstas que ajudam a planejar o mês (ex.: salário).',
    )
    expect(note).toHaveTextContent(
      'Envelopes: Limites de gasto definidos por categoria para orientar o consumo.',
    )
    expect(note).toHaveTextContent(
      'Valor previsto: Meta de planejamento do envelope, não um saldo separado.',
    )
    expect(note).toHaveTextContent(
      'Itens arquivados: Mantêm o histórico sem poluir o uso atual e podem ser restaurados quando necessário.',
    )
  })
})
