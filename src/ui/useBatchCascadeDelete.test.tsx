import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DeletionService } from '../application/deletion-service'
import type { PurgeTarget } from '../application/ports'
import { formatBRL } from '../domain/money'
import {
  makeEnvelope,
  makeIncomeCategory,
  makeSource,
  makeTransaction,
} from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { errorMessage } from './errors'
import { useBatchCascadeDelete } from './useBatchCascadeDelete'

const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

function buildDeletionService() {
  const sources = new InMemoryBalanceSourceRepository()
  const income = new InMemoryPlannedItemRepository()
  const envelopes = new InMemoryPlannedItemRepository()
  const transactions = new InMemoryTransactionRepository()
  const service = new DeletionService(
    sources,
    income,
    envelopes,
    transactions,
    new InMemoryPurgeRepository(sources, income, envelopes, transactions),
  )
  return { service, sources, income, envelopes, transactions }
}

/** The page's role in the flow: route preview failures to its action banner. */
function TestConsumer({
  deletionService,
  targets,
  onDeleted,
}: {
  deletionService: DeletionService
  targets: readonly PurgeTarget[]
  onDeleted: (targets: readonly PurgeTarget[]) => void
}) {
  const deletion = useBatchCascadeDelete(deletionService, onDeleted)
  const [banner, setBanner] = useState<string | null>(null)

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          deletion
            .requestDelete(targets)
            .catch((error) => setBanner(errorMessage(error)))
        }
      >
        Solicitar exclusão em lote
      </button>
      {banner !== null && <p role="alert">{banner}</p>}
      {deletion.dialog}
    </div>
  )
}

describe('useBatchCascadeDelete', () => {
  it('opens the consolidated confirmation dialog after a successful preview', async () => {
    const { service, sources, income, envelopes, transactions } =
      buildDeletionService()
    const source = makeSource({
      id: 'source-bank',
      name: 'Banco do Brasil',
      isArchived: true,
    })
    const category = makeIncomeCategory({
      id: 'income-salary',
      name: 'Salário',
      isArchived: true,
    })
    const envelope = makeEnvelope({
      id: 'env-market',
      name: 'Mercado',
      isArchived: true,
    })
    await sources.add(source)
    await income.add(category)
    await envelopes.add(envelope)
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Almoço',
        amount: 4_000,
        sourceId: 'source-bank',
        envelopeId: 'env-market',
        isArchived: true,
      }),
      makeTransaction({
        id: 'movement-2',
        description: 'Salário',
        amount: 5_000,
        sourceId: 'source-bank',
        incomeCategoryId: 'income-salary',
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        targets={[
          { kind: 'balanceSource', id: 'source-bank' },
          { kind: 'incomeCategory', id: 'income-salary' },
          { kind: 'expenseEnvelope', id: 'env-market' },
        ]}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )

    await screen.findByRole('dialog')

    // Each item is shown with its tipo + nome (FNT/REC/ENV).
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

    // The cascade preview is explained before the destructive action.
    expect(screen.getByText(/Almoço/)).toBeInTheDocument()
    expect(screen.getByText('Salário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(screen.getByText(/não pode ser desfeita/i)).toBeInTheDocument()
  })

  it('deduplicates shared Movimentações without inflating count or total', async () => {
    const { service, sources, transactions } = buildDeletionService()
    const origin = makeSource({
      id: 'origin',
      name: 'Origem',
      isArchived: true,
    })
    const destination = makeSource({
      id: 'destination',
      name: 'Destino',
      isArchived: true,
    })
    await sources.add(origin)
    await sources.add(destination)
    // A single Transfer between the two deleted Fontes appears in both previews.
    transactions.seed([
      makeTransaction({
        id: 'movement-transfer',
        description: 'Transferência',
        amount: 1_000,
        type: 'TRANSFER',
        sourceId: 'origin',
        destinationSourceId: 'destination',
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        targets={[
          { kind: 'balanceSource', id: 'origin' },
          { kind: 'balanceSource', id: 'destination' },
        ]}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )
    const dialog = await screen.findByRole('dialog')

    // The shared Movimentação is listed once, not twice.
    const records = within(dialog).getByText(/Registros que serão excluídos/)
      .parentElement as HTMLElement
    expect(within(records).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText(/Transferência/)).toBeInTheDocument()
    // Total is not inflated by the shared transaction.
    const totalLine = within(dialog).getByText(
      /Total das Movimentações afetadas:/,
    ).parentElement as HTMLElement
    expect(totalLine).toHaveTextContent(brl(1_000))
  })

  it('caps the Movimentações preview at 20 rows with "e mais N" and shows the total', async () => {
    const { service, sources, transactions } = buildDeletionService()
    const source = makeSource({
      id: 'source-bank',
      name: 'Banco',
      isArchived: true,
    })
    await sources.add(source)
    const movements = Array.from({ length: 22 }, (_, index) =>
      makeTransaction({
        id: `movement-${index + 1}`,
        description: `Movimentação ${index + 1}`,
        amount: (index + 1) * 100,
        date: `2026-01-${String(index + 1).padStart(2, '0')}`,
        sourceId: 'source-bank',
        isArchived: true,
      }),
    )
    transactions.seed(movements)

    render(
      <TestConsumer
        deletionService={service}
        targets={[{ kind: 'balanceSource', id: 'source-bank' }]}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )

    const dialog = await screen.findByRole('dialog')
    const records = within(dialog).getByText(/Registros que serão excluídos/)
      .parentElement as HTMLElement
    expect(within(records).getAllByRole('listitem')).toHaveLength(20)
    expect(
      within(dialog).getByText('e mais 2 Movimentações…'),
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(25_300)}`,
    )
  })

  it('purges each target sequentially and calls onDeleted with every target', async () => {
    const { service, sources, transactions } = buildDeletionService()
    const source = makeSource({
      id: 'source-bank',
      name: 'Banco',
      isArchived: true,
    })
    await sources.add(source)
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Corte de cabelo',
        sourceId: 'source-bank',
        isArchived: true,
      }),
    ])
    const onDeleted = vi.fn()

    render(
      <TestConsumer
        deletionService={service}
        targets={[{ kind: 'balanceSource', id: 'source-bank' }]}
        onDeleted={onDeleted}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(onDeleted).toHaveBeenCalledWith([
      { kind: 'balanceSource', id: 'source-bank' },
    ])
    // The target and its cascaded Movimentações are gone.
    expect(await sources.listAll()).toHaveLength(0)
    expect(await transactions.listAll()).toHaveLength(0)
  })

  it('re-throws preview failures so the page shows them in its banner', async () => {
    const { service } = buildDeletionService()
    // Not archived yet: preview requires the item to be archived.
    render(
      <TestConsumer
        deletionService={service}
        targets={[{ kind: 'balanceSource', id: 'missing' }]}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )

    expect(
      await screen.findByText('Fonte de Saldo não encontrada.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the dialog open with an inline error when a purge fails', async () => {
    const { service, sources, transactions } = buildDeletionService()
    const source = makeSource({
      id: 'source-bank',
      name: 'Banco',
      isArchived: true,
    })
    await sources.add(source)
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Viagem',
        sourceId: 'source-bank',
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        targets={[{ kind: 'balanceSource', id: 'source-bank' }]}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )
    await screen.findByRole('dialog')

    // The item vanishes between preview and confirm: purge re-validates and fails.
    await sources.remove('source-bank')
    await user.click(
      screen.getByRole('button', { name: 'Excluir permanentemente' }),
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(
      await screen.findByText('Fonte de Saldo não encontrada.'),
    ).toBeInTheDocument()
  })
})
