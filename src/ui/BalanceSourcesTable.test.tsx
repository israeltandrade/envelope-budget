import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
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
    // Células: 0 Fonte, 1 inicial, 2 mínimo, 3 atual, 4 distância.
    const balanceCell = row.querySelectorAll('td')[3]
    expect(balanceCell).toHaveTextContent(brl(0))
    expect(balanceCell).toHaveClass('text-slate-600')
    expect(balanceCell).not.toHaveClass('text-emerald-600')
    expect(balanceCell).not.toHaveClass('text-rose-600')

    const distanceCell = row.querySelectorAll('td')[4]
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

describe('BalanceSourcesTable labels and Ações column', () => {
  it('uses the canonical labels and the Extrato pattern for Ações', () => {
    render(<BalanceSourcesTable summaries={[summary()]} />)

    const headers = screen.getAllByRole('columnheader')
    const labels = headers.map((header) => header.textContent)
    expect(labels).toEqual([
      'Fonte de saldo',
      'Saldo inicial',
      'Saldo mínimo',
      'Saldo atual',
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
    const actionsCell = row.querySelectorAll('td')[5] as HTMLElement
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
