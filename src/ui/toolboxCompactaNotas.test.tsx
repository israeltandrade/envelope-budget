import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import { App } from './App'

interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
}

function createAppServices(): AppServices {
  let nextId = 0
  const sourceRepository = new InMemoryBalanceSourceRepository()
  const transactionRepository = new InMemoryTransactionRepository()
  const incomeRepository = new InMemoryPlannedItemRepository()
  const envelopeRepository = new InMemoryPlannedItemRepository()
  const backupRepository = new InMemoryBackupRepository()
  const generateId = () => {
    nextId += 1
    return `compact-notas-${nextId}`
  }

  const service = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
    { generateId },
  )
  const planService = new PlanService(
    incomeRepository,
    envelopeRepository,
    transactionRepository,
    { generateId, now: () => new Date(2026, 11, 9) },
  )
  const movementsService = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeRepository,
    envelopeRepository,
    { generateId },
  )
  const dashboardService = new DashboardService(service, planService)
  const deletionService = new DeletionService(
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
  const backupService = new BackupService(backupRepository)

  return {
    service,
    movementsService,
    planService,
    dashboardService,
    deletionService,
    backupService,
  }
}

async function openCompactPopover(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  const group = screen.getByRole('group', {
    name: 'Acesso compacto à Toolbox',
  })
  const toolsButton = within(group).getByRole('button', {
    name: 'Ferramentas',
  })
  await user.click(toolsButton)
  const popover = document.getElementById('toolbox-compacto')
  expect(popover).not.toBeNull()
  return popover as HTMLElement
}

describe('Toolbox compacta — Notas em modal (#162)', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1024)
    setWindowHeight(768)
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreSectionPageMocks()
  })

  it('expõe os 3 abridores de Nota no popover e abre o modal de Nota geral', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const popover = await openCompactPopover(user)
    const general = within(popover).getByRole('button', { name: 'Nota geral' })
    const tab = within(popover).getByRole('button', { name: 'Nota da aba' })
    const section = within(popover).getByRole('button', {
      name: 'Nota da seção',
    })

    for (const opener of [general, tab, section]) {
      expect(opener).toHaveAttribute('aria-controls', 'toolbox-compacto-nota')
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    }

    await user.click(general)

    expect(document.getElementById('toolbox-compacto')).toBeNull()

    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog).toHaveAttribute('id', 'toolbox-compacto-nota')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveTextContent('Nota geral')
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toBeVisible()
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
    expect(
      dialog.querySelector('textarea, input, [contenteditable="true"]'),
    ).toBeNull()
  })

  it('usa o backdrop centralizado z-50 do diálogo compartilhado e fecha por Esc, backdrop e Fechar', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const openGeneral = async () => {
      const popover = await openCompactPopover(user)
      await user.click(
        within(popover).getByRole('button', { name: 'Nota geral' }),
      )
      return await screen.findByRole('dialog', { name: 'Nota geral' })
    }

    let dialog = await openGeneral()
    const backdrop = dialog.parentElement as HTMLElement
    expect(backdrop).toHaveClass('fixed', 'inset-0', 'z-50', 'flex')
    expect(backdrop).toHaveClass('items-center', 'justify-center')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Fechar'])
    expect(
      dialog.querySelector('[aria-hidden="true"].border-dashed'),
    ).not.toBeNull()

    // Fechar
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()

    // Esc
    dialog = await openGeneral()
    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()

    // Clique no backdrop
    dialog = await openGeneral()
    await user.click(dialog.parentElement as HTMLElement)
    expect(
      screen.queryByRole('dialog', { name: 'Nota geral' }),
    ).not.toBeInTheDocument()
  })

  it('reflete o contexto vivo da aba/seção no título e cai em "Sem seção ativa" no Backup', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const openNote = async (name: string) => {
      const popover = await openCompactPopover(user)
      await user.click(within(popover).getByRole('button', { name }))
    }

    await openNote('Nota da seção')
    const sectionDialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Fontes de saldo',
    })
    await user.click(
      within(sectionDialog).getByRole('button', { name: 'Fechar' }),
    )

    await openNote('Nota da aba')
    const tabDialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })

    // Trocar de aba com o modal aberto atualiza o título ao vivo.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    expect(
      await screen.findByRole('dialog', {
        name: 'Nota da aba — Movimentações',
      }),
    ).toBe(tabDialog)

    // Trocar para Nota da seção no contexto ativo de Movimentações.
    await openNote('Nota da seção')
    expect(
      await screen.findByRole('dialog', {
        name: 'Nota da seção — Nova movimentação',
      }),
    ).toBe(tabDialog)

    // A seção ativa publicada pelo scrollspy acompanha o título ao vivo.
    const movementsNav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    await user.click(
      within(movementsNav).getByRole('link', { name: 'Extrato' }),
    )
    expect(
      await screen.findByRole('dialog', {
        name: 'Nota da seção — Extrato',
      }),
    ).toBe(tabDialog)

    // Backup não tem seção ativa: fallback mantendo o modal aberto.
    await user.click(within(header).getByRole('button', { name: 'Backup' }))
    const backupDialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Sem seção ativa',
    })
    expect(backupDialog).toBe(tabDialog)
  })

  it('alterna e troca o contexto ao reabrir o popover, mantendo um único modal', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    let popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })

    // Reabrir o popover reflete aria-expanded no abridor ativo.
    popover = await openCompactPopover(user)
    expect(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(popover).getByRole('button', { name: 'Nota da aba' }),
    ).toHaveAttribute('aria-expanded', 'false')

    // Outro abridor troca o contexto e fecha o popover.
    await user.click(
      within(popover).getByRole('button', { name: 'Nota da aba' }),
    )
    expect(document.getElementById('toolbox-compacto')).toBeNull()
    expect(
      await screen.findByRole('dialog', {
        name: 'Nota da aba — Fontes e planejamento',
      }),
    ).toBe(dialog)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)

    // O mesmo abridor, clicado de novo, fecha o modal.
    popover = await openCompactPopover(user)
    const activeTabOpener = within(popover).getByRole('button', {
      name: 'Nota da aba',
    })
    expect(activeTabOpener).toHaveAttribute('aria-expanded', 'true')
    await user.click(activeTabOpener)
    expect(document.getElementById('toolbox-compacto')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('mantém o estado de Nota independente da Toolbox lateral', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)
    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota geral' }),
    )

    // Abrir Nota pela lateral não instancia o modal compacto.
    expect(document.getElementById('toolbox-compacto-nota')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const popover = await openCompactPopover(user)
    for (const opener of within(popover).getAllByRole('button', {
      name: /^Nota/,
    })) {
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    }

    // Abrir Nota compacta não altera o drawer lateral aberto.
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(
      within(toolbox).getByRole('region', { name: 'Nota geral' }),
    ).toBeInTheDocument()
    expect(document.querySelectorAll('#toolbox-drawer')).toHaveLength(1)

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      within(toolbox).getByRole('region', { name: 'Nota geral' }),
    ).toBeInTheDocument()
  })

  it('cabe no perfil curto com altura máxima e rolagem interna no diálogo', async () => {
    setWindowHeight(640)
    const user = userEvent.setup()
    render(<App {...services} />)

    const popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )

    const dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    expect(dialog.className).toMatch(/\bmax-h-/)
    expect(dialog).toHaveClass('overflow-y-auto')
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toBeVisible()
  })

  it('não grava em storage nem chama serviços, domínio ou Backup ao usar as Notas compactas', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)
    await screen.findByText(/Nenhuma Fonte de Saldo ativa/)

    const serviceSpies = [
      vi.spyOn(services.service, 'list'),
      vi.spyOn(services.service, 'create'),
      vi.spyOn(services.service, 'update'),
      vi.spyOn(services.service, 'archive'),
      vi.spyOn(services.planService, 'getPlan'),
      vi.spyOn(services.planService, 'createIncomeCategory'),
      vi.spyOn(services.planService, 'updateIncomeCategory'),
      vi.spyOn(services.planService, 'createEnvelope'),
      vi.spyOn(services.planService, 'updateEnvelope'),
      vi.spyOn(services.movementsService, 'list'),
      vi.spyOn(services.movementsService, 'createExpense'),
      vi.spyOn(services.dashboardService, 'getDashboard'),
      vi.spyOn(services.deletionService, 'preview'),
      vi.spyOn(services.deletionService, 'purge'),
      vi.spyOn(services.backupService, 'exportJson'),
      vi.spyOn(services.backupService, 'exportCsv'),
      vi.spyOn(services.backupService, 'restoreBackup'),
      vi.spyOn(services.backupService, 'importJson'),
    ]
    const storageWriteSpies = [
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
    ]
    const indexedDbOpen =
      typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
        ? vi.spyOn(indexedDB, 'open')
        : null
    const snapshot = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index)!
        return [key, storage.getItem(key)]
      })
    const localBefore = snapshot(window.localStorage)
    const sessionBefore = snapshot(window.sessionStorage)

    let popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    let dialog = await screen.findByRole('dialog', { name: 'Nota geral' })
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota da aba' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    await user.keyboard('{Escape}')

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota da seção' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Fontes de saldo',
    })
    await user.click(dialog.parentElement as HTMLElement)

    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )
    await screen.findByRole('dialog', { name: 'Nota geral' })
    popover = await openCompactPopover(user)
    await user.click(
      within(popover).getByRole('button', { name: 'Nota geral' }),
    )

    for (const spy of serviceSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    for (const spy of storageWriteSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    if (indexedDbOpen !== null) {
      expect(indexedDbOpen).not.toHaveBeenCalled()
    }
    expect(snapshot(window.localStorage)).toEqual(localBefore)
    expect(snapshot(window.sessionStorage)).toEqual(sessionBefore)
  })
})
