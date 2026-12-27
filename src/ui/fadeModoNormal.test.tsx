import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { DeletionService } from '../application/deletion-service'
import { PlanService } from '../application/plan-service'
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
import {
  installLayoutMock,
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
} from '../test/sectionPageMocks'
import { PlanPage } from './PlanPage'

/**
 * Hotfix: o fade entre seções (fases `out`/`in` com `opacity: 0`) só deve
 * existir no Modo foco (`focusMode: true`). Em modo normal (`focusMode:
 * false`) o SectionNavigator não notifica fases de fade e as seções nunca
 * devem ficar opacas, mesmo ao navegar entre elas.
 */
describe('Modo normal — fade entre seções desligado', () => {
  let service: PlanService
  let sourcesService: BalanceSourcesService
  let deletionService: DeletionService

  beforeEach(() => {
    let nextId = 0
    const sourceRepository = new InMemoryBalanceSourceRepository()
    const incomeRepository = new InMemoryPlannedItemRepository()
    const envelopeRepository = new InMemoryPlannedItemRepository()
    const transactionRepository = new InMemoryTransactionRepository()
    const generateId = () => {
      nextId += 1
      return `plan-${nextId}`
    }

    service = new PlanService(
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      { generateId, now: () => new Date(2026, 11, 9) },
    )
    sourcesService = new BalanceSourcesService(
      sourceRepository,
      transactionRepository,
      { generateId },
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

    sourceRepository.seed([
      makeSource({ id: 'source-1', name: 'Carteira', initialBalance: 100_000 }),
    ])
    incomeRepository.seed([
      makeIncomeCategory({ id: 'salary', name: 'Salário' }),
    ])
    envelopeRepository.seed([
      makeEnvelope({ id: 'market', name: 'Mercado', plannedAmount: 10_000 }),
    ])
    transactionRepository.seed([
      makeTransaction({
        id: 'tx-1',
        type: 'EXPENSE',
        amount: 2_000,
        date: '2026-11-05',
        sourceId: 'source-1',
        envelopeId: 'market',
      }),
    ])
  })

  afterEach(restoreSectionPageMocks)

  function renderPage() {
    installScrollMocks()
    installLayoutMock({
      lastSectionId: 'archived-items',
      lastSectionTop: 1300,
      naturalContentBottom: 1500,
    })
    setWindowHeight(800)
    return render(
      <PlanPage
        service={service}
        sourcesService={sourcesService}
        deletionService={deletionService}
      />,
    )
  }

  function sectionOpacity(id: string): string {
    const el = document.querySelector<HTMLElement>(`[data-section-id="${id}"]`)
    expect(el).not.toBeNull()
    return el!.style.opacity
  }

  it('não aplica opacidade 0 ao navegar entre seções com focusMode desligado', () => {
    renderPage()

    // Sem FocusProvider, useFocusMode() cai no fallback (focusMode: false):
    // o SectionNavigator não deve disparar fases de fade e nenhuma seção
    // deve ficar com `opacity: 0` durante a navegação.
    fireEvent.click(screen.getByRole('link', { name: 'Receitas' }))
    fireEvent.click(screen.getByRole('link', { name: 'Envelopes' }))
    fireEvent.click(screen.getByRole('link', { name: 'Fontes de saldo' }))

    for (const id of ['balance-sources-list', 'income-list', 'envelope-list']) {
      expect(sectionOpacity(id)).toBe('')
    }
  })
})
