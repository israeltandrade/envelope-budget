import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ArchivedItemsTable } from './ArchivedItemsTable'
import type { ArchiveItemRow } from './ArchivedItemsTable'

function makeArchivedItem(overrides: {
  kind: 'FNT' | 'REC' | 'ENV'
  id: string
  name: string
  movementCount: number
}): ArchiveItemRow {
  return {
    ...overrides,
    onUnarchive: () => {},
    onDelete: () => {},
  }
}

function renderTable({
  rows,
  onUnarchiveSelected,
  onDeleteSelected = () => {},
  selectionResetKey,
}: {
  rows: readonly ArchiveItemRow[]
  onUnarchiveSelected?: (rows: readonly ArchiveItemRow[]) => void
  onDeleteSelected?: () => void
  selectionResetKey?: number
}) {
  return render(
    <ArchivedItemsTable
      rows={rows}
      emptyMessage="Nenhum item arquivado."
      onUnarchiveSelected={onUnarchiveSelected}
      onDeleteSelected={onDeleteSelected}
      selectionResetKey={selectionResetKey}
    />,
  )
}

describe('ArchivedItemsTable', () => {
  it('renders an empty message when there are no rows', () => {
    renderTable({ rows: [] })
    expect(screen.getByText('Nenhum item arquivado.')).toBeInTheDocument()
  })

  it('renders items with their kind pill and name', () => {
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
      makeArchivedItem({
        kind: 'REC',
        id: 'salary',
        name: 'Salário',
        movementCount: 3,
      }),
      makeArchivedItem({
        kind: 'ENV',
        id: 'market',
        name: 'Mercado',
        movementCount: 5,
      }),
    ]

    renderTable({ rows })

    // All items are visible.
    expect(screen.getByText('Banco do Brasil')).toBeInTheDocument()
    expect(screen.getByText('Salário')).toBeInTheDocument()
    expect(screen.getByText('Mercado')).toBeInTheDocument()

    // Movement counts are shown.
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()

    // FNT/REC/ENV pills are present.
    expect(
      screen.getByRole('button', { name: /O que significa FNT/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /O que significa REC/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /O que significa ENV/ }),
    ).toBeInTheDocument()
  })

  it('shows pagination controls for many items', async () => {
    const user = userEvent.setup()
    const rows = Array.from({ length: 25 }, (_, i) =>
      makeArchivedItem({
        kind: i % 3 === 0 ? 'FNT' : i % 3 === 1 ? 'REC' : 'ENV',
        id: `item-${i}`,
        name: `Item ${i + 1}`,
        movementCount: 1,
      }),
    )

    renderTable({ rows })

    expect(screen.getByText(/Mostrando 1–10 de 25/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText(/Mostrando 11–20 de 25/)).toBeInTheDocument()
  })

  it('keeps the Ações cell and its buttons from wrapping (line structure)', () => {
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
    ]

    renderTable({ rows })

    const row = screen.getByText('Banco do Brasil').closest('tr')
    expect(row).not.toBeNull()

    // Ações is the last cell
    const actionsCell = (row as HTMLTableRowElement).cells[
      (row as HTMLTableRowElement).cells.length - 1
    ]
    expect(actionsCell).toHaveClass(
      'w-px',
      'min-w-max',
      'shrink-0',
      'whitespace-nowrap',
      'border-l',
      'border-slate-200',
      'bg-white',
      'px-2',
      'py-4',
      'sm:sticky',
      'sm:right-0',
      'sm:z-10',
    )

    // The Ações header is pinned to the same right edge as its cells.
    const headers = screen.getAllByRole('columnheader')
    const actionsHeader = headers[headers.length - 1]
    expect(actionsHeader).toHaveTextContent('Ações')
    expect(actionsHeader).toHaveClass(
      'w-px',
      'px-2',
      'py-3',
      'text-center',
      'border-l',
      'border-slate-200',
      'bg-slate-50',
      'sm:sticky',
      'sm:right-0',
      'sm:z-20',
    )

    const rowWithin = within(row as HTMLTableRowElement)
    expect(rowWithin.getByRole('button', { name: /^Desarquivar/ })).toHaveClass(
      'whitespace-nowrap',
    )
    expect(rowWithin.getByRole('button', { name: /^Excluir / })).toHaveClass(
      'whitespace-nowrap',
    )
  })

  it('keeps the selection column first and the existing column order unchanged', () => {
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
    ]

    renderTable({ rows })

    const headers = screen.getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent?.trim())).toEqual([
      '',
      'FNT/REC/ENV',
      'Item',
      'Movimentações',
      'Ações',
    ])
    const firstHeader = headers[0]!
    expect(firstHeader).toHaveClass('w-10', 'px-3', 'py-3', 'align-middle')
    const firstCol = document.querySelector('colgroup col')
    expect(firstCol).toHaveClass('w-10')

    const row = screen.getByText('Banco do Brasil').closest('tr')!
    const firstCell = row.querySelectorAll('td')[0]!
    expect(firstCell).toHaveClass('w-10', 'px-3', 'py-4', 'align-middle')
    const checkbox = within(firstCell).getByRole('checkbox')
    expect(checkbox).toHaveClass(
      'h-4',
      'w-4',
      'block',
      'mx-auto',
      'accent-slate-900',
    )
  })

  it('selects one row, shows "1 item selecionado" and the Excluir selecionados button', async () => {
    const user = userEvent.setup()
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
      makeArchivedItem({
        kind: 'REC',
        id: 'salary',
        name: 'Salário',
        movementCount: 3,
      }),
    ]

    renderTable({ rows })

    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Banco do Brasil' }),
    )

    expect(screen.getByText('1 item selecionado')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Excluir selecionados' }),
    ).toBeInTheDocument()
  })

  it('header checkbox selects all rows on the page and clears the selection', async () => {
    const user = userEvent.setup()
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
      makeArchivedItem({
        kind: 'REC',
        id: 'salary',
        name: 'Salário',
        movementCount: 3,
      }),
    ]

    renderTable({ rows })

    await user.click(
      screen.getByRole('checkbox', { name: 'Select all on this page' }),
    )

    expect(screen.getByText('2 itens selecionados')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Limpar seleção' }))
    expect(screen.queryByText(/selecionad/)).not.toBeInTheDocument()
  })

  it('mostra Desarquivar selecionados e envia as linhas selecionadas da página', async () => {
    const user = userEvent.setup()
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
      makeArchivedItem({
        kind: 'REC',
        id: 'salary',
        name: 'Salário',
        movementCount: 3,
      }),
    ]
    let unarchivedIds: string[] = []

    renderTable({
      rows,
      onUnarchiveSelected: (selected) => {
        unarchivedIds = selected.map((row) => row.id)
      },
    })

    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Banco do Brasil' }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Salário' }),
    )

    expect(screen.getByText('2 itens selecionados')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Excluir selecionados' }),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Desarquivar selecionados' }),
    )
    expect(unarchivedIds).toEqual(['bank-1', 'salary'])
  })

  it('limpa a seleção quando selectionResetKey muda', async () => {
    const user = userEvent.setup()
    const rows = [
      makeArchivedItem({
        kind: 'FNT',
        id: 'bank-1',
        name: 'Banco do Brasil',
        movementCount: 2,
      }),
    ]
    const { rerender } = render(
      <ArchivedItemsTable
        rows={rows}
        emptyMessage="Nenhum item arquivado."
        selectionResetKey={0}
      />,
    )

    await user.click(
      screen.getByRole('checkbox', { name: 'Selecionar Banco do Brasil' }),
    )
    expect(screen.getByText('1 item selecionado')).toBeInTheDocument()

    rerender(
      <ArchivedItemsTable
        rows={rows}
        emptyMessage="Nenhum item arquivado."
        selectionResetKey={1}
      />,
    )
    expect(screen.queryByText(/selecionad/)).not.toBeInTheDocument()
  })
})
