import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { summarizeSource, type BalanceSourceSummary } from '../core/balance'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { BalanceSourcesTable } from './BalanceSourcesTable'

/**
 * formatBRL uses a non-breaking space after "R$"; getByText compares
 * against the whitespace-normalized DOM text, so derive the matcher in
 * the normalized form. Keeps the cents value as the single source.
 */
const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

function source(overrides: Partial<BalanceSource> = {}): BalanceSource {
  return {
    id: 'source-1',
    name: 'Carteira',
    initialBalance: 100_000,
    minimumBalance: 20_000,
    isArchived: false,
    ...overrides,
  }
}

function summary(
  overrides: Partial<BalanceSourceSummary> = {},
): BalanceSourceSummary {
  const base = source()
  return {
    source: base,
    netMovement: 0,
    currentBalance: base.initialBalance,
    distanceToMinimum: base.initialBalance - base.minimumBalance,
    movementCount: 0,
    ...overrides,
  }
}

function rowFor(name: string): HTMLElement {
  return screen.getByText(name).closest('tr') as HTMLElement
}

function transaction(
  overrides: Partial<FinancialTransaction> = {},
): FinancialTransaction {
  return {
    id: 'transaction-1',
    date: '2026-01-10',
    description: 'Teste',
    type: 'INCOME',
    amount: 10_000,
    sourceId: 'source-1',
    isArchived: false,
    ...overrides,
  }
}

describe('BalanceSourcesTable color rules', () => {
  it('renders positive values in green, without alert tones or redundant suffixes', () => {
    render(
      <BalanceSourcesTable
        summaries={[
          summary({
            currentBalance: 80_000,
            distanceToMinimum: 60_000,
          }),
        ]}
      />,
    )

    const row = rowFor('Carteira')

    // Saldo atual > 0: verde; sem destaque de alerta.
    const balanceCell = within(row).getByText(brl(80_000)).closest('td')
    expect(balanceCell).toHaveClass('text-emerald-600')
    expect(balanceCell).not.toHaveClass('text-rose-600')
    expect(balanceCell).not.toHaveClass('text-slate-600')

    // Distância do mínimo > 0: verde (folga acima do piso).
    const distanceCell = within(row).getByText(brl(60_000)).closest('td')
    expect(distanceCell).toHaveClass('text-emerald-600')
    expect(distanceCell).not.toHaveClass('text-rose-600')
    expect(distanceCell).not.toHaveClass('text-slate-600')

    // Sem sufixos redundantes de evento.
    expect(within(row).queryByText('abaixo do mínimo')).not.toBeInTheDocument()
    expect(within(row).queryByText('negativo')).not.toBeInTheDocument()
  })

  it('renders zero values with the neutral body color', () => {
    render(
      <BalanceSourcesTable
        summaries={[
          summary({
            source: source({ initialBalance: 0, minimumBalance: 0 }),
            currentBalance: 0,
            distanceToMinimum: 0,
          }),
        ]}
      />,
    )

    const row = rowFor('Carteira')
    // Células: 0 Fonte, 1 inicial, 2 mínimo, 3 atual, 4 Movimentações, 5 distância.
    const balanceCell = row.querySelectorAll('td')[3]
    expect(balanceCell).toHaveTextContent(brl(0))
    expect(balanceCell).toHaveClass('text-slate-600')
    expect(balanceCell).not.toHaveClass('text-emerald-600')
    expect(balanceCell).not.toHaveClass('text-rose-600')

    const distanceCell = row.querySelectorAll('td')[5]
    expect(distanceCell).toHaveClass('text-slate-600')
    expect(distanceCell).not.toHaveClass('text-emerald-600')
    expect(distanceCell).not.toHaveClass('text-rose-600')
  })

  it('marks negative current balance and distance in red, without redundant suffixes', () => {
    render(
      <BalanceSourcesTable
        summaries={[
          summary({
            currentBalance: -5_000,
            distanceToMinimum: -25_000,
          }),
        ]}
      />,
    )

    const row = rowFor('Carteira')

    const balanceCell = within(row).getByText(brl(-5_000)).closest('td')
    expect(balanceCell).toHaveClass('text-rose-600')
    expect(within(row).queryByText('negativo')).not.toBeInTheDocument()

    const distanceCell = within(row).getByText(brl(-25_000)).closest('td')
    expect(distanceCell).toHaveClass('text-rose-600')
    expect(within(row).queryByText('abaixo do mínimo')).not.toBeInTheDocument()
  })

  it('marks a below-minimum distance in red even when the balance is positive', () => {
    render(
      <BalanceSourcesTable
        summaries={[
          summary({
            currentBalance: 10_000,
            distanceToMinimum: -10_000,
          }),
        ]}
      />,
    )

    const row = rowFor('Carteira')

    // Saldo positivo: verde…
    const balanceCell = within(row).getByText(brl(10_000)).closest('td')
    expect(balanceCell).toHaveClass('text-emerald-600')
    expect(within(row).queryByText('negativo')).not.toBeInTheDocument()

    // …e a distância negativa recebe o vermelho de alerta.
    const distanceCell = within(row).getByText(brl(-10_000)).closest('td')
    expect(distanceCell).toHaveClass('text-rose-600')
    expect(within(row).queryByText('abaixo do mínimo')).not.toBeInTheDocument()
  })
})

describe('BalanceSourcesTable Movimentações column', () => {
  it('renders the Movimentações header and the count of each source', () => {
    render(
      <BalanceSourcesTable
        summaries={[
          summary({
            source: source({ id: 'source-1', name: 'Carteira' }),
            movementCount: 7,
          }),
          summary({
            source: source({ id: 'source-2', name: 'Banco' }),
            movementCount: 2,
          }),
        ]}
      />,
    )

    expect(
      screen.getByRole('columnheader', { name: 'Movimentações' }),
    ).toBeInTheDocument()
    expect(within(rowFor('Carteira')).getByText('7')).toHaveClass(
      'tabular-nums',
    )
    expect(within(rowFor('Banco')).getByText('2')).toBeInTheDocument()
  })

  it('shows the real counted Movimentações: origin, transfer destination and self-transfer without double counting', () => {
    const origin = source({ id: 'origin', name: 'Origem' })
    const destination = source({ id: 'destination', name: 'Destino' })
    const transactions = [
      transaction({ type: 'INCOME', amount: 10_000, sourceId: 'origin' }),
      transaction({ type: 'EXPENSE', amount: 5_000, sourceId: 'origin' }),
      transaction({
        id: 'transaction-transfer',
        type: 'TRANSFER',
        amount: 3_000,
        sourceId: 'origin',
        destinationSourceId: 'destination',
      }),
      // Auto-transferência no destino: sourceId === destinationSourceId.
      transaction({
        id: 'transaction-self',
        type: 'TRANSFER',
        amount: 4_000,
        sourceId: 'destination',
        destinationSourceId: 'destination',
      }),
    ]

    render(
      <BalanceSourcesTable
        summaries={[
          summarizeSource(origin, transactions),
          summarizeSource(destination, transactions),
        ]}
      />,
    )

    // Origem: income + expense + transfer-out = 3 (a transferência conta uma vez).
    expect(within(rowFor('Origem')).getByText('3')).toBeInTheDocument()
    // Destino: transfer-in + auto-transferência = 2 (sem dupla contagem).
    expect(within(rowFor('Destino')).getByText('2')).toBeInTheDocument()
  })

  it('sorts ascending and descending by Movimentações, restarting at page 1', async () => {
    const user = userEvent.setup()
    const summaries = Array.from({ length: 11 }, (_, index) =>
      summary({
        source: source({ id: `source-${index}`, name: `Fonte ${index}` }),
        movementCount: index,
      }),
    )
    render(<BalanceSourcesTable summaries={summaries} />)

    // Vai para a última página; ordenar deve reiniciar na página 1.
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText('Mostrando 11–11 de 11')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Movimentações' }))

    // Crescente: menor contagem primeiro, de volta à página 1.
    expect(screen.getByText('Mostrando 1–10 de 11')).toBeInTheDocument()
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Fonte 0')

    await user.click(screen.getByRole('button', { name: 'Movimentações' }))

    // Decrescente: maior contagem primeiro.
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Fonte 10')
  })
})

describe('BalanceSourcesTable labels and Ações column', () => {
  it('uses the canonical labels and the Extrato pattern for Ações', () => {
    render(<BalanceSourcesTable summaries={[summary()]} />)

    const headers = screen.getAllByRole('columnheader')
    const labels = headers.map((header) => header.textContent)
    expect(labels).toEqual([
      '',
      'Fonte de saldo',
      'Saldo inicial',
      'Saldo mínimo',
      'Saldo atual',
      'Movimentações',
      'Distância do mínimo',
      'Ações',
    ])

    const actionsHeader = headers[headers.length - 1]
    expect(actionsHeader).toHaveClass(
      'w-px',
      'whitespace-nowrap',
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

    const row = rowFor('Carteira')
    const actionsCell = row.querySelectorAll('td')[7] as HTMLElement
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

    const buttons = within(actionsCell).getByRole('button', {
      name: 'Editar',
    }).parentElement
    expect(buttons).toHaveClass(
      'flex',
      'items-center',
      'justify-center',
      'gap-2',
    )
    expect(
      within(actionsCell).getByRole('button', { name: 'Editar' }),
    ).toHaveClass('whitespace-nowrap')
    expect(
      within(actionsCell).getByRole('button', { name: 'Arquivar' }),
    ).toHaveClass('whitespace-nowrap')
  })
})

describe('BalanceSourcesTable selection column', () => {
  it('renders a selection checkbox as the first column with correct styling', () => {
    render(
      <BalanceSourcesTable
        summaries={[summary({ source: source({ id: 's-1', name: 'Carteira' }) })]}
        selectedIds={new Set(['s-1'])}
        onToggleSelection={() => {}}
        onToggleAllPage={() => {}}
        allPageSelected={false}
        somePageSelected={false}
      />,
    )

    const headers = screen.getAllByRole('columnheader')
    const firstHeader = headers[0]
    expect(firstHeader).toHaveClass('w-10', 'px-3', 'py-3', 'align-middle')

    const headerCheckbox = within(firstHeader).getByRole('checkbox', {
      name: /selecionar todas as fontes/i,
    })
    expect(headerCheckbox).toHaveClass(
      'h-4',
      'w-4',
      'block',
      'mx-auto',
      'cursor-pointer',
      'rounded',
      'border-slate-300',
      'accent-slate-900',
    )

    const row = rowFor('Carteira')
    const firstCell = row.querySelectorAll('td')[0]
    expect(firstCell).toHaveClass('w-10', 'px-3', 'py-4', 'align-middle')

    const rowCheckbox = within(firstCell).getByRole('checkbox', {
      name: /selecionar fonte de saldo: carteira/i,
    })
    expect(rowCheckbox).toBeChecked()
    expect(rowCheckbox).toHaveClass(
      'h-4',
      'w-4',
      'block',
      'mx-auto',
      'cursor-pointer',
      'rounded',
      'border-slate-300',
      'accent-slate-900',
    )
  })
})
