import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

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

type LayoutMetrics = { scrollWidth: number; clientWidth: number }

/**
 * jsdom computes no layout: scrollWidth/clientWidth are permanently 0.
 * These prototype getters stand in for the browser's layout engine so the
 * description cell's overflow measurement observes real values. The
 * description preview cell is 8rem (128px) wide.
 */
function mockPreviewLayout({ scrollWidth, clientWidth }: LayoutMetrics) {
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get: () => scrollWidth,
  })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => clientWidth,
  })
}

describe('MovementHistory (Extrato)', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let deletionService: DeletionService

  afterEach(() => {
    // Drop the mocked layout getters; jsdom's own (always-zero) Element
    // getters take over again for the next test.
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollWidth')
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  })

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
    screen.getByRole('region', { name: 'Movimentações' })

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

  it('labels the minimum and maximum value filters for assistive technology', async () => {
    await seedExpenses()
    renderHistory()

    await screen.findByText('Compras')
    expect(screen.getByLabelText('Faixa de Valor')).toHaveAttribute(
      'placeholder',
      'Mín.',
    )
    expect(screen.getByLabelText('Valor máximo')).toHaveAttribute(
      'placeholder',
      'Máx.',
    )
  })

  it('shows column headers in the correct order: Fonte / origem and Vínculo / destino', async () => {
    await seedExpenses()
    renderHistory()

    const headers = await screen.findAllByRole('columnheader')
    const headerNames = headers.map((h) => h.textContent?.trim())

    // Expected order: Data, Descrição, Tipo, Fonte / origem, Vínculo / destino, Valor, Saldo atual, Ações
    expect(headerNames).toEqual([
      'Data',
      'Descrição',
      'Tipo',
      'Fonte / origem',
      'Vínculo / destino',
      'Valor',
      'Saldo atual',
      'Ações',
    ])

    // Column headers share the same label scale, in sentence case, and never
    // wrap mid-label ("Vínculo / destino", "Saldo atual").
    for (const header of headers) {
      expect(header).toHaveClass(
        'text-xs',
        'font-semibold',
        'tracking-wide',
        'text-slate-500',
        'whitespace-nowrap',
      )
    }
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

  it('clamps an orphaned page after deleting its last row', async () => {
    await seedManyExpenses(11)
    renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 11/)
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText(/Mostrando 11–11 de 11/)).toBeInTheDocument()

    const [lastRow] = activeRows()
    await user.click(
      within(lastRow as HTMLTableRowElement).getByRole('button', {
        name: /^Excluir Movimentação:/,
      }),
    )

    // Wait for the confirmation dialog (ConfirmDeleteDialog)
    const deleteDialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente movimentação\?/,
    })
    await user.click(
      within(deleteDialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    // Page 2 no longer exists: the list falls back to the last valid page.
    await waitFor(() =>
      expect(screen.getByText(/Mostrando 1–10 de 10/)).toBeInTheDocument(),
    )
    expect(screen.queryByText(/Página \d+ de \d+/)).not.toBeInTheDocument()
    expect(activeRows()).toHaveLength(10)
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

    // Filter by Vínculo / Destino (Receita "Salário") - should still show the row
    await user.selectOptions(
      screen.getByLabelText('Vínculo / destino'),
      'Salário',
    )
    expect((await screen.findAllByText('Salário')).length).toBeGreaterThan(0)

    // Filter by Vínculo / Destino (Envelope "Mercado") - should hide the row
    await user.selectOptions(
      screen.getByLabelText('Vínculo / destino'),
      'Mercado',
    )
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
        name: /^Editar Movimentação:/,
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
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

  it('deletes a movement directly and shows the confirmation dialog', async () => {
    await seedExpenses()
    renderHistory()

    const user = userEvent.setup()
    const [firstPurchase] = await screen.findAllByText('Compras')
    const row = firstPurchase!.closest('tr')
    expect(row).not.toBeNull()

    // Click delete button
    await user.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: /^Excluir Movimentação:/,
      }),
    )

    // Wait for the confirmation dialog (ConfirmDeleteDialog)
    const deleteDialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente movimentação\?/,
    })
    expect(deleteDialog).toBeInTheDocument()

    // Check dialog content
    expect(within(deleteDialog).getAllByText(/Compras/).length).toBeGreaterThan(
      0,
    )
    expect(
      within(deleteDialog).getByText(/Esta ação não pode ser desfeita/),
    ).toBeInTheDocument()

    // Confirm deletion
    await user.click(
      within(deleteDialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    // Wait for dialog to close and movement to be deleted
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    // Movement should be gone
    const remaining = await service.list({ includeArchived: true })
    expect(remaining.map((movement) => movement.description)).not.toContain(
      'Compras',
    )
  })

  it('filters work independently and reset pagination', async () => {
    await seedManyExpenses(15)
    renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 15/)
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText(/Mostrando 11–15 de 15/)).toBeInTheDocument()

    // Filter by Tipo
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada')
    expect(
      await screen.findByText('Nenhuma Movimentação corresponde aos filtros.'),
    ).toBeInTheDocument()

    // Clear filter should reset to first page
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Todos')
    expect(await screen.findByText(/Mostrando 1–10 de 15/)).toBeInTheDocument()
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

  it('uses the compact Extrato widths and stacks the Vínculo pill above the reference name', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()

    const headers = await screen.findAllByRole('columnheader')
    for (const header of headers) {
      expect(header).toHaveClass('px-3', 'py-3')
    }

    const [row] = activeRows()
    expect(row).not.toBeNull()
    const cells = (row as HTMLTableRowElement).cells
    for (const cell of Array.from(cells)) {
      expect(cell).toHaveClass('px-3', 'py-4')
    }

    // Descrição is reduced from 16rem to the compact 8rem budget.
    expect(cells[1]?.firstElementChild).toHaveClass(
      'w-[8rem]',
      'max-w-[8rem]',
      'min-w-0',
    )
    // Fonte / origem name is capped at 7rem (kept whole via title).
    const sourceName = within(row as HTMLTableRowElement).getByText('Carteira')
    expect(sourceName).toHaveClass('block', 'max-w-[7rem]', 'truncate')

    const transferRow = (
      await screen.findByText('Transferência para Nubank')
    ).closest('tr')
    if (transferRow === null) throw new Error('transfer row not found')
    const refCell = (transferRow as HTMLTableRowElement).cells[4]
    if (refCell === undefined) throw new Error('reference cell not found')
    const pillTrigger = within(refCell).getByText('FNT').closest('button')
    expect(pillTrigger).not.toBeNull()
    expect(pillTrigger).toHaveClass(
      'inline-flex',
      'items-center',
      'whitespace-nowrap',
    )
    const pillRoot = pillTrigger!.parentElement
    expect(pillRoot).toHaveClass('relative', 'inline-flex')
    const pillLine = pillRoot!.parentElement
    expect(pillLine).toHaveClass(
      'inline-flex',
      'items-center',
      'whitespace-nowrap',
    )
    expect(within(pillLine as HTMLElement).getByText('→')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    const cellBlock = pillLine!.parentElement
    expect(cellBlock).toHaveClass('flex', 'flex-col', 'items-start')

    const referenceName = within(refCell).getByText('Banco Nubank')
    expect(referenceName).toHaveClass(
      'mt-1',
      'block',
      'max-w-[7rem]',
      'truncate',
    )
    expect(referenceName).toHaveAttribute('title', 'Banco Nubank')
    expect(referenceName.parentElement).toBe(cellBlock)
  })

  it('keeps the line structure: Valor, Saldo atual and Ações do not wrap', async () => {
    await seedExpenses()
    renderHistory()

    await screen.findAllByText('Compras')
    const [row] = activeRows()
    expect(row).not.toBeNull()

    const cells = (row as HTMLTableRowElement).cells

    // Column order: Data(0), Descrição(1), Tipo(2), Fonte(3), Vínculo(4), Valor(5), Saldo atual(6), Ações(7)
    expect(cells[5]).toHaveClass(
      'min-w-[8rem]',
      'shrink-0',
      'whitespace-nowrap',
      'tabular-nums',
      'text-right',
    )
    expect(cells[6]).toHaveClass('whitespace-nowrap')
    expect(cells[7]).toHaveClass(
      'min-w-max',
      'sm:sticky',
      'sm:right-0',
      'sm:border-l',
      'sm:border-slate-200',
    )

    // The Ações header is pinned to the same right edge as its cells.
    const headers = screen.getAllByRole('columnheader')
    expect(headers[headers.length - 1]).toHaveClass(
      'bg-slate-50',
      'sm:sticky',
      'sm:right-0',
      'sm:border-l',
    )

    // Both action buttons have whitespace-nowrap
    expect(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: /^Editar Movimentação:/,
      }),
    ).toHaveClass('whitespace-nowrap')
    expect(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: /^Excluir Movimentação:/,
      }),
    ).toHaveClass('whitespace-nowrap')
  })

  it('expands a long description inline without a popover', async () => {
    const longDescription =
      'Compra de supermercado com vários itens e observações importantes'
    // Long text overflowing the 8rem preview cell: the trigger must show.
    mockPreviewLayout({ scrollWidth: 420, clientWidth: 128 })
    await service.createExpense({
      amount: 1_000,
      date: '2026-12-06',
      description: longDescription,
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderHistory()
    const user = userEvent.setup()

    const row = (await screen.findByText(longDescription)).closest('tr')
    expect(row).not.toBeNull()

    const toggle = within(row as HTMLTableRowElement).getByRole('button', {
      name: /Expandir descrição/,
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(
      within(row as HTMLTableRowElement).getByText(longDescription),
    ).toHaveClass('truncate')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(row as HTMLTableRowElement).getByText(longDescription),
    ).toHaveClass('whitespace-normal', 'break-words')

    // Collapse back: the trigger becomes "Recolher" and the text truncates again.
    const collapse = within(row as HTMLTableRowElement).getByRole('button', {
      name: /Recolher descrição/,
    })
    await user.click(collapse)
    expect(
      within(row as HTMLTableRowElement).getByText(longDescription),
    ).toHaveClass('truncate')
  })

  it('shows the Expandir trigger for a mid-length description that visually overflows (regression: #69)', async () => {
    // 35 characters — the reported case ("Compras no supermercado Menor Pr…").
    // The old character-count rule (limit 40) rendered the preview truncated
    // with a title but without the trigger; the rule now follows the rendered
    // overflow of the preview, not the string length.
    const description = 'Compras no supermercado Menor Preço'
    expect(description).toHaveLength(35)
    mockPreviewLayout({ scrollWidth: 320, clientWidth: 128 })

    await service.createExpense({
      amount: 1_000,
      date: '2026-12-06',
      description,
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderHistory()

    const row = (await screen.findByText(description)).closest('tr')
    expect(row).not.toBeNull()
    expect(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: /Expandir descrição/,
      }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(
      within(row as HTMLTableRowElement).getByText(description),
    ).toHaveClass('truncate')
  })

  it('keeps the Expandir trigger off for a short description that fits', async () => {
    mockPreviewLayout({ scrollWidth: 100, clientWidth: 128 })

    // "Padaria" avoids the seeded "Mercado" envelope name, which also
    // renders in the Vínculo / destino cell.
    await service.createExpense({
      amount: 500,
      date: '2026-12-07',
      description: 'Padaria',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    renderHistory()

    const row = (await screen.findByText('Padaria')).closest('tr')
    expect(row).not.toBeNull()
    expect(
      within(row as HTMLTableRowElement).queryByRole('button', {
        name: /Expandir descrição/,
      }),
    ).toBeNull()
  })
})
