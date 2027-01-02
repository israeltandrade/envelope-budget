import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BalanceSourcesService } from '../application/balance-sources-service'
import { BackupService } from '../application/backup-service'
import { DashboardService } from '../application/dashboard-service'
import { DeletionService } from '../application/deletion-service'
import { MovementsService } from '../application/movements-service'
import { PlanService } from '../application/plan-service'
import { ResetService } from '../application/reset-service'
import { ToolboxNotesService } from '../application/toolbox-notes-service'
import {
  InMemoryBackupRepository,
  InMemoryBalanceSourceRepository,
  InMemoryPlannedItemRepository,
  InMemoryPurgeRepository,
  InMemoryResetRepository,
  InMemoryToolboxNoteRepository,
  InMemoryTransactionRepository,
} from '../test/in-memory-repositories'
import {
  installScrollMocks,
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import { createBackupFilePort } from '../test/backup-file-port-mock'
import { App } from './App'
import type { BackupFilePort, RuntimeInfoPort } from '../runtime/ports'

interface AppServices {
  service: BalanceSourcesService
  movementsService: MovementsService
  planService: PlanService
  dashboardService: DashboardService
  deletionService: DeletionService
  backupService: BackupService
  resetService: ResetService
  toolboxNotesService: ToolboxNotesService
  backupFile: BackupFilePort
  runtimeInfo: RuntimeInfoPort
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
    return `id-${nextId}`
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
    { generateId },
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
  const resetService = new ResetService(
    new InMemoryResetRepository(
      sourceRepository,
      incomeRepository,
      envelopeRepository,
      transactionRepository,
      new InMemoryToolboxNoteRepository(),
    ),
    backupService,
  )
  const toolboxNotesService = new ToolboxNotesService(
    new InMemoryToolboxNoteRepository(),
  )

  // Mock de BackupFilePort para testes
  const backupFile = createBackupFilePort()

  // Mock de RuntimeInfoPort para testes (valores fixos e arbitrários)
  const runtimeInfo: RuntimeInfoPort = {
    getInfo: () => ({
      appVersion: '0.0.0-test',
      databaseSchemaVersion: 4,
      backupSchemaVersion: 2,
      environment: 'web',
    }),
  }

  return {
    service,
    movementsService,
    planService,
    dashboardService,
    deletionService,
    backupService,
    resetService,
    toolboxNotesService,
    backupFile,
    runtimeInfo,
  }
}

describe('Notas da Toolbox — Nota da aba (T3, chave tab/{tabId})', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1280)
    setWindowHeight(800)
    installScrollMocks()
    services = createAppServices()
  })

  afterEach(() => {
    restoreSectionPageMocks()
    vi.restoreAllMocks()
  })

  it('persiste notas da aba independentes por aba no drawer lateral', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const header = screen.getByRole('banner')

    // Aba Fontes e planejamento → Nota da aba com título da aba ativa.
    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota da aba' }),
    )
    const planRegion = within(toolbox).getByRole('region', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    const planTextarea = await within(planRegion).findByRole('textbox')
    expect(planTextarea).toHaveValue('')
    await user.type(planTextarea, 'nota do plano')
    await user.click(within(planRegion).getByRole('button', { name: 'Fechar' }))

    // Troca para Movimentações: a nota da aba é outra (começa vazia).
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota da aba' }),
    )
    const movementsRegion = within(toolbox).getByRole('region', {
      name: 'Nota da aba — Movimentações',
    })
    const movementsTextarea =
      await within(movementsRegion).findByRole('textbox')
    expect(movementsTextarea).toHaveValue('')
    await user.type(movementsTextarea, 'nota das movimentações')
    await user.click(
      within(movementsRegion).getByRole('button', { name: 'Fechar' }),
    )

    // Fecha/reabre: cada aba mantém a sua própria nota.
    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota da aba' }),
    )
    const planRegionAgain = within(toolbox).getByRole('region', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    expect(await within(planRegionAgain).findByRole('textbox')).toHaveValue(
      'nota do plano',
    )

    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    expect(await within(toolbox).findByRole('textbox')).toHaveValue(
      'nota das movimentações',
    )

    // Persistência sob a chave canônica tab/{tabId}.
    expect(await services.toolboxNotesService.get('tab/plan')).toBe(
      'nota do plano',
    )
    expect(await services.toolboxNotesService.get('tab/movements')).toBe(
      'nota das movimentações',
    )
  })

  it('mantém uma nota distinta para cada uma das três abas', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const tabs = [
      { id: 'plan', label: 'Fontes e planejamento' },
      { id: 'movements', label: 'Movimentações' },
      { id: 'dashboard', label: 'Dashboard' },
    ] as const
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const header = screen.getByRole('banner')

    for (const tab of tabs) {
      await user.click(within(header).getByRole('button', { name: tab.label }))
      await user.click(
        within(toolbox).getByRole('button', { name: 'Nota da aba' }),
      )
      const region = within(toolbox).getByRole('region', {
        name: `Nota da aba — ${tab.label}`,
      })
      const textarea = await within(region).findByRole('textbox')
      expect(textarea).toHaveValue('')
      await user.type(textarea, `nota de ${tab.id}`)
      await user.click(within(region).getByRole('button', { name: 'Fechar' }))
    }

    for (const tab of tabs) {
      expect(await services.toolboxNotesService.get(`tab/${tab.id}`)).toBe(
        `nota de ${tab.id}`,
      )
    }
  })

  it('persiste a Nota da aba independente por aba no modal compacto', async () => {
    setWindowWidth(1024)
    setWindowHeight(768)
    const user = userEvent.setup()
    render(<App {...services} />)

    const header = screen.getByRole('banner')
    const compactNav = () =>
      screen.getByRole('navigation', {
        name: 'Seções de Fontes e planejamento',
      })

    await user.click(
      within(compactNav()).getByRole('button', { name: 'Nota da aba' }),
    )
    let dialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    const dialogHeading = within(dialog).getByRole('heading', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    expect(within(dialogHeading).getByText('Nota da aba')).toBeInTheDocument()
    expect(
      within(dialogHeading).getByText('Fontes e planejamento'),
    ).toHaveClass('mt-1.5', 'whitespace-nowrap')
    let textarea = await within(dialog).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'plano compacto')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    const movementsNav = screen.getByRole('navigation', {
      name: 'Seções de Movimentações',
    })
    await user.click(
      within(movementsNav).getByRole('button', { name: 'Nota da aba' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Movimentações',
    })
    textarea = await within(dialog).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'movimentações compacto')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    await user.click(
      within(compactNav()).getByRole('button', { name: 'Nota da aba' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    expect(await within(dialog).findByRole('textbox')).toHaveValue(
      'plano compacto',
    )

    expect(await services.toolboxNotesService.get('tab/plan')).toBe(
      'plano compacto',
    )
    expect(await services.toolboxNotesService.get('tab/movements')).toBe(
      'movimentações compacto',
    )
  })
  it('exibe título curto e subtítulo da aba/seção em linha única e espaçada, mantendo o nome acessível contextual', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })

    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota da aba' }),
    )
    const tabRegion = await within(toolbox).findByRole('region', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    const tabHeading = within(tabRegion).getByRole('heading', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    expect(within(tabHeading).getByText('Nota da aba')).toHaveClass('pr-16')
    expect(within(tabHeading).getByText('Fontes e planejamento')).toHaveClass(
      'mt-1.5',
      'whitespace-nowrap',
    )
    expect(tabHeading).toHaveAttribute(
      'aria-label',
      'Nota da aba — Fontes e planejamento',
    )

    await user.click(
      within(toolbox).getByRole('button', { name: 'Nota da seção' }),
    )
    const sectionRegion = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    const sectionHeading = within(sectionRegion).getByRole('heading', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(
      within(sectionHeading).getByText('Nota da seção'),
    ).toBeInTheDocument()
    expect(within(sectionHeading).getByText('Fontes de saldo')).toHaveClass(
      'mt-1.5',
      'whitespace-nowrap',
    )
  })

  it('destaca o botão da Nota ativa no drawer com fundo escuro e ícone branco, como no compacto', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const generalButton = within(toolbox).getByRole('button', {
      name: 'Nota geral',
    })
    const tabButton = within(toolbox).getByRole('button', {
      name: 'Nota da aba',
    })

    await user.click(generalButton)
    expect(generalButton).toHaveClass(
      'border-slate-900',
      'bg-slate-900',
      'text-white',
    )
    expect(tabButton).not.toHaveClass('bg-slate-900')

    await user.click(tabButton)
    expect(tabButton).toHaveClass(
      'border-slate-900',
      'bg-slate-900',
      'text-white',
    )
    expect(generalButton).not.toHaveClass('bg-slate-900')

    const region = within(toolbox).getByRole('region', {
      name: 'Nota da aba — Fontes e planejamento',
    })
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))
    expect(tabButton).not.toHaveClass('bg-slate-900')
    expect(tabButton).toHaveClass('bg-white', 'text-slate-700')
  })
})
