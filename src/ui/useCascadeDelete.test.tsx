import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DeletionService } from '../application/deletion-service'
import type { PurgeTarget } from '../application/ports'
import { formatBRL } from '../domain/money'
import { makeTransaction } from '../test/factories'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { errorMessage } from './errors'
import { useCascadeDelete } from './useCascadeDelete'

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
  return { service, transactions }
}

/** The page's role in the flow: route preview failures to its banner. */
function TestConsumer({
  deletionService,
  target,
  onDeleted,
}: {
  deletionService: DeletionService
  target: PurgeTarget
  onDeleted: (target: PurgeTarget) => void
}) {
  const deletion = useCascadeDelete(deletionService, onDeleted)
  const [banner, setBanner] = useState<string | null>(null)

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          deletion
            .requestDelete(target)
            .catch((error) => setBanner(errorMessage(error)))
        }
      >
        Solicitar exclusão
      </button>
      {banner !== null && <p role="alert">{banner}</p>}
      {deletion.dialog}
    </div>
  )
}

/** Consumer for the batch flow: preview failures also go to the banner. */
function BatchTestConsumer({
  deletionService,
  movementIds,
  onMovementsDeleted,
}: {
  deletionService: DeletionService
  movementIds: readonly string[]
  onMovementsDeleted: (ids: readonly string[]) => void
}) {
  const deletion = useCascadeDelete(
    deletionService,
    undefined,
    onMovementsDeleted,
  )
  const [banner, setBanner] = useState<string | null>(null)

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          deletion
            .requestDeleteMovements(movementIds)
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

describe('useCascadeDelete', () => {
  it('opens the confirmation dialog after a successful preview', async () => {
    const { service, transactions } = buildDeletionService()
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Almoço de negócio',
        amount: 4_000,
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        target={{ kind: 'transaction', id: 'movement-1' }}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Solicitar exclusão' }))

    await screen.findByRole('dialog')

    // The cascade preview is explained before the destructive action.
    expect(screen.getByText('Almoço de negócio')).toBeInTheDocument()
    expect(screen.getAllByText(brl(4_000))).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
  })

  it('traps focus inside the dialog, inerts the page and restores focus on Escape', async () => {
    const { service, transactions } = buildDeletionService()
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Almoço de negócio',
        amount: 4_000,
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        target={{ kind: 'transaction', id: 'movement-1' }}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    const trigger = screen.getByRole('button', { name: 'Solicitar exclusão' })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog')
    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' })
    const confirm = within(dialog).getByRole('button', {
      name: 'Excluir permanentemente',
    })

    expect(cancel).toHaveFocus()
    expect(trigger).toHaveAttribute('inert')

    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab({ shift: true })
    expect(confirm).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(trigger).not.toHaveAttribute('inert')
    expect(trigger).toHaveFocus()
  })

  it('allows deleting an active movement directly without requiring archive', async () => {
    const { service, transactions } = buildDeletionService()
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        isArchived: false,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        target={{ kind: 'transaction', id: 'movement-1' }}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Solicitar exclusão' }))

    // Should open the confirmation dialog (no longer requires archive)
    await screen.findByRole('dialog')
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('closes the dialog and calls onDeleted after a successful purge', async () => {
    const { service, transactions } = buildDeletionService()
    const movement = makeTransaction({
      id: 'movement-1',
      description: 'Corte de cabelo',
      isArchived: true,
    })
    transactions.seed([movement])
    const onDeleted = vi.fn()

    render(
      <TestConsumer
        deletionService={service}
        target={{ kind: 'transaction', id: 'movement-1' }}
        onDeleted={onDeleted}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Solicitar exclusão' }))
    await user.click(
      await screen.findByRole('button', { name: 'Excluir permanentemente' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(onDeleted).toHaveBeenCalledWith({
      kind: 'transaction',
      id: 'movement-1',
    })
    expect(await transactions.listAll()).toHaveLength(0)
  })

  it('keeps the dialog open with the error when the purge fails', async () => {
    const { service, transactions } = buildDeletionService()
    transactions.seed([
      makeTransaction({
        id: 'movement-1',
        description: 'Viagem',
        isArchived: true,
      }),
    ])

    render(
      <TestConsumer
        deletionService={service}
        target={{ kind: 'transaction', id: 'movement-1' }}
        onDeleted={vi.fn()}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Solicitar exclusão' }))
    await screen.findByRole('dialog')

    // The item disappears between preview and confirm (a race): the purge
    // re-validates the preview and fails, keeping the dialog open.
    transactions.seed([])
    await user.click(
      screen.getByRole('button', { name: 'Excluir permanentemente' }),
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(
      await screen.findByText('Movimentação não encontrada.'),
    ).toBeInTheDocument()
  })

  it('previews a batch with plural title, summary, 20-row cap and total', async () => {
    const { service, transactions } = buildDeletionService()
    const movements = Array.from({ length: 22 }, (_, index) =>
      makeTransaction({
        id: `movement-${index + 1}`,
        description: `Movimentação ${index + 1}`,
        amount: (index + 1) * 100,
        date: `2026-01-${String(index + 1).padStart(2, '0')}`,
      }),
    )
    transactions.seed(movements)
    const onMovementsDeleted = vi.fn()

    render(
      <BatchTestConsumer
        deletionService={service}
        movementIds={movements.map((movement) => movement.id)}
        onMovementsDeleted={onMovementsDeleted}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Excluir permanentemente 22 movimentações?',
    })
    expect(dialog).toHaveTextContent(
      'Você está prestes a excluir 22 Movimentações selecionadas. Esta ação não pode ser desfeita.',
    )
    expect(
      within(dialog).getByRole('button', { name: 'Cancelar' }),
    ).toHaveFocus()
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(20)
    expect(
      within(dialog).getByText('e mais 2 Movimentações…'),
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      `Total das Movimentações afetadas: ${brl(25_300)}`,
    )

    await user.click(
      within(dialog).getByRole('button', {
        name: 'Excluir permanentemente',
      }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(onMovementsDeleted).toHaveBeenCalledWith(
      [...movements].reverse().map((movement) => movement.id),
    )
    expect(await transactions.listAll()).toHaveLength(0)
  })

  it('keeps the batch dialog open with an inline error and deletes nothing when an id vanished', async () => {
    const { service, transactions } = buildDeletionService()
    transactions.seed([
      makeTransaction({ id: 'movement-1', description: 'Primeira' }),
      makeTransaction({ id: 'movement-2', description: 'Segunda' }),
    ])
    const onMovementsDeleted = vi.fn()

    render(
      <BatchTestConsumer
        deletionService={service}
        movementIds={['movement-1', 'movement-2']}
        onMovementsDeleted={onMovementsDeleted}
      />,
    )

    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Solicitar exclusão em lote' }),
    )
    await screen.findByRole('dialog', {
      name: 'Excluir permanentemente 2 movimentações?',
    })

    // One selected movement disappears between preview and confirmation.
    await transactions.removeMany(['movement-1'])
    await user.click(
      screen.getByRole('button', { name: 'Excluir permanentemente' }),
    )

    expect(
      await within(screen.getByRole('dialog')).findByRole('alert'),
    ).toHaveTextContent('Movimentação não encontrada.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onMovementsDeleted).not.toHaveBeenCalled()
    expect(
      (await transactions.listAll()).map((movement) => movement.id),
    ).toEqual(['movement-2'])
  })
})
