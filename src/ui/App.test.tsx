import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { PlanService } from '../application/plan-service'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import { App } from './App'

describe('App smoke (Fontes de Saldo)', () => {
  let service: BalanceSourcesService
  let planService: PlanService

  beforeEach(() => {
    let nextId = 0
    service = new BalanceSourcesService(
      new InMemoryBalanceSourceRepository(),
      new InMemoryTransactionRepository(),
      {
        generateId: () => {
          nextId += 1
          return `source-${nextId}`
        },
      },
    )
    planService = new PlanService(
      new InMemoryPlannedItemRepository(),
      new InMemoryPlannedItemRepository(),
      {
        generateId: () => {
          nextId += 1
          return `plan-${nextId}`
        },
      },
    )
  })

  it('creates, lists, edits, archives and unarchives a Balance Source', async () => {
    const user = userEvent.setup()
    render(<App service={service} planService={planService} />)

    expect(
      screen.getByRole('heading', { name: 'Fontes de Saldo' }),
    ).toBeInTheDocument()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await user.type(screen.getByLabelText('Nome'), 'Carteira')
    await user.clear(screen.getByLabelText('Saldo Inicial'))
    await user.type(screen.getByLabelText('Saldo Inicial'), '1.234,56')
    await user.clear(screen.getByLabelText('Saldo Mínimo'))
    await user.type(screen.getByLabelText('Saldo Mínimo'), '500,00')
    await user.click(screen.getByRole('button', { name: 'Adicionar Fonte' }))

    const row = (await screen.findByText('Carteira')).closest('tr')
    expect(row).not.toBeNull()

    const rowScope = within(row as HTMLTableRowElement)
    expect(rowScope.getAllByText('R$ 1.234,56')).toHaveLength(2)
    expect(rowScope.getByText('R$ 734,56')).toBeInTheDocument()

    await user.click(rowScope.getByRole('button', { name: 'Editar' }))

    const editRow = screen
      .getByRole('button', { name: 'Salvar' })
      .closest('tr') as HTMLTableRowElement
    const editScope = within(editRow)
    expect(editScope.getByLabelText('Nome')).toHaveValue('Carteira')

    await user.clear(editScope.getByLabelText('Nome'))
    await user.type(editScope.getByLabelText('Nome'), 'Carteira principal')
    await user.clear(editScope.getByLabelText('Saldo Mínimo'))
    await user.type(editScope.getByLabelText('Saldo Mínimo'), '1.300,00')
    await user.click(editScope.getByRole('button', { name: 'Salvar' }))

    const editedRow = (await screen.findByText('Carteira principal')).closest(
      'tr',
    )
    expect(editedRow).not.toBeNull()
    expect(
      within(editedRow as HTMLTableRowElement).getByText(/65,44/),
    ).toHaveClass('text-rose-600')

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(
      within(editedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Arquivar',
      }),
    )

    expect(confirmSpy).toHaveBeenCalled()
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    await user.click(await screen.findByText(/Fontes arquivadas \(1\)/))

    const archivedRow = (await screen.findByText('Carteira principal')).closest(
      'tr',
    )
    expect(archivedRow).not.toBeNull()
    expect(
      within(archivedRow as HTMLTableRowElement).getByText('Arquivada'),
    ).toBeInTheDocument()

    await user.click(
      within(archivedRow as HTMLTableRowElement).getByRole('button', {
        name: 'Desarquivar',
      }),
    )

    const activeRow = (await screen.findByText('Carteira principal')).closest(
      'tr',
    )
    expect(
      within(activeRow as HTMLTableRowElement).getByRole('button', {
        name: 'Editar',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Fontes arquivadas/)).not.toBeInTheDocument()

    confirmSpy.mockRestore()
  })

  it('formats amounts on blur and adjusts excess decimals immediately', async () => {
    const user = userEvent.setup()
    render(<App service={service} planService={planService} />)

    const initial = screen.getByLabelText('Saldo Inicial')
    await user.click(initial)
    await user.keyboard('500')
    await user.tab()

    expect(initial).toHaveValue('500,00')

    const minimum = screen.getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    expect(minimum).toHaveValue('0,00')
    expect(screen.getByRole('status')).toHaveTextContent(
      /ajustado para no máximo 2 casas decimais/,
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cleans stray characters and separators on blur', async () => {
    const user = userEvent.setup()
    render(<App service={service} planService={planService} />)

    const initial = screen.getByLabelText('Saldo Inicial')
    await user.clear(initial)
    await user.keyboard(',1500,00')
    await user.tab()

    expect(initial).toHaveValue('1.500,00')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('dismisses the adjustment warning after a few seconds', async () => {
    const user = userEvent.setup()
    render(<App service={service} planService={planService} />)

    const minimum = screen.getByLabelText('Saldo Mínimo')
    await user.clear(minimum)
    await user.keyboard('0,000500')
    await user.tab()

    expect(minimum).toHaveValue('0,00')
    expect(screen.getByRole('status')).toBeInTheDocument()

    await waitFor(
      () => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument()
      },
      { timeout: 5000 },
    )
  })

  it('shows a validation error when the name is duplicated', async () => {
    const user = userEvent.setup()
    await service.create({
      name: 'Carteira',
      initialBalance: 0,
      minimumBalance: 0,
    })
    render(<App service={service} planService={planService} />)

    await screen.findByText('Carteira')

    await user.type(screen.getByLabelText('Nome'), 'carteira')
    await user.click(screen.getByRole('button', { name: 'Adicionar Fonte' }))

    expect(
      await screen.findByText('Já existe uma Fonte de Saldo com esse nome.'),
    ).toBeInTheDocument()
  })

  it('opens the Envelopes & Orçamento screen', async () => {
    const user = userEvent.setup()
    render(<App service={service} planService={planService} />)

    await user.click(
      screen.getByRole('button', { name: 'Envelopes & Orçamento' }),
    )

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Envelopes & Orçamento',
      }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/Período:/)).toBeInTheDocument()
  })
})
