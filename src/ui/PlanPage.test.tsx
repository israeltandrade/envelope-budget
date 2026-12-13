import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DeletionService } from '../application/deletion-service'
import { PlanService } from '../application/plan-service'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { PlanPage } from './PlanPage'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('PlanPage (UI smoke)', () => {
  let service: PlanService
  let deletionService: DeletionService

  beforeEach(() => {
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const transactionRepository = new InMemoryTransactionRepository()

    service = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      {
        generateId: () => {
          nextId += 1
          return `plan-${nextId}`
        },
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
    render(<PlanPage service={service} deletionService={deletionService} />)
  }

  async function openCreateDialog(buttonName: string) {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: buttonName }))
    // Wait for dialog to appear
    await screen.findByRole('dialog')
    return user
  }

  async function addItemViaDialog(
    user: ReturnType<typeof userEvent.setup>,
    dialogTitle: string,
    name: string,
    amount: string,
    submitLabel: string,
  ) {
    const dialog = screen.getByRole('dialog', { name: dialogTitle })
    await user.type(within(dialog).getByLabelText('Nome'), name)
    await user.clear(within(dialog).getByLabelText('Valor Previsto'))
    await user.type(within(dialog).getByLabelText('Valor Previsto'), amount)
    await user.click(within(dialog).getByRole('button', { name: submitLabel }))
    // Wait for dialog to close
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  }

  async function addItem(
    buttonName: string,
    dialogTitle: string,
    submitLabel: string,
    name: string,
    amount: string,
  ) {
    const user = await openCreateDialog(buttonName)
    await addItemViaDialog(user, dialogTitle, name, amount, submitLabel)
  }

  function rowFor(name: string): HTMLTableRowElement {
    return screen.getByText(name).closest('tr') as HTMLTableRowElement
  }

  async function summaryRegion(): Promise<HTMLElement> {
    // The disclosure content region has this accessible name
    return screen.findByRole('region', { name: /Resumo do plano/ })
  }

  it('creates categories and envelopes, showing totals, shares and the planned balance', async () => {
    renderPage()
    await screen.findAllByText(/dezembro de 2026/)

    await addItem(
      'Nova Receita',
      'Nova Receita',
      'Adicionar Receita',
      'Salário',
      '4.000,00',
    )
    await addItem(
      'Nova Receita',
      'Nova Receita',
      'Adicionar Receita',
      'Vendas',
      '1.000,00',
    )
    await addItem(
      'Novo Envelope',
      'Novo Envelope',
      'Adicionar Envelope',
      'Mercado',
      '1.500,00',
    )

    await screen.findByText(brl(400_000 + 100_000 - 150_000))

    const summary = await summaryRegion()
    expect(
      within(summary).getByText(brl(400_000 + 100_000)),
    ).toBeInTheDocument()
    expect(within(summary).getByText(brl(150_000))).toBeInTheDocument()
    expect(
      within(summary).getByText(brl(400_000 + 100_000 - 150_000)),
    ).toBeInTheDocument()

    const salaryRow = within(rowFor('Salário'))
    expect(salaryRow.getByText(brl(400_000))).toBeInTheDocument()
    expect(salaryRow.getByText('80%')).toBeInTheDocument()
    expect(salaryRow.getByText(brl(0))).toBeInTheDocument()

    const salesRow = within(rowFor('Vendas'))
    expect(salesRow.getByText('20%')).toBeInTheDocument()

    const marketRow = within(rowFor('Mercado'))
    expect(marketRow.getByText('100%')).toBeInTheDocument()

    // Edit via dialog
    const user = userEvent.setup()
    await user.click(
      within(rowFor('Salário')).getByRole('button', { name: 'Editar' }),
    )
    const editDialog = await screen.findByRole('dialog', {
      name: 'Editar Receita',
    })
    await user.clear(within(editDialog).getByLabelText('Valor Previsto'))
    await user.type(
      within(editDialog).getByLabelText('Valor Previsto'),
      '3.000,00',
    )
    await user.click(
      within(editDialog).getByRole('button', { name: 'Salvar alterações' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    await screen.findByText(brl(300_000 + 100_000 - 150_000))
    expect(within(rowFor('Salário')).getByText('75%')).toBeInTheDocument()
    expect(within(rowFor('Vendas')).getByText('25%')).toBeInTheDocument()

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(
      within(rowFor('Vendas')).getByRole('button', { name: 'Arquivar' }),
    )

    expect(confirmSpy).toHaveBeenCalled()
    await screen.findByText(/Itens arquivados \(1\)/)

    await user.click(screen.getByText(/Itens arquivados \(1\)/))
    const archivedRow = rowFor('Vendas')
    expect(within(archivedRow).getByText('Arquivada')).toBeInTheDocument()

    await user.click(
      within(archivedRow).getByRole('button', { name: 'Desarquivar' }),
    )

    await waitFor(() => {
      expect(screen.queryByText(/Itens arquivados/)).not.toBeInTheDocument()
    })
    expect(
      within(rowFor('Vendas')).getByRole('button', { name: 'Editar' }),
    ).toBeInTheDocument()

    confirmSpy.mockRestore()
  })

  it('shows a zero planned balance with neutral, not positive, styling', async () => {
    renderPage()

    const summary = await summaryRegion()
    const balanceCard = within(summary)
      .getByText('Balanço Planejado')
      .closest('div') as HTMLElement

    expect(within(balanceCard).getByText(brl(0))).toHaveClass('text-slate-600')
  })

  it('shows a positive realized balance in green', async () => {
    const income = new InMemoryPlannedItemRepository()
    const envelopes = new InMemoryPlannedItemRepository()
    const transactions = new InMemoryTransactionRepository()

    income.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 0,
      }),
    ])
    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 0 }),
    ])
    transactions.seed([
      makeTransaction({
        type: 'INCOME',
        incomeCategoryId: 'salary',
        amount: 10_000,
        date: '2026-12-05',
      }),
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 7_000,
        date: '2026-12-06',
      }),
    ])

    const spendingService = new PlanService(income, envelopes, transactions, {
      generateId: () => 'unused',
      now: () => new Date(2026, 11, 9),
    })
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const spendingDeletionService = new DeletionService(
      sourceRepository,
      income,
      envelopes,
      transactions,
      new InMemoryPurgeRepository(
        sourceRepository,
        income,
        envelopes,
        transactions,
      ),
    )

    render(
      <PlanPage
        service={spendingService}
        deletionService={spendingDeletionService}
      />,
    )

    const summary = await summaryRegion()
    const balanceCard = within(summary)
      .getByText('Balanço Realizado')
      .closest('div') as HTMLElement

    expect(within(balanceCard).getByText(brl(10_000 - 7_000))).toHaveClass(
      'text-emerald-600',
    )
  })

  it('shows an envelope with over-budget spending in red', async () => {
    const income = new InMemoryPlannedItemRepository()
    const envelopes = new InMemoryPlannedItemRepository()
    const transactions = new InMemoryTransactionRepository()

    envelopes.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 5_000 }),
    ])
    transactions.seed([
      makeTransaction({
        type: 'EXPENSE',
        envelopeId: 'market',
        amount: 7_000,
        date: '2026-12-05',
      }),
    ])

    const spendingService = new PlanService(income, envelopes, transactions, {
      generateId: () => 'unused',
      now: () => new Date(2026, 11, 9),
    })

    const sourceRepository = new InMemoryBalanceSourceRepository()
    const spendingDeletionService = new DeletionService(
      sourceRepository,
      income,
      envelopes,
      transactions,
      new InMemoryPurgeRepository(
        sourceRepository,
        income,
        envelopes,
        transactions,
      ),
    )

    render(
      <PlanPage
        service={spendingService}
        deletionService={spendingDeletionService}
      />,
    )

    const row = await screen.findByText('Mercado')
    const rowScope = within(row.closest('tr') as HTMLTableRowElement)

    expect(rowScope.getByText(brl(7_000))).toBeInTheDocument()
    expect(rowScope.getByText(brl(5_000 - 7_000))).toBeInTheDocument()
    expect(rowScope.getByText(/Estouro de R\$/)).toHaveClass('text-rose-600')
  })

  it('shows a validation error for a duplicated name', async () => {
    const user = userEvent.setup()
    await service.createEnvelope({ name: 'Mercado', plannedAmount: 0 })
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Novo Envelope' }))
    const dialog = await screen.findByRole('dialog', { name: 'Novo Envelope' })
    await user.type(within(dialog).getByLabelText('Nome'), 'mercado')
    await user.click(
      within(dialog).getByRole('button', { name: 'Adicionar Envelope' }),
    )

    expect(
      await screen.findByText('Já existe um Envelope com esse nome.'),
    ).toBeInTheDocument()
  })
})
