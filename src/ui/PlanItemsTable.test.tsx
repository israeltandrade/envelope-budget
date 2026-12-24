import { render, screen, within, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PlanTableRow } from './PlanItemsTable'
import { PlanItemsTable } from './PlanItemsTable'
import type { PlannedItem } from '../domain/plan'

function makeItem(overrides: Partial<PlannedItem> = {}): PlannedItem {
  return {
    id: `item-${overrides.id ?? '1'}`,
    name: 'Item',
    plannedAmount: 1_000,
    isArchived: false,
    ...overrides
  }
}

function makeRow(overrides: Partial<PlanTableRow> = {}): PlanTableRow {
  const item = overrides.item ?? makeItem({ id: overrides.id ?? '1' })
  return {
    item,
    share: 100,
    realized: 0,
    occasions: 0,
    ...overrides,
    item
  }
}

const baseRows = [makeRow({ item: { id: 'a', name: 'Receita A' } })]

function getHeaderCheckbox(): HTMLInputElement {
  return screen
    .getAllByRole('checkbox')
    .filter((el) => el.closest('th') !== null)[0] as HTMLInputElement
}

describe('PlanItemsTable coluna de seleção', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('insere a coluna de seleção como primeira coluna, sem alterar a ordem das demais', () => {
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="income"
        emptyMessage="vazio"
      />
    )

    const table = screen.getByRole('table')
    const colgroup = table.querySelector('colgroup')!
    const cols = Array.from(colgroup.children).map((el) => el.className)
    expect(cols[0]).toContain('w-10')
    expect(cols.slice(1)).toEqual([
      'sm:w-[21%]',
      'sm:w-[13%]',
      'sm:w-[14%]',
      'sm:w-[14%]',
      'sm:w-[11%]',
      'sm:w-[15%]',
      ''
    ])

    const headers = screen.getAllByRole('columnheader')
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      '',
      'Receita',
      'Valor previsto',
      'Participação',
      'Realizado',
      'Movimentações',
      '% do previsto',
      'Ações'
    ])

    const row = screen.getByText('Receita A').closest('tr')!
    const firstCell = row.querySelectorAll('td')[0]
    expect(firstCell).toHaveClass('w-10', 'px-3', 'py-4', 'align-middle')
    const checkbox = firstCell.querySelector('input[type="checkbox"]')
    expect(checkbox).not.toBeNull()
    expect(checkbox).toHaveClass('h-4', 'w-4', 'block', 'mx-auto', 'accent-slate-900')
  })

  it('checkbox de linha reflete a seleção controlada por props e não alterna sozinho', () => {
    const onToggleSelection = vi.fn()
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set(['a'])}
        onToggleSelection={onToggleSelection}
      />
    )

    const row = screen.getByText('Receita A').closest('tr')!
    const checkbox = within(row).getByRole('checkbox')
    expect(checkbox).toBeChecked()

    // Sem clique, nada muda
    expect(onToggleSelection).not.toHaveBeenCalled()
    expect(within(row).getByRole('checkbox')).toBeChecked()
  })

  it('clicar no checkbox da linha chama onToggleSelection com o id do item', () => {
    const onToggleSelection = vi.fn()
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set()}
        onToggleSelection={onToggleSelection}
      />
    )

    const row = screen.getByText('Receita A').closest('tr')!
    const checkbox = within(row).getByRole('checkbox')
    fireEvent.click(checkbox)
    expect(onToggleSelection).toHaveBeenCalledWith('a')
  })

  it('checkbox do cabeçalho fica marcado quando todas as linhas da página estão selecionadas', () => {
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set(['a'])}
      />
    )

    const headerCheckbox = getHeaderCheckbox()
    expect(headerCheckbox).toBeChecked()
    expect(headerCheckbox.indeterminate).toBe(false)
  })

  it('checkbox do cabeçalho fica indeterminado quando apenas parte da página está selecionada', () => {
    const rows = [
      makeRow({ item: { id: 'a', name: 'Receita A' } }),
      makeRow({ item: { id: 'b', name: 'Receita B' } }),
      makeRow({ item: { id: 'c', name: 'Receita C' } })
    ]
    render(
      <PlanItemsTable
        rows={rows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set(['a'])}
      />
    )

    const headerCheckbox = getHeaderCheckbox()
    expect(headerCheckbox).not.toBeChecked()
    expect(headerCheckbox.indeterminate).toBe(true)
  })

  it('checkbox do cabeçalho fica desmarcado quando nada da página está selecionado', () => {
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set()}
      />
    )

    const headerCheckbox = getHeaderCheckbox()
    expect(headerCheckbox).not.toBeChecked()
    expect(headerCheckbox.indeterminate).toBe(false)
  })

  it('marcar o cabeçalho chama onTogglePageSelection com os ids da página', () => {
    const rows = [
      makeRow({ item: { id: 'a', name: 'Receita A' } }),
      makeRow({ item: { id: 'b', name: 'Receita B' } })
    ]
    const onTogglePageSelection = vi.fn()
    render(
      <PlanItemsTable
        rows={rows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set(['a'])}
        onTogglePageSelection={onTogglePageSelection}
      />
    )

    fireEvent.click(getHeaderCheckbox())
    expect(onTogglePageSelection).toHaveBeenCalledWith(['a', 'b'])
  })

  it('desmarcar o cabeçalho quando todos selecionados passa os ids da página', () => {
    const rows = [
      makeRow({ item: { id: 'a', name: 'Receita A' } }),
      makeRow({ item: { id: 'b', name: 'Receita B' } })
    ]
    const onTogglePageSelection = vi.fn()
    render(
      <PlanItemsTable
        rows={rows}
        variant="income"
        emptyMessage="vazio"
        selectedIds={new Set(['a', 'b'])}
        onTogglePageSelection={onTogglePageSelection}
      />
    )

    fireEvent.click(getHeaderCheckbox())
    expect(onTogglePageSelection).toHaveBeenCalledWith(['a', 'b'])
  })

  it('não quebra quando nenhum callback de seleção é informado', () => {
    render(
      <PlanItemsTable
        rows={baseRows}
        variant="envelope"
        emptyMessage="vazio"
      />
    )

    expect(screen.getByText('Envelope')).toBeInTheDocument()
    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0])
  })
})
