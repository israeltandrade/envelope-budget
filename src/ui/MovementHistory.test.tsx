import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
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

const REFERENCE_COLUMN_LABEL =
  'Receita / Envelope — Transferência para Fonte de saldo'
const REFERENCE_COLUMN_TEXT = 'REC / ENV / Transf. → FNT'

type LayoutMetrics = { scrollWidth: number; clientWidth: number }

/**
 * jsdom computes no layout: scrollWidth/clientWidth are permanently 0.
 * These prototype getters stand in for the browser's layout engine so the
 * description and source-name overflow measurements observe real values.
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

  const selectionRegion = () =>
    screen.queryByRole('region', { name: 'Seleção de Movimentações' })

  const rowCheckbox = (description: string, dateLabel: string) =>
    screen.getByRole('checkbox', {
      name: `Selecionar Movimentação: ${description} (${dateLabel})`,
    })

  const headerCheckbox = () =>
    screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Selecionar todas as Movimentações da página',
    })

  const expenseCheckbox = (day: number) =>
    rowCheckbox(`Compra ${day}`, `${String(day).padStart(2, '0')}/11/2026`)

  async function shiftClick(
    user: ReturnType<typeof userEvent.setup>,
    element: HTMLElement,
  ) {
    await user.keyboard('{Shift>}')
    await user.click(element)
    await user.keyboard('{/Shift}')
  }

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
    expect(screen.getByLabelText('Valor mínimo')).toHaveAttribute(
      'placeholder',
      'Mín.',
    )
    expect(screen.getByLabelText('Valor máximo')).toHaveAttribute(
      'placeholder',
      'Máx.',
    )
  })

  it('shows column headers in the correct order with a single-line reference label', async () => {
    await seedExpenses()
    renderHistory()

    const headers = await screen.findAllByRole('columnheader')
    const headerNames = headers.map((h) => h.textContent?.trim())

    // Expected order: Seleção, Data, Descrição, Tipo, Fonte de saldo, REC / ENV / Transf. → FNT, Valor, Saldo atual, Ações
    expect(headerNames).toEqual([
      '',
      'Data',
      'Descrição',
      'Tipo',
      'Fonte de saldo',
      REFERENCE_COLUMN_TEXT,
      'Valor',
      'Saldo atual',
      'Ações',
    ])

    // Column headers share the same label scale, in sentence case, and never
    // wrap mid-label ("Fonte de saldo", "Saldo atual").
    for (const header of headers.slice(1)) {
      expect(header).toHaveClass(
        'text-xs',
        'font-semibold',
        'tracking-wide',
        'text-slate-500',
        'whitespace-nowrap',
      )
    }

    // The reference column header uses a compact single-line text label
    // (no pills) and keeps the full accessible name for screen readers.
    const referenceHeader = headers[5] as HTMLElement
    const referenceSortButton = within(referenceHeader).getByRole('button', {
      name: REFERENCE_COLUMN_LABEL,
    })
    expect(referenceSortButton).toHaveClass('whitespace-nowrap')
    expect(
      within(referenceHeader).getByText(REFERENCE_COLUMN_TEXT),
    ).toBeInTheDocument()
    expect(within(referenceHeader).queryByText('REC')).not.toBeInTheDocument()
  })

  it('shows the reference filter label on one line with the accessible name', async () => {
    await seedExpenses()
    renderHistory()
    await screen.findByText('Compras')

    const referenceSelect = screen.getByRole('combobox', {
      name: REFERENCE_COLUMN_LABEL,
    })
    expect(referenceSelect.tagName).toBe('SELECT')
    const filterLabel = document.querySelector(
      'label[for="extrato-reference"]',
    ) as HTMLElement | null
    expect(filterLabel).not.toBeNull()
    expect(filterLabel).toHaveTextContent(REFERENCE_COLUMN_TEXT)
    expect(filterLabel).toHaveClass('whitespace-nowrap')
    expect(within(filterLabel!).queryByText('REC')).not.toBeInTheDocument()
  })

  it('shows expense reference as ENV pill with envelope name in the reference column', async () => {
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

    // Filter by reference (Receita "Salário") - should still show the row
    await user.selectOptions(
      screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
      'Salário',
    )
    expect((await screen.findAllByText('Salário')).length).toBeGreaterThan(0)

    // Filter by reference (Envelope "Mercado") - should hide the row
    await user.selectOptions(
      screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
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

  it('shows transfer reference as Transf. → FNT pill with destination name in the reference column', async () => {
    await seedTransfer()
    renderHistory()

    const transferRow = (
      await screen.findByText('Transferência para Nubank')
    ).closest('tr')
    expect(transferRow).not.toBeNull()

    // Fonte de saldo shows the source (Carteira)
    expect(within(transferRow!).getByText('Carteira')).toBeInTheDocument()

    // Reference cell shows Transf. → FNT pill + colon and destination name
    expect(within(transferRow!).getByText('Transf.')).toBeInTheDocument()
    expect(within(transferRow!).getByText('FNT')).toBeInTheDocument()
    expect(within(transferRow!).getByText('Banco Nubank')).toBeInTheDocument()

    // Screen reader text "para" for accessibility
    expect(
      within(transferRow!).getByText('para', { selector: '.sr-only' }),
    ).toBeInTheDocument()
  })

  it('uses the compact Extrato widths and stacks the reference pill above the reference name', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()

    const headers = await screen.findAllByRole('columnheader')
    headers.forEach((header, index) => {
      // The Ações sticky column (last) is w-px (shrink-to-content) with px-2,
      // and Saldo atual trims its right padding to pr-2, so the outer gaps
      // share the same 8px rhythm as gap-2 between the buttons. Fonte de
      // saldo and Referência share the 9rem column budget with px-2 headers
      // so the sort icon stays clear of the reference label; the other
      // compact columns keep px-3.
      if (index === headers.length - 1) {
        expect(header).toHaveClass('w-px', 'px-2', 'py-3')
      } else if (index === headers.length - 2) {
        expect(header).toHaveClass('pl-3', 'pr-2', 'py-3')
      } else if (index === 4 || index === 5) {
        expect(header).toHaveClass('w-[9rem]', 'max-w-[9rem]', 'px-2', 'py-3')
      } else {
        expect(header).toHaveClass('px-3', 'py-3')
      }
    })

    const [row] = activeRows()
    expect(row).not.toBeNull()
    const cells = (row as HTMLTableRowElement).cells
    Array.from(cells).forEach((cell, index) => {
      // The Ações cell (last) is w-px with px-2; Saldo atual is pl-3 pr-2;
      // the rest px-3.
      if (index === cells.length - 1) {
        expect(cell).toHaveClass('w-px', 'px-2', 'py-4')
      } else if (index === cells.length - 2) {
        expect(cell).toHaveClass('pl-3', 'pr-2', 'py-4')
      } else {
        expect(cell).toHaveClass('px-3', 'py-4')
      }
    })

    // Descrição absorbs the width freed by the 9rem source/reference caps,
    // growing to 15rem so the useful width carries more text.
    expect(cells[2]?.firstElementChild).toHaveClass(
      'w-[15rem]',
      'min-w-[15rem]',
      'max-w-none',
    )
    // Fonte de saldo name shares the 9rem cap with the reference name.
    const sourceName = within(row as HTMLTableRowElement).getByText('Carteira')
    expect(sourceName).toHaveClass('block', 'max-w-[9rem]', 'truncate')
    expect(cells[4]?.firstElementChild).toHaveClass(
      'w-[9rem]',
      'max-w-[9rem]',
      'min-w-0',
    )

    const transferRow = (
      await screen.findByText('Transferência para Nubank')
    ).closest('tr')
    if (transferRow === null) throw new Error('transfer row not found')
    const refCell = (transferRow as HTMLTableRowElement).cells[5]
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
      'max-w-[9rem]',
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

    // Column order: Seleção(0), Data(1), Descrição(2), Tipo(3), Fonte de saldo(4), Referência(5), Valor(6), Saldo atual(7), Ações(8)
    expect(cells[6]).toHaveClass(
      'min-w-[8rem]',
      'shrink-0',
      'whitespace-nowrap',
      'tabular-nums',
      'text-right',
    )
    expect(cells[7]).toHaveClass(
      'pl-3',
      'pr-2',
      'whitespace-nowrap',
      'text-right',
    )
    expect(cells[8]).toHaveClass(
      'w-px',
      'min-w-max',
      'px-2',
      'sm:sticky',
      'sm:right-0',
      'sm:border-l',
      'sm:border-slate-200',
    )
    // The Ações cell is a compact, centered sticky column: w-px prevents the
    // table's extra width from inflating it, while px-2 plus pr-2 on Saldo
    // atual keeps the four horizontal gaps in the 8px rhythm, matching gap-2
    // between Editar and Excluir.
    expect(
      within(row as HTMLTableRowElement)
        .getByRole('button', { name: /^Editar Movimentação:/ })
        .closest('div'),
    ).toHaveClass('flex', 'items-center', 'justify-center', 'gap-2')

    // The Ações header is pinned to the same right edge and centers its label
    // over the button column.
    const headers = screen.getAllByRole('columnheader')
    expect(headers[headers.length - 1]).toHaveClass(
      'bg-slate-50',
      'w-px',
      'px-2',
      'sm:sticky',
      'sm:right-0',
      'sm:border-l',
      'text-center',
    )
    expect(headers[headers.length - 1]).not.toHaveClass('text-right')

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

  it('aligns the four first-row filter labels and bottom-aligns their controls', () => {
    renderHistory()
    // The outer filters fieldset (first in DOM) wraps the two filter rows.
    const filtersFieldset = document.querySelector('fieldset')
    expect(filtersFieldset).not.toBeNull()
    const rows = Array.from(
      filtersFieldset!.querySelectorAll(':scope > div.grid'),
    )
    expect(rows).toHaveLength(2)

    // Both rows use the same 3-slot grid with items-end so their columns line
    // up perfectly and all controls share the same baseline axis.
    for (const row of rows) {
      expect(row).toHaveClass(
        'grid',
        'items-end',
        'gap-4',
        'sm:grid-cols-2',
        'lg:grid-cols-3',
      )
    }

    // No nested Período group: date fields are plain siblings of Descrição and
    // Tipo on the first row.
    expect(
      screen.queryByRole('group', { name: 'Período' }),
    ).not.toBeInTheDocument()

    // Linha 1: Data inicial, Data final, Descrição and Tipo share the same
    // mb-2 spacing, keeping all four labels on the same vertical axis.
    const line1Labels = ['Data inicial', 'Data final', 'Descrição', 'Tipo']
    for (const labelText of line1Labels) {
      const label = within(rows[0] as HTMLElement).getByText(labelText, {
        selector: 'label',
      })
      expect(label).toHaveClass(
        'mb-2',
        'block',
        'text-xs',
        'font-medium',
        'text-slate-600',
      )
    }

    // Linha 2: Valor mínimo and Valor máximo share the same spacing.
    const line2Labels = ['Valor mínimo', 'Valor máximo']
    for (const labelText of line2Labels) {
      const label = within(rows[1] as HTMLElement).getByText(labelText, {
        selector: 'label',
      })
      expect(label).toHaveClass(
        'mb-2',
        'block',
        'text-xs',
        'font-medium',
        'text-slate-600',
      )
    }

    // The empty date state keeps its softened text color.
    expect(screen.getByLabelText('Data inicial')).toHaveClass('text-slate-400')
    expect(screen.getByLabelText('Data final')).toHaveClass('text-slate-400')
  })

  it('centraliza os checkboxes de seleção do cabeçalho e das linhas', async () => {
    await seedExpenses()
    renderHistory()

    await screen.findAllByText('Compras')

    // O checkbox do cabeçalho e o de cada linha são centrais na célula
    // (block + mx-auto sobre o eixo align-middle do th/td), independentes
    // da quebra de linha de Descrição, Fonte de saldo ou Referência.
    const header = headerCheckbox()
    expect(header).toHaveClass('block', 'mx-auto')

    const [row] = activeRows()
    expect(row).not.toBeNull()
    const rowCheckboxEl = within(row as HTMLTableRowElement).getByRole(
      'checkbox',
    )
    expect(rowCheckboxEl).toHaveClass('block', 'mx-auto')
    expect(
      within(row as HTMLTableRowElement).getByRole('checkbox'),
    ).toHaveAttribute(
      'aria-label',
      'Selecionar Movimentação: Compras (05/12/2026)',
    )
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

  it('expands a long source name inline without a popover', async () => {
    const longSourceName = 'Conta Corrente Principal de Longo Nome'
    const source = await sourcesService.create({
      name: longSourceName,
      initialBalance: 100_000,
      minimumBalance: 20_000,
    })
    // Long source name overflowing the 9rem preview cell: the trigger must show.
    mockPreviewLayout({ scrollWidth: 260, clientWidth: 144 })
    await service.createExpense({
      amount: 1_000,
      date: '2026-12-06',
      description: 'Compra fonte longa',
      sourceId: source.id,
      envelopeId: 'market',
    })
    renderHistory()
    const user = userEvent.setup()

    const row = (await screen.findByText('Compra fonte longa')).closest('tr')
    expect(row).not.toBeNull()
    const sourceName = within(row as HTMLTableRowElement).getByText(
      longSourceName,
    )

    const toggle = within(row as HTMLTableRowElement).getByRole('button', {
      name: new RegExp(`Expandir fonte: ${longSourceName}`),
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAttribute('aria-controls', sourceName.id)
    expect(sourceName).toHaveClass('block', 'max-w-[9rem]', 'truncate')
    expect(sourceName).toHaveAttribute('title', longSourceName)

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(sourceName).toHaveClass(
      'block',
      'max-w-[9rem]',
      'whitespace-normal',
      'break-words',
    )
    expect(sourceName).not.toHaveAttribute('title')

    // Collapse back: the trigger becomes "Recolher" and the name truncates again.
    const collapse = within(row as HTMLTableRowElement).getByRole('button', {
      name: new RegExp(`Recolher fonte: ${longSourceName}`),
    })
    await user.click(collapse)
    expect(sourceName).toHaveClass('block', 'max-w-[9rem]', 'truncate')
  })

  it('keeps the Expandir trigger off for a short source name that fits', async () => {
    mockPreviewLayout({ scrollWidth: 80, clientWidth: 144 })
    await seedExpenses()
    renderHistory()

    const row = (await screen.findByText('Compras')).closest('tr')
    expect(row).not.toBeNull()
    expect(
      within(row as HTMLTableRowElement).queryByRole('button', {
        name: /Expandir fonte/,
      }),
    ).toBeNull()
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
    // renders in the reference cell.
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

  it('selects rows only through checkboxes and shows the contextual selection bar', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    const compras = await screen.findByRole('checkbox', {
      name: 'Selecionar Movimentação: Compras (05/12/2026)',
    })
    const salario = rowCheckbox('Salário', '01/12/2026')
    expect(compras).not.toBeChecked()
    expect(selectionRegion()).not.toBeInTheDocument()

    // Clicking the row itself never selects it.
    await user.click(screen.getByText('05/12/2026'))
    expect(compras).not.toBeChecked()
    expect(selectionRegion()).not.toBeInTheDocument()

    await user.click(compras)
    expect(compras).toBeChecked()
    const region = selectionRegion()
    expect(region).not.toBeNull()
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(
      within(region as HTMLElement).getByText('1 selecionada'),
    ).toBeInTheDocument()
    expect(
      within(region as HTMLElement).getByRole('button', {
        name: 'Excluir selecionadas',
      }),
    ).toBeInTheDocument()

    await user.click(salario)
    expect(
      within(region as HTMLElement).getByText('2 selecionadas'),
    ).toBeInTheDocument()

    await user.click(
      within(region as HTMLElement).getByRole('button', {
        name: 'Limpar seleção',
      }),
    )
    expect(selectionRegion()).not.toBeInTheDocument()
    expect(compras).not.toBeChecked()
    expect(salario).not.toBeChecked()

    // Keyboard activation (Space) toggles exactly like a click.
    compras.focus()
    await user.keyboard(' ')
    expect(compras).toBeChecked()
    expect(
      within(selectionRegion() as HTMLElement).getByText('1 selecionada'),
    ).toBeInTheDocument()
  })

  it('keeps selection across pages while the header checkbox acts only on the current page', async () => {
    await seedManyExpenses(15)
    renderHistory()
    const user = userEvent.setup()

    await screen.findByText(/Mostrando 1–10 de 15/)
    const header = headerCheckbox()
    expect(header).not.toBeChecked()
    expect(header.indeterminate).toBe(false)

    await user.click(expenseCheckbox(15))
    expect(header.indeterminate).toBe(true)
    expect(header).not.toBeChecked()

    // Indeterminate header click marks the whole current page.
    await user.click(header)
    expect(header).toBeChecked()
    expect(header.indeterminate).toBe(false)
    const region = selectionRegion() as HTMLElement
    expect(within(region).getByText('10 selecionadas')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–15 de 15/)
    expect(within(region).getByText('10 selecionadas')).toBeInTheDocument()
    expect(headerCheckbox()).not.toBeChecked()
    expect(headerCheckbox().indeterminate).toBe(false)

    const firstOnSecondPage = activeRows()[0] as HTMLTableRowElement
    await user.click(within(firstOnSecondPage).getByRole('checkbox'))
    expect(headerCheckbox().indeterminate).toBe(true)
    expect(within(region).getByText('11 selecionadas')).toBeInTheDocument()

    await user.click(headerCheckbox())
    expect(headerCheckbox()).toBeChecked()
    expect(within(region).getByText('15 selecionadas')).toBeInTheDocument()

    // Unchecking the page clears only this page; page 1 stays selected.
    await user.click(headerCheckbox())
    expect(headerCheckbox()).not.toBeChecked()
    expect(within(region).getByText('10 selecionadas')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Página anterior' }))
    await screen.findByText(/Mostrando 1–10 de 15/)
    expect(headerCheckbox()).toBeChecked()
  })

  it('supports Shift+Click range from the last toggled row and Space for the anchor', async () => {
    await seedManyExpenses(5)
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–5 de 5/)

    // Anchor at the first row (Compra 5).
    await user.click(expenseCheckbox(5))

    // Shift+Click an unchecked row marks the inclusive interval.
    await shiftClick(user, expenseCheckbox(3))
    expect(expenseCheckbox(5)).toBeChecked()
    expect(expenseCheckbox(4)).toBeChecked()
    expect(expenseCheckbox(3)).toBeChecked()
    expect(expenseCheckbox(2)).not.toBeChecked()
    expect(expenseCheckbox(1)).not.toBeChecked()

    // Shift+Click on a checked row unmarks the interval, preserving outside rows.
    await shiftClick(user, expenseCheckbox(4))
    expect(expenseCheckbox(5)).not.toBeChecked()
    expect(expenseCheckbox(4)).not.toBeChecked()
    expect(expenseCheckbox(3)).toBeChecked()

    // A plain click moves the anchor to Compra 2.
    await user.click(expenseCheckbox(2))
    expect(expenseCheckbox(2)).toBeChecked()
    await shiftClick(user, expenseCheckbox(1))
    expect(expenseCheckbox(3)).toBeChecked()
    expect(expenseCheckbox(2)).toBeChecked()
    expect(expenseCheckbox(1)).toBeChecked()

    // Space toggles and becomes the new anchor (Compra 4), so a following
    // Shift+Click spans 4..2 instead of acting as a plain click.
    await user.click(
      within(selectionRegion() as HTMLElement).getByRole('button', {
        name: 'Limpar seleção',
      }),
    )
    expenseCheckbox(4).focus()
    await user.keyboard(' ')
    expect(expenseCheckbox(4)).toBeChecked()
    await shiftClick(user, expenseCheckbox(2))
    expect(expenseCheckbox(5)).not.toBeChecked()
    expect(expenseCheckbox(4)).toBeChecked()
    expect(expenseCheckbox(3)).toBeChecked()
    expect(expenseCheckbox(2)).toBeChecked()
    expect(expenseCheckbox(1)).not.toBeChecked()
  })

  it('resets the Shift+Click anchor on sort, page size, pagination and header clicks', async () => {
    await seedManyExpenses(15)
    const first = renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–10 de 15/)

    // Sorting clears the anchor: Shift+Click becomes a plain click.
    await user.click(expenseCheckbox(6))
    await user.click(screen.getByRole('button', { name: 'Data' }))
    await shiftClick(user, expenseCheckbox(3))
    expect(expenseCheckbox(5)).not.toBeChecked()
    expect(expenseCheckbox(4)).not.toBeChecked()
    expect(expenseCheckbox(3)).toBeChecked()
    expect(expenseCheckbox(6)).toBeChecked()

    // Changing page size preserves selection but clears the anchor.
    await user.click(screen.getByRole('button', { name: 'Data' })) // restore original order
    await user.click(screen.getByRole('button', { name: 'Limpar seleção' }))
    await user.click(expenseCheckbox(15)) // anchor at Compra 15
    await user.selectOptions(screen.getByLabelText('Por página'), '20')
    await shiftClick(user, expenseCheckbox(13))
    expect(expenseCheckbox(14)).not.toBeChecked()
    expect(expenseCheckbox(13)).toBeChecked()
    expect(expenseCheckbox(15)).toBeChecked()

    // Paginating away and back clears the anchor too.
    await user.selectOptions(screen.getByLabelText('Por página'), '10')
    await user.click(screen.getByRole('button', { name: 'Limpar seleção' }))
    await user.click(expenseCheckbox(15))
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await user.click(screen.getByRole('button', { name: 'Página anterior' }))
    await shiftClick(user, expenseCheckbox(13))
    expect(expenseCheckbox(14)).not.toBeChecked()
    expect(expenseCheckbox(13)).toBeChecked()
    expect(expenseCheckbox(15)).toBeChecked()

    // Header checkbox click clears the anchor and ignores Shift.
    await shiftClick(user, headerCheckbox())
    expect(headerCheckbox()).toBeChecked()
    // All are selected except... all rows on page are selected; Shift+Click
    // a checked row would unmark a range if the old anchor survived. With no
    // anchor it just toggles that row.
    await shiftClick(user, expenseCheckbox(13))
    expect(expenseCheckbox(13)).not.toBeChecked()
    expect(expenseCheckbox(14)).toBeChecked()
    expect(expenseCheckbox(15)).toBeChecked()

    first.unmount()
  })

  it('clears the selection whenever any filter changes, including Limpar filtros', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText('Compras')

    async function selectAndChange(change: () => Promise<void>) {
      const checkbox = screen.getAllByRole('checkbox', {
        name: /^Selecionar Movimentação:/,
      })[0] as HTMLInputElement
      await user.click(checkbox)
      expect(selectionRegion()).not.toBeNull()
      await change()
      expect(selectionRegion()).not.toBeInTheDocument()
    }

    await selectAndChange(async () => {
      await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    })
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Todos')

    await selectAndChange(async () => {
      await user.selectOptions(screen.getByLabelText('Fonte de saldo'), 'banco')
    })
    await user.selectOptions(screen.getByLabelText('Fonte de saldo'), 'all')

    await selectAndChange(async () => {
      await user.selectOptions(
        screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
        'envelope:market',
      )
    })
    await user.selectOptions(
      screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
      'all',
    )

    const dateFrom = screen.getByLabelText('Data inicial') as HTMLInputElement
    await selectAndChange(async () => {
      fireEvent.change(dateFrom, { target: { value: '2026-12-01' } })
    })
    fireEvent.change(dateFrom, { target: { value: '' } })

    await selectAndChange(async () => {
      await user.type(screen.getByLabelText('Descrição'), 'Compra')
    })
    await user.clear(screen.getByLabelText('Descrição'))

    await selectAndChange(async () => {
      await user.type(screen.getByLabelText('Valor mínimo'), '1')
    })
    await user.clear(screen.getByLabelText('Valor mínimo'))

    await selectAndChange(async () => {
      await user.type(screen.getByLabelText('Valor máximo'), '999')
    })
    await user.clear(screen.getByLabelText('Valor máximo'))

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    const checkbox = screen.getByRole('checkbox', {
      name: /^Selecionar Movimentação:/,
    })
    await user.click(checkbox)
    expect(selectionRegion()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(selectionRegion()).not.toBeInTheDocument()
    expect(checkbox).not.toBeChecked()
  })

  it('prunes selected ids removed by a refetch', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    const compras = await screen.findByRole('checkbox', {
      name: 'Selecionar Movimentação: Compras (05/12/2026)',
    })
    const salario = rowCheckbox('Salário', '01/12/2026')
    await user.click(compras)
    await user.click(salario)
    expect(
      within(selectionRegion() as HTMLElement).getByText('2 selecionadas'),
    ).toBeInTheDocument()

    const row = screen.getByText('Compras').closest('tr') as HTMLTableRowElement
    await user.click(
      within(row).getByRole('button', { name: /^Excluir Movimentação:/ }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: /Excluir permanentemente movimentação\?/,
    })
    await user.click(
      within(dialog).getByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(
        within(selectionRegion() as HTMLElement).getByText('1 selecionada'),
      ).toBeInTheDocument(),
    )
    expect(rowCheckbox('Salário', '01/12/2026')).toBeChecked()
  })

  it('opens the batch confirmation for one selected movement, focuses Cancelar and preserves selection', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('checkbox', {
        name: 'Selecionar Movimentação: Compras (05/12/2026)',
      }),
    )
    const region = selectionRegion() as HTMLElement
    await user.click(
      within(region).getByRole('button', { name: 'Excluir selecionadas' }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente movimentação?',
    })
    expect(dialog).toHaveTextContent(
      'Você está prestes a excluir 1 Movimentação selecionada. Esta ação não pode ser desfeita.',
    )
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(40_000)}`,
    )
    expect(
      within(dialog).getByRole('button', { name: 'Cancelar' }),
    ).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(
      within(selectionRegion() as HTMLElement).getByText('1 selecionada'),
    ).toBeInTheDocument()
    expect(rowCheckbox('Compras', '05/12/2026')).toBeChecked()
  })

  it('confirms a plural batch with a 20-row preview cap and removes all selected', async () => {
    await seedManyExpenses(25)
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–10 de 25/)

    await user.selectOptions(screen.getByLabelText('Por página'), '50')
    await screen.findByText(/Mostrando 1–25 de 25/)
    await user.click(headerCheckbox())
    const region = selectionRegion() as HTMLElement
    expect(within(region).getByText('25 selecionadas')).toBeInTheDocument()
    await user.click(
      within(region).getByRole('button', { name: 'Excluir selecionadas' }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente 25 movimentações?',
    })
    expect(dialog).toHaveTextContent(
      'Você está prestes a excluir 25 Movimentações selecionadas. Esta ação não pode ser desfeita.',
    )
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(20)
    expect(
      within(dialog).getByText('e mais 5 Movimentações…'),
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(32_500)}`,
    )

    await user.click(
      within(dialog).getByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(selectionRegion()).not.toBeInTheDocument()
    expect(
      await screen.findByText('Nenhuma Movimentação registrada ainda.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(await service.list({ includeArchived: true })).toHaveLength(0)
  })

  it('deletes only selected movements of mixed types without a Transferências warning', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()
    const user = userEvent.setup()

    const compras = await screen.findByRole('checkbox', {
      name: 'Selecionar Movimentação: Compras (05/12/2026)',
    })
    const transfer = rowCheckbox('Transferência para Nubank', '10/12/2026')
    await user.click(compras)
    await user.click(transfer)
    await user.click(
      within(selectionRegion() as HTMLElement).getByRole('button', {
        name: 'Excluir selecionadas',
      }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente 2 movimentações?',
    })
    expect(dialog).not.toHaveTextContent(
      'As Transferências para outras Fontes também serão excluídas',
    )
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(60_000)}`,
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(selectionRegion()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const remaining = await service.list({ includeArchived: true })
    expect(remaining.map((movement) => movement.description)).toEqual([
      'Salário',
    ])
  })

  it('keeps the batch dialog open with an inline error and deletes nothing when a selected id vanished', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('checkbox', {
        name: 'Selecionar Movimentação: Compras (05/12/2026)',
      }),
    )
    await user.click(rowCheckbox('Salário', '01/12/2026'))
    await user.click(
      within(selectionRegion() as HTMLElement).getByRole('button', {
        name: 'Excluir selecionadas',
      }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente 2 movimentações?',
    })

    const compras = (await service.list({ includeArchived: true })).find(
      (movement) => movement.description === 'Compras',
    )
    if (compras === undefined) {
      throw new Error('Movimentação Compras não encontrada')
    }
    await deletionService.purge({ kind: 'transaction', id: compras.id })

    await user.click(
      within(dialog).getByRole('button', { name: 'Excluir permanentemente' }),
    )
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Movimentação não encontrada.',
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // The surviving selected movement was not deleted.
    const remaining = await service.list({ includeArchived: true })
    expect(remaining.map((movement) => movement.description)).toEqual([
      'Salário',
    ])
    expect(remaining[0]?.id).not.toBe(compras.id)

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(
      within(selectionRegion() as HTMLElement).getByText('2 selecionadas'),
    ).toBeInTheDocument()
  })

  it('clears the selection and clamps the page after deleting the last row of page 2', async () => {
    await seedManyExpenses(11)
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–10 de 11/)
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–11 de 11/)

    const lastRow = activeRows()[0] as HTMLTableRowElement
    await user.click(within(lastRow).getByRole('checkbox'))
    await user.click(
      within(selectionRegion() as HTMLElement).getByRole('button', {
        name: 'Excluir selecionadas',
      }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente movimentação?',
    })
    await user.click(
      within(dialog).getByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.getByText(/Mostrando 1–10 de 10/)).toBeInTheDocument(),
    )
    expect(selectionRegion()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('Compra 1')).not.toBeInTheDocument()
    expect(screen.getByText('Compra 11')).toBeInTheDocument()
    expect(await service.list({ includeArchived: true })).toHaveLength(10)
  })

  it('filters by an inclusive De/Até date range with open ends and future dates', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()
    await screen.findByText('Compras')

    const dateFrom = screen.getByLabelText('Data inicial') as HTMLInputElement
    const dateTo = screen.getByLabelText('Data final') as HTMLInputElement
    expect(dateFrom).toHaveAttribute('type', 'date')
    expect(dateTo).toHaveAttribute('type', 'date')
    expect(
      screen.queryByRole('combobox', { name: 'Período' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar período' }),
    ).not.toBeInTheDocument()

    const bodyText = () =>
      screen.getByRole('table').querySelector('tbody')?.textContent ?? ''

    // Only De: 05/12 and 10/12 stay; 01/12 is out.
    fireEvent.change(dateFrom, { target: { value: '2026-12-05' } })
    expect(bodyText()).toContain('Compras')
    expect(bodyText()).toContain('Transferência para Nubank')
    expect(bodyText()).not.toContain('Salário')

    // Only Até: 01/12 and 05/12 stay; 10/12 is out.
    fireEvent.change(dateFrom, { target: { value: '' } })
    expect(
      screen.queryByRole('button', { name: 'Limpar período' }),
    ).not.toBeInTheDocument()
    fireEvent.change(dateTo, { target: { value: '2026-12-05' } })
    expect(bodyText()).toContain('Salário')
    expect(bodyText()).toContain('Compras')
    expect(bodyText()).not.toContain('Transferência para Nubank')

    // Both ends are inclusive: the same day on both ends matches that day.
    fireEvent.change(dateFrom, { target: { value: '2026-12-05' } })
    fireEvent.change(dateTo, { target: { value: '2026-12-05' } })
    expect(bodyText()).toContain('Compras')
    expect(bodyText()).not.toContain('Salário')
    expect(bodyText()).not.toContain('Transferência para Nubank')

    // Range spanning both boundary dates.
    fireEvent.change(dateTo, { target: { value: '2026-12-10' } })
    expect(bodyText()).toContain('Compras')
    expect(bodyText()).toContain('Transferência para Nubank')
    expect(bodyText()).not.toContain('Salário')

    // Future dates are allowed and simply filter to the empty state.
    fireEvent.change(dateFrom, { target: { value: '2030-01-01' } })
    fireEvent.change(dateTo, { target: { value: '' } })
    expect(
      screen.getByText('Nenhuma Movimentação corresponde aos filtros.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an inline error for an inverted date range without swapping or hiding the empty state', async () => {
    await seedManyExpenses(11)
    renderHistory()
    await screen.findByText(/Mostrando 1–10 de 11/)

    const dateFrom = screen.getByLabelText('Data inicial') as HTMLInputElement
    const dateTo = screen.getByLabelText('Data final') as HTMLInputElement

    fireEvent.change(dateFrom, { target: { value: '2026-11-10' } })
    expect(dateTo).toHaveAttribute('min', '2026-11-10')
    expect(dateFrom).not.toHaveAttribute('max')

    fireEvent.change(dateTo, { target: { value: '2026-11-05' } })
    expect(dateFrom).toHaveValue('2026-11-10')
    expect(dateTo).toHaveValue('2026-11-05')
    expect(dateFrom).toHaveAttribute('max', '2026-11-05')
    expect(dateTo).toHaveAttribute('min', '2026-11-10')

    const error = screen.getByRole('alert')
    expect(error).toHaveTextContent(
      'A data inicial deve ser anterior ou igual à data final.',
    )
    for (const input of [dateFrom, dateTo]) {
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAttribute('aria-describedby', error.id)
    }
    expect(
      screen.getByText('Nenhuma Movimentação corresponde aos filtros.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Paginação do Extrato' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()

    // Fixing the end date removes the error and restores the inclusive range.
    fireEvent.change(dateTo, { target: { value: '2026-11-15' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(dateFrom).not.toHaveAttribute('aria-invalid')
    expect(dateTo).not.toHaveAttribute('aria-invalid')
    expect(await screen.findByText(/Mostrando 1–2 de 2/)).toBeInTheDocument()

    // Clearing the period also clears the error.
    fireEvent.change(dateTo, { target: { value: '2026-11-05' } })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar período' }))
    expect(dateFrom).toHaveValue('')
    expect(dateTo).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(await screen.findByText(/Mostrando 1–10 de 11/)).toBeInTheDocument()
  })

  it('resets pagination and scroll on date changes, Limpar período and Limpar filtros', async () => {
    await seedManyExpenses(15)
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–10 de 15/)

    const dateFrom = screen.getByLabelText('Data inicial') as HTMLInputElement
    const dateTo = screen.getByLabelText('Data final') as HTMLInputElement

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–15 de 15/)

    const scroller = screen.getByRole('table').parentElement as HTMLDivElement
    scroller.scrollTop = 120
    fireEvent.change(dateFrom, { target: { value: '2026-11-01' } })
    expect(await screen.findByText(/Mostrando 1–10 de 15/)).toBeInTheDocument()
    expect(scroller.scrollTop).toBe(0)
    expect(
      screen.getByRole('button', { name: 'Limpar período' }),
    ).toBeInTheDocument()

    // Limpar período clears both dates and resets the view.
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–15 de 15/)
    scroller.scrollTop = 80
    await user.click(screen.getByRole('button', { name: 'Limpar período' }))
    expect(dateFrom).toHaveValue('')
    expect(dateTo).toHaveValue('')
    expect(
      screen.queryByRole('button', { name: 'Limpar período' }),
    ).not.toBeInTheDocument()
    expect(await screen.findByText(/Mostrando 1–10 de 15/)).toBeInTheDocument()
    expect(scroller.scrollTop).toBe(0)

    // Clearing a single date via native clear also resets the view.
    fireEvent.change(dateTo, { target: { value: '2026-11-15' } })
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–15 de 15/)
    fireEvent.change(dateTo, { target: { value: '' } })
    expect(await screen.findByText(/Mostrando 1–10 de 15/)).toBeInTheDocument()

    // Limpar filtros clears both dates and now resets the view too.
    fireEvent.change(dateFrom, { target: { value: '2026-11-01' } })
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    await screen.findByText(/Mostrando 11–15 de 15/)
    scroller.scrollTop = 90
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(dateFrom).toHaveValue('')
    expect(dateTo).toHaveValue('')
    expect(await screen.findByText(/Mostrando 1–10 de 15/)).toBeInTheDocument()
    expect(scroller.scrollTop).toBe(0)
    expect(
      screen.queryByRole('button', { name: 'Limpar período' }),
    ).not.toBeInTheDocument()
  })

  it('shows a discrete clear button only for active individual filters', async () => {
    await seedExpenses()
    renderHistory()
    const user = userEvent.setup()
    await screen.findAllByText('Compras')

    // No filter active: none of the individual clear buttons is present.
    expect(
      screen.queryByRole('button', { name: 'Limpar descrição' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar tipo' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar fonte de saldo' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar referência' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar faixa de valor' }),
    ).not.toBeInTheDocument()

    // Activating Descrição reveals only its clear button.
    await user.type(screen.getByLabelText('Descrição'), 'Compra')
    expect(
      await screen.findByRole('button', { name: 'Limpar descrição' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Limpar tipo' }),
    ).not.toBeInTheDocument()

    // Activating Tipo reveals its clear button alongside the Descrição one.
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    expect(
      await screen.findByRole('button', { name: 'Limpar tipo' }),
    ).toBeInTheDocument()
  })

  it('each individual clear button zeroes only its filter, drops the selection and resets to page 1', async () => {
    await seedManyExpenses(25)
    renderHistory()
    const user = userEvent.setup()
    await screen.findByText(/Mostrando 1–10 de 25/)

    // Tipo (a no-op here) plus a Faixa de Valor minimum: two active filters.
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saída')
    await user.type(screen.getByLabelText('Valor mínimo'), '10,00')
    expect(
      await screen.findByRole('button', { name: 'Limpar tipo' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Limpar faixa de valor' }),
    ).toBeInTheDocument()

    // Go to the last filtered page and select a row.
    await user.click(screen.getByRole('button', { name: 'Última página' }))
    const [row] = activeRows()
    await user.click(within(row as HTMLTableRowElement).getByRole('checkbox'))
    expect(
      screen.getByRole('region', { name: 'Seleção de Movimentações' }),
    ).toBeInTheDocument()

    // Clearing the Faixa zeroes min/max only; Tipo stays active. The view
    // resets to page 1 and the selection is dropped.
    await user.click(
      screen.getByRole('button', { name: 'Limpar faixa de valor' }),
    )
    expect(
      screen.queryByRole('button', { name: 'Limpar faixa de valor' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Valor mínimo')).toHaveValue('')
    expect(
      await screen.findByRole('button', { name: 'Limpar tipo' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: 'Seleção de Movimentações' }),
    ).not.toBeInTheDocument()
    expect(await screen.findByText(/Mostrando 1–10 de 25/)).toBeInTheDocument()

    // Now clear Tipo: its button disappears and the select returns to "Todos".
    await user.click(screen.getByRole('button', { name: 'Limpar tipo' }))
    expect(
      screen.queryByRole('button', { name: 'Limpar tipo' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Tipo')).toHaveValue('all')
  })

  it('the reference clear button zeroes category, envelope and destination source together', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()
    const user = userEvent.setup()
    await screen.findAllByText('Compras')

    // Select an envelope via the reference filter: its clear button appears.
    await user.selectOptions(
      screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
      'Mercado',
    )
    expect(
      await screen.findByRole('button', { name: 'Limpar referência' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Limpar referência' }))
    expect(
      screen.getByRole('combobox', { name: REFERENCE_COLUMN_LABEL }),
    ).toHaveValue('all')
    expect(
      screen.queryByRole('button', { name: 'Limpar referência' }),
    ).not.toBeInTheDocument()
  })

  it('the Fonte de saldo clear button returns the source filter to "Todos"', async () => {
    await seedExpenses()
    await seedTransfer()
    renderHistory()
    const user = userEvent.setup()
    await screen.findAllByText('Compras')

    await user.selectOptions(
      screen.getByLabelText('Fonte de saldo'),
      'Banco Nubank',
    )
    expect(
      await screen.findByRole('button', { name: 'Limpar fonte de saldo' }),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Limpar fonte de saldo' }),
    )
    expect(screen.getByLabelText('Fonte de saldo')).toHaveValue('all')
    expect(
      screen.queryByRole('button', { name: 'Limpar fonte de saldo' }),
    ).not.toBeInTheDocument()
  })
})
