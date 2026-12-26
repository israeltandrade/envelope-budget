import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { makeEnvelope, makeIncomeCategory } from '../test/factories'
import type { ExpenseEnvelope } from '../domain/plan'
import {
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
} from '../test/sectionPageMocks'
import { FocusModeContext } from './focusMode'
import { MovementsPage } from './MovementsPage'

/**
 * T3 — setas discretas de navegação entre seções (arrows) integradas às
 * páginas. Verifica a regra de extremos: a 1ª seção só tem seta "next"
 * (↓), a última só tem seta "previous" (↑). Clicar na seta navega com fade
 * (o SectionNavigator faz a troca de activeId + scroll).
 */
describe('Setas discretas de navegação (T3)', () => {
  let service: MovementsService
  let sourcesService: BalanceSourcesService
  let planService: PlanService
  let deletionService: DeletionService

  beforeEach(() => {
    window.localStorage.clear()

    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository =
      new InMemoryPlannedItemRepository<ExpenseEnvelope>()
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
    ])
    incomeRepository.seed([
      makeIncomeCategory({
        id: 'salary',
        name: 'Salário',
        plannedAmount: 500_000,
      }),
    ])
    envelopeRepository.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 100_000 }),
    ])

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
      {
        generateId,
        now: () => new Date(2026, 11, 9),
      },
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

  afterEach(restoreSectionPageMocks)

  function renderPage() {
    return render(
      <FocusModeContext.Provider
        value={{ focusMode: true, setFocusMode: vi.fn() }}
      >
        <MovementsPage
          service={service}
          sourcesService={sourcesService}
          planService={planService}
          deletionService={deletionService}
        />
      </FocusModeContext.Provider>,
    )
  }

  it('na 1ª seção mostra apenas a seta seguinte (↓ Extrato) e oculta a anterior', () => {
    renderPage()
    const nextArrow = screen.getByRole('button', {
      name: 'Próxima seção: Extrato',
    })
    expect(nextArrow).toHaveTextContent('↓')
    expect(nextArrow).toHaveTextContent('Extrato')
    expect(
      screen.queryByRole('button', {
        name: 'Seção anterior: Nova movimentação',
      }),
    ).not.toBeInTheDocument()
  })

  it('clicar na seta seguinte navega para a Extrato, trocando para a seta anterior (↑)', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const user = userEvent.setup()
    renderPage()
    scrollTo.mockClear()

    await user.click(
      screen.getByRole('button', { name: 'Próxima seção: Extrato' }),
    )

    // A seção Extrato agora é a ativa: a seta "previous" aparece, a "next" some.
    expect(
      screen.getByRole('button', {
        name: 'Seção anterior: Nova movimentação',
      }),
    ).toHaveTextContent('↑')
    expect(
      screen.queryByRole('button', { name: 'Próxima seção: Extrato' }),
    ).not.toBeInTheDocument()

    // A navegação abriu o Disclosure e rocou até ele (scrollIntoView com
    // block:start), sem usar o topo absoluto.
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('clicar na seta anterior volta para a Nova movimentação e rola ao topo', async () => {
    const { scrollIntoView, scrollTo } = installScrollMocks()
    const user = userEvent.setup()
    renderPage()

    // Vai para a Extrato (1ª navegação pela seta seguinte).
    await user.click(
      screen.getByRole('button', { name: 'Próxima seção: Extrato' }),
    )
    expect(scrollIntoView).toHaveBeenCalledTimes(1)

    // Volta para a Nova movimentação (seção 1 → topo absoluto).
    scrollIntoView.mockClear()
    await user.click(
      screen.getByRole('button', {
        name: 'Seção anterior: Nova movimentação',
      }),
    )

    // A 1ª seção não usa scrollIntoView: rola ao topo.
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('as seções em Movimento usam o mesmo SectionNavigator (aria-current atualizado pelas setas)', async () => {
    installScrollMocks()
    const user = userEvent.setup()
    renderPage()

    const nav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    const links = within(nav).getAllByRole('link')
    expect(links[0]).toHaveAttribute('aria-current', 'location')

    await user.click(
      screen.getByRole('button', { name: 'Próxima seção: Extrato' }),
    )

    expect(links[1]).toHaveAttribute('aria-current', 'location')
    expect(links[0]).not.toHaveAttribute('aria-current')
  })
})
