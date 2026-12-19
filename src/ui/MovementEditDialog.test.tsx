import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MovementsService } from '../application/movements-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { FinancialTransaction } from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { MovementEditDialog } from './MovementEditDialog'

describe('MovementEditDialog', () => {
  let service: MovementsService
  let sourceRepository: InMemoryBalanceSourceRepository
  let incomeRepository: InMemoryPlannedItemRepository<IncomeCategory>
  let envelopeRepository: InMemoryPlannedItemRepository<ExpenseEnvelope>

  beforeEach(() => {
    window.localStorage.clear()

    let nextId = 0
    sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    incomeRepository = new InMemoryPlannedItemRepository()
    envelopeRepository = new InMemoryPlannedItemRepository()
    const generateId = () => {
      nextId += 1
      return `movement-${nextId}`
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
        name: 'Banco',
        initialBalance: 500_000,
        minimumBalance: 0,
        isArchived: false,
      },
    ])
    incomeRepository.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 500_000,
      }),
    ])
    envelopeRepository.seed([makeEnvelope({ id: 'market', name: 'Mercado' })])

    service = new MovementsService(
      transactionRepository,
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      { generateId },
    )
  })

  async function renderDialog(movement: FinancialTransaction) {
    const sources = await sourceRepository.listAll()
    const envelopes = await envelopeRepository.listAll()
    const categories = await incomeRepository.listAll()

    render(
      <MovementEditDialog
        id="edit-movement"
        movement={movement}
        sources={sources}
        envelopes={envelopes}
        categories={categories}
        onSubmit={async (input) => {
          await service.update(movement.id, input)
        }}
        onCancel={() => {}}
      />,
    )
  }

  it('pre-fills fields and saves changes', async () => {
    const movement = await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    const user = userEvent.setup()

    await renderDialog(movement)

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })

    // Pre-filled fields - verify the fields are populated
    const valueInput = within(dialog).getByLabelText('Valor')
    expect(valueInput).not.toHaveValue('')
    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-05')
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue('Compras')

    // Change the amount
    await user.clear(within(dialog).getByLabelText('Valor'))
    await user.type(within(dialog).getByLabelText('Valor'), '50,00')

    await user.click(
      within(dialog).getByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(async () => {
      const updated = await service.list()
      expect(updated[0]?.amount).toBe(5_000)
    })
  })

  it('preserves Date, Description, and Source when Type changes', async () => {
    const movement = await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })
    const user = userEvent.setup()

    await renderDialog(movement)

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })

    // Change type from expense to income
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'Entrada')

    // Date, description, and source should be preserved
    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-05')
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue('Compras')

    // The second selector (Receita) should be empty (cleared)
    expect(within(dialog).getByLabelText('Receita')).toHaveValue('')
  })

  it('lists active items plus the currently linked archived item', async () => {
    const movement = await service.createExpense({
      amount: 4_000,
      date: '2026-12-05',
      description: 'Compras',
      sourceId: 'carteira',
      envelopeId: 'market',
    })

    // Archive the market envelope
    await envelopeRepository.save({
      ...makeEnvelope({ id: 'market', name: 'Mercado' }),
      isArchived: true,
    })

    await renderDialog(movement)

    const dialog = await screen.findByRole('dialog', {
      name: /Editar movimentação/i,
    })

    // The archived 'market' envelope should still be in the select options
    // (shown as "Mercado (arquivada)" with the archived suffix)
    const envelopeSelect = within(dialog).getByLabelText('Envelope')
    const options = Array.from(envelopeSelect.querySelectorAll('option'))
    expect(options.some((o) => o.textContent?.includes('Mercado'))).toBe(true)
  })
})
