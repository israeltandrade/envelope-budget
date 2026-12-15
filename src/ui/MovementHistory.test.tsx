import { render, screen, waitFor, within } from '@testing-library/react'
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
import { MovementHistory } from './MovementHistory'
import { formatBRL } from '../domain/money'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('MovementHistory (Extrato)', () => {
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
      {
        id: 'banco',
        name: 'Banco Nubank',
        initialBalance: 50_000,
        minimumBalance: 10_000,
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

  async function seedTransfer() {
    await service.createTransfer({
      amount: 20_000,
      date: '2026-12-10',
      description: 'Transferência para Nubank',
      sourceId: 'carteira',
      destinationSourceId: 'banco',
    })
  }

  /** Enough records to need three pages of ten. */
  async function seedManyExpenses(count: number) {
    for (let day = 1; day <= count; day += 1) {
      await service.createExpense({
        amount: day * 100,
        date: `2026-11-${String(day).padStart(2, '0')}`,
        description: `Compra ${day}`,
        sourceId: 'carteira',
        envelopeId: 'market',
      })
    }
  }

  function renderHistory() {
    return render(
      <MovementHistory
        service={service}
        sourcesService={sourcesService}
        planService={planService}
        deletionService={deletionService}
      />,
    )
  }

  const activeRegion = () =>
    screen.getByRole('region', { name: 'Movimentações ativas' })

  const activeRows = () => within(activeRegion()).getAllByRole('row').slice(1)

  it('lists movements with filters and current source balance', async () => {
    await seedExpenses()
    renderHistory()

    const rows = await screen.findAllByText('Compras')
    expect(rows.length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Filtros' })).toBeInTheDocument()
    // Same source balance shown on both rows.
    expect(
      await screen.findAllByText(brl(100_000 + 100_000 - 40_000)),
    ).toHaveLength(2)

    // Dates are shown in the Brazilian day/month year order.
    expect(screen.getByText('05/12/2026')).toBeInTheDocument()
    expect(screen.getByText('01/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-12-05')).not.toBeInTheDocument()

    // Filter by type hides the other type.
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    expect(await screen.findAllByText('Compras')).toHaveLength(1)
    expect(await screen.findByText(brl(40_000))).toBeInTheDocument()
    const tableBody = screen.getByRole('table').querySelector('tbody')
    expect(tableBody).not.toHaveTextContent('Salário')
  })

  it('shows column headers in the correct order: Fonte / Origem and Vínculo / Destino', async () => {
    await seedExpenses()
    renderHistory()

    const headers = await screen.findAllByRole('columnheader')
    const headerNames = headers.map((h) => h.textContent?.trim())

    // Expected order: Data, Descrição, Tipo, Fonte / Origem, Vínculo / Destino, Valor, Saldo Atual, Ações
    expect(headerNames).toEqual([
      'Data',
      'Tipo',
      'Descrição',
      'Fonte / Origem',
      'Vínculo / Destino',
      'Valor',
      'Saldo Atual',
      'Ações',
    ])
  })

  it('shows expense reference as ENV pill with envelope name in Vínculo / Destino column', async () => {
    await seedExpenses()
    renderHistory()

    // "Compras" is a Saída with envelope "Mercado"
    const purchaseRow = (await screen.findByText('Compras')).closest('tr')
    expect(purchaseRow).not.toBeNull()

    // Check that ENV pill is rendered
    expect(within(purchaseRow!).getByText('ENV')).toBeInTheDocument()
    expect(within(purchaseRow!).getByText('Mercado')).toBeInTheDocument()
  })

  it('sorts the active list by column and restores the default order', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    const descriptions = () =>
      activeRows().map((row) =>
        (row.textContent ?? '').includes('Compras') ? 'Compras' : 'Salário',
      )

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

  it('pages the list and resets to the first page on filter changes', async () => {
    await seedManyExpenses(25)
    renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 25/)
    expect(activeRows()).toHaveLength(10)

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText(/Mostrando 11–20 de 25/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Última página' }))
    expect(await screen.findByText(/Mostrando 21–25 de 25/)).toBeInTheDocument()
    expect(activeRows()).toHaveLength(5)

    // Changing the filter starts over at page 1.
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    expect(await screen.findByText(/Mostrando 1–10 de 25/)).toBeInTheDocument()
  })

  it('changes the page size and remembers it for the next visit', async () => {
    await seedManyExpenses(25)
    const first = renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 25/)
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))

    await user.selectOptions(screen.getByLabelText('Por página'), '50')

    // The new size starts at page 1 and simply fits everything.
    expect(await screen.findByText(/Mostrando 1–25 de 25/)).toBeInTheDocument()
    expect(activeRows()).toHaveLength(25)

    // A fresh visit keeps the chosen size from localStorage.
    first.unmount()
    renderHistory()
    expect(await screen.findByLabelText('Por página')).toHaveValue('50')
  })

  it('clamps an orphaned page after archiving its last row', async () => {
    await seedManyExpenses(11)
    renderHistory()
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await screen.findByText(/Mostrando 1–10 de 11/)
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText(/Mostrando 11–11 de 11/)).toBeInTheDocument()

    const [lastRow] = activeRows()
    await user.click(
      within(lastRow as HTMLTableRowElement).getByRole('button', {
        name: 'Arquivar',
      }),
    )

    // Page 2 no longer exists: the list falls back to the last valid page.
    await waitFor(() =>
      expect(screen.getByText(/Mostrando 1–10 de 10/)).toBeInTheDocument(),
    )
    expect(screen.queryByText(/Página \d+ de \d+/)).not.toBeInTheDocument()
    expect(activeRows()).toHaveLength(10)

    confirmSpy.mockRestore()
  })

  it('shows a distinct empty state with and without filters', async () => {
    const first = renderHistory()
    expect(
      await screen.findByText('Nenhuma Movimentação registrada ainda.'),
    ).toBeInTheDocument()

    first.unmount()
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada')
    // "Salário" names both the description and the Receita reference.
    expect((await screen.findAllByText('Salário')).length).toBeGreaterThan(0)

    await user.selectOptions(screen.getByLabelText('Envelope'), 'Mercado')
    expect(
      await screen.findByText('Nenhuma Movimentação corresponde aos filtros.'),
    ).toBeInTheDocument()
  })

  it('edits a movement amount and it reflects in balances', async () => {
    await seedExpenses()
    renderHistory()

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

    const dialog = await screen.findByRole('dialog', {
      name: /Editar Movimentação/,
    })
    const editSection = within(dialog as HTMLElement)
    await user.clear(editSection.getByLabelText('Valor'))
    await user.type(editSection.getByLabelText('Valor'), '1.000,00')
    await user.click(
      editSection.getByRole('button', { name: 'Salvar alterações' }),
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
    renderHistory()

    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    // Archive
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Arquivar',
      }),
    )

    // Wait for the archive to complete and the section to appear
    await waitFor(() => {
      expect(screen.queryByText(/Movimentações arquivadas/)).toBeInTheDocument()
    })

    // Open the archived section to see it again.
    await user.click(await screen.findByText(/Movimentações arquivadas \(1\)/))

    // The archived section is now visible.
    await waitFor(() =>
      expect(screen.findByText('Compras')).resolves.toBeInTheDocument(),
    )

    // Unarchive
    const archivedRow = (await screen.findAllByText('Compras'))[0]!.closest(
      'tr',
    )
    expect(archivedRow).not.toBeNull()
    await user.click(
      within(archivedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Desarquivar',
      }),
    )

    // It comes back to the active table
    await waitFor(() =>
      expect(screen.findAllByText('Compras')).resolves.toHaveLength(1),
    )

    confirmSpy.mockRestore()
  })

  it('permanently deletes an archived movement after showing the cascade preview', async () => {
    await seedExpenses()
    renderHistory()

    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr') as HTMLTableRowElement

    await user.click(within(row).getByRole('button', { name: 'Arquivar' }))
    await user.click(await screen.findByText(/Movimentações arquivadas \(1\)/))

    // The archived section is now visible.
    await waitFor(() => expect(screen.getByText('Compras')).toBeInTheDocument())

    const archivedRow = screen.getByText('Compras').closest('tr')
    await user.click(
      within(archivedRow!).getByRole('button', {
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

  it('gives the archived list its own columns, filters and pagination', async () => {
    await seedManyExpenses(15)
    const all = await service.list({ includeArchived: false })
    for (const movement of all.slice(0, 12)) {
      await service.archive(movement.id)
    }

    renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 12/)
    await user.click(await screen.findByText(/Movimentações arquivadas \(12\)/))

    const archived = within(
      screen.getByRole('region', { name: 'Movimentações arquivadas' }),
    )

    // Same columns as the active list, with new headers.
    expect(
      archived.getByRole('columnheader', { name: 'Fonte / Origem' }),
    ).toBeInTheDocument()
    expect(
      archived.getByRole('columnheader', { name: 'Vínculo / Destino' }),
    ).toBeInTheDocument()
    expect(
      archived.getByRole('columnheader', { name: 'Saldo Atual' }),
    ).toBeInTheDocument()
    expect(archived.getByText(/Mostrando 1–10 de 12/)).toBeInTheDocument()

    // Filtering the archived list does not touch the active one.
    await user.selectOptions(archived.getByLabelText('Tipo'), 'Entrada')
    expect(
      await archived.findByText(
        'Nenhuma Movimentação corresponde aos filtros.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/Mostrando 1–3 de 3/)).toBeInTheDocument()
  })

  it('starts the archived list collapsed, with its own toggle', async () => {
    await seedExpenses()
    const [purchase] = await service.list({ includeArchived: false })
    await service.archive(purchase!.id)

    const { container } = renderHistory()
    const title = await screen.findByText(/Movimentações arquivadas \(1\)/)
    const details = title.closest('details')
    expect(details).not.toBeNull()
    expect(details).not.toHaveAttribute('open')

    // It has its own toggle: "Mostrar" while collapsed.
    expect(
      within(container as HTMLElement).getAllByText('Mostrar').length,
    ).toBeGreaterThan(0)
  })

  it('shows transfer reference as arrow + FNT pill + destination name in Vínculo / Destino column', async () => {
    await seedTransfer()
    renderHistory()

    const transferRow = (
      await screen.findByText('Transferência para Nubank')
    ).closest('tr')
    expect(transferRow).not.toBeNull()

    // Fonte / Origem shows the source (Carteira)
    expect(within(transferRow!).getByText('Carteira')).toBeInTheDocument()

    // Vínculo / Destino shows the FNT pill and destination name
    expect(within(transferRow!).getByText('FNT')).toBeInTheDocument()
    expect(within(transferRow!).getByText('Banco Nubank')).toBeInTheDocument()

    // Screen reader text "para" for accessibility
    expect(
      within(transferRow!).getByText('para', { selector: '.sr-only' }),
    ).toBeInTheDocument()
  })
})
