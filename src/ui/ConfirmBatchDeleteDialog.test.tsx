import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { FinancialTransaction } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { ConfirmBatchDeleteDialog } from './ConfirmBatchDeleteDialog'
import type {
  BatchCascadeItem,
  BatchCascadePreview,
} from './useBatchCascadeDelete'

const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

function makeItem(overrides: Partial<BatchCascadeItem> = {}): BatchCascadeItem {
  return {
    target: { kind: 'balanceSource', id: 'item-1' },
    kind: 'FNT',
    name: 'Banco do Brasil',
    transactions: [],
    ...overrides,
  }
}

function renderDialog(props: {
  items: readonly BatchCascadeItem[]
  transactions?: readonly FinancialTransaction[]
  totalAmount?: number
  isDeleting?: boolean
  error?: string | null
  onCancel?: () => void
  onConfirm?: () => void
}) {
  const preview: BatchCascadePreview = {
    items: props.items,
    transactions:
      props.transactions ??
      props.items.flatMap((item) => [...item.transactions]),
    totalAmount:
      props.totalAmount ??
      (
        props.transactions ??
        props.items.flatMap((item) => [...item.transactions])
      ).reduce((total, transaction) => total + transaction.amount, 0),
  }
  return render(
    <ConfirmBatchDeleteDialog
      preview={preview}
      isDeleting={props.isDeleting ?? false}
      error={props.error ?? null}
      onCancel={props.onCancel ?? (() => {})}
      onConfirm={props.onConfirm ?? (() => {})}
    />,
  )
}

describe('ConfirmBatchDeleteDialog', () => {
  it('lists each item with its tipo + nome (FNT/REC/ENV pill + name)', () => {
    renderDialog({
      items: [
        makeItem({
          target: { kind: 'balanceSource', id: 'bank' },
          kind: 'FNT',
          name: 'Banco do Brasil',
        }),
        makeItem({
          target: { kind: 'incomeCategory', id: 'salary' },
          kind: 'REC',
          name: 'Salário',
        }),
        makeItem({
          target: { kind: 'expenseEnvelope', id: 'market' },
          kind: 'ENV',
          name: 'Mercado',
        }),
      ],
    })

    expect(screen.getByText('Banco do Brasil')).toBeInTheDocument()
    expect(screen.getByText('Salário')).toBeInTheDocument()
    expect(screen.getByText('Mercado')).toBeInTheDocument()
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

  it('summarizes the batch size and warns the action cannot be undone', () => {
    renderDialog({
      items: [makeItem(), makeItem({ name: 'Outro' })],
    })

    expect(
      screen.getByRole('heading', {
        name: 'Excluir permanentemente 2 itens?',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText(/não pode ser desfeita/)).toBeInTheDocument()
  })

  it('shows the deduplicated Movimentações preview with the summed total', () => {
    const shared: FinancialTransaction = {
      id: 'movement-shared',
      date: '2026-01-10',
      description: 'Transferência compartilhada',
      type: 'TRANSFER',
      amount: 1_000,
      sourceId: 'origin',
      destinationSourceId: 'destination',
      isArchived: true,
    }
    const unique: FinancialTransaction = {
      id: 'movement-unique',
      date: '2026-01-11',
      description: 'Almoço',
      type: 'EXPENSE',
      amount: 4_000,
      sourceId: 'origin',
      envelopeId: 'market',
      isArchived: true,
    }
    renderDialog({
      items: [
        makeItem({
          target: { kind: 'balanceSource', id: 'origin' },
          name: 'Origem',
          transactions: [shared, unique],
        }),
        makeItem({
          target: { kind: 'balanceSource', id: 'destination' },
          name: 'Destino',
          transactions: [shared],
        }),
      ],
      transactions: [shared, unique],
      totalAmount: 5_000,
    })

    // The shared Movimentação appears exactly once.
    expect(screen.getAllByText(/Transferência compartilhada/)).toHaveLength(1)
    expect(screen.getByText(/Almoço/)).toBeInTheDocument()

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(5_000)}`,
    )
  })

  it('caps the Movimentações preview at 20 rows and shows "e mais N"', () => {
    const movements = Array.from({ length: 23 }, (_, index) => ({
      id: `movement-${index + 1}`,
      date: '2026-01-10',
      description: `Movimentação ${index + 1}`,
      type: 'EXPENSE' as const,
      amount: 100,
      sourceId: 'origin',
      isArchived: true,
    }))
    renderDialog({
      items: [
        makeItem({
          target: { kind: 'balanceSource', id: 'origin' },
          name: 'Origem',
          transactions: movements,
        }),
      ],
      transactions: movements,
      totalAmount: 2_300,
    })

    const dialog = screen.getByRole('dialog')
    const records = within(dialog).getByText(/Registros que serão excluídos/)
      .parentElement as HTMLElement
    expect(within(records).getAllByRole('listitem')).toHaveLength(20)
    expect(
      within(dialog).getByText('e mais 3 Movimentações…'),
    ).toBeInTheDocument()
  })

  it('says the batch has no linked Movimentações when every item is clean', () => {
    renderDialog({ items: [makeItem()] })

    expect(
      screen.getByText('Nenhuma Movimentação vinculada será excluída.'),
    ).toBeInTheDocument()
  })

  it('disables both buttons and shows progress while deleting', () => {
    const onConfirm = vi.fn()
    renderDialog({
      items: [makeItem()],
      isDeleting: true,
      onConfirm,
    })

    expect(screen.getByRole('button', { name: 'Excluindo…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('shows the inline error with role alert', () => {
    renderDialog({
      items: [makeItem()],
      error: 'Fonte de Saldo não encontrada.',
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fonte de Saldo não encontrada.',
    )
  })

  it('focuses Cancelar on open and closes on Escape', async () => {
    const onCancel = vi.fn()
    renderDialog({ items: [makeItem()], onCancel })

    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
  })
})
