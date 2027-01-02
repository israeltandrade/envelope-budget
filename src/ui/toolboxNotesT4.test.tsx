import { render, screen, waitFor, within } from '@testing-library/react'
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

describe('Notas da Toolbox — Nota da seção (T4, chave section/{tabId}/{sectionId})', () => {
  let services: AppServices

  beforeEach(() => {
    setWindowWidth(1280)
    setWindowHeight(800)
    installScrollMocks()
    // O scrollspy recalcula via rAF; em jsdom a geometria zerada faria o
    // fallback de 30 ms voltar à 1ª seção no meio da digitação. Congela o
    // recálculo para que a seção ativa permaneça a navegada pelo teste.
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    services = createAppServices()
  })

  afterEach(() => {
    restoreSectionPageMocks()
    vi.restoreAllMocks()
  })

  it('acompanha a seção ativa e mantém notas distintas por (aba, seção) no drawer', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })
    const planNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })

    // Seção inicial: Fontes de saldo (seção/plan/balance-sources-list).
    await user.click(sectionButton)
    let region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    let textarea = await within(region).findByRole('textbox')
    expect(textarea).toBeEnabled()
    expect(textarea).toHaveAccessibleName('Nota da seção — Fontes de saldo')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'nota fontes')

    // Troca de seção com o drawer aberto: o editor antigo descarrega a nota
    // na sua própria chave e carrega a nota da nova seção.
    await user.click(within(planNav).getByRole('link', { name: 'Receitas' }))
    region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Receitas',
    })
    textarea = await within(region).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'nota receitas')
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))

    // Outra aba: nota distinta para a mesma posição de seção.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    await user.click(sectionButton)
    region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Nova movimentação',
    })
    textarea = await within(region).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'nota movimentação')
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))

    // Voltando à aba e à seção iniciais, a nota persiste.
    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    await user.click(sectionButton)
    region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(await within(region).findByRole('textbox')).toHaveValue(
      'nota fontes',
    )

    expect(
      await services.toolboxNotesService.get(
        'section/plan/balance-sources-list',
      ),
    ).toBe('nota fontes')
    expect(
      await services.toolboxNotesService.get('section/plan/income-list'),
    ).toBe('nota receitas')
    expect(
      await services.toolboxNotesService.get('section/movements/movement-form'),
    ).toBe('nota movimentação')
  })

  it('desabilita o botão da Nota da seção enquanto não há seção publicada e reabilita ao publicar', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const header = screen.getByRole('banner')
    // Ao entrar no Dashboard, o scrollspy publica a 1ª seção
    // ("Resumo financeiro") e o botão fica habilitado para ela.
    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))

    const notesGet = vi.spyOn(services.toolboxNotesService, 'get')
    const notesSet = vi.spyOn(services.toolboxNotesService, 'set')

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })

    // A 1ª seção é publicada automaticamente ao entrar na aba.
    await waitFor(() => {
      expect(within(header).getByText('Resumo financeiro')).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(sectionButton).not.toBeDisabled()
    })

    await user.click(sectionButton)
    const region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Resumo financeiro',
    })
    await within(region).findByRole('textbox')
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))
    expect(notesGet).toHaveBeenCalled()
    expect(notesSet).not.toHaveBeenCalled()
  })

  it('grava o rascunho pendente na chave antiga ao trocar de aba e reabre ao voltar', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })

    await user.click(sectionButton)
    const region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    const textarea = await within(region).findByRole('textbox')
    await user.type(textarea, 'rascunho pendente')

    // Troca de aba sem fechar antes: o rascunho é gravado na chave antiga e
    // o drawer migra para a 1ª seção da nova aba (que tem seções).
    await user.click(within(header).getByRole('button', { name: 'Dashboard' }))
    expect(
      await services.toolboxNotesService.get(
        'section/plan/balance-sources-list',
      ),
    ).toBe('rascunho pendente')
    const dashboardRegion = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Resumo financeiro',
    })
    expect(await within(dashboardRegion).findByRole('textbox')).toHaveValue('')
    expect(sectionButton).toHaveAttribute('aria-expanded', 'true')

    // Ao voltar, a seleção persistida reabre a Nota da seção automaticamente.
    await user.click(
      within(header).getByRole('button', { name: 'Fontes e planejamento' }),
    )
    const reopened = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(await within(reopened).findByRole('textbox')).toHaveValue(
      'rascunho pendente',
    )
    expect(sectionButton).toHaveAttribute('aria-expanded', 'true')
  })

  it('persiste a Nota da seção no modal compacto acompanhando a seção ativa', async () => {
    setWindowWidth(1024)
    setWindowHeight(768)
    const user = userEvent.setup()
    render(<App {...services} />)

    const planNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    await user.click(
      within(planNav).getByRole('button', { name: 'Nota da seção' }),
    )
    let dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Fontes de saldo',
    })
    let textarea = await within(dialog).findByRole('textbox')
    expect(textarea).toBeEnabled()
    await user.type(textarea, 'fontes compacto')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await user.click(within(planNav).getByRole('link', { name: 'Receitas' }))
    await user.click(
      within(planNav).getByRole('button', { name: 'Nota da seção' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Receitas',
    })
    textarea = await within(dialog).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'receitas compacto')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await user.click(within(planNav).getByRole('link', { name: 'Receitas' }))
    await user.click(
      within(planNav).getByRole('button', { name: 'Nota da seção' }),
    )
    dialog = await screen.findByRole('dialog', {
      name: 'Nota da seção — Receitas',
    })
    expect(await within(dialog).findByRole('textbox')).toHaveValue(
      'receitas compacto',
    )

    expect(
      await services.toolboxNotesService.get(
        'section/plan/balance-sources-list',
      ),
    ).toBe('fontes compacto')
    expect(
      await services.toolboxNotesService.get('section/plan/income-list'),
    ).toBe('receitas compacto')
  })

  it('retém a nota órfã de Itens arquivados quando a seção some e a exibe quando ela volta', async () => {
    const income = await services.planService.createIncomeCategory({
      name: 'Salário arquivado',
      plannedAmount: 0,
    })
    await services.planService.archiveIncomeCategory(income.id)

    const user = userEvent.setup()
    render(<App {...services} />)

    const planNav = screen.getByRole('navigation', {
      name: 'Seções de Fontes e planejamento',
    })
    const archivedLink = await within(planNav).findByRole('link', {
      name: 'Itens arquivados',
    })
    await user.click(archivedLink)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })
    await user.click(sectionButton)
    let region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Itens arquivados',
    })
    const textarea = await within(region).findByRole('textbox')
    expect(textarea).toHaveValue('')
    await user.type(textarea, 'lembrete arquivados')
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))

    expect(
      await services.toolboxNotesService.get('section/plan/archived-items'),
    ).toBe('lembrete arquivados')

    // Desarquiva o único item: a seção condicional some e a nota fica oculta.
    await user.click(screen.getByText(/Itens arquivados \(1\)/))
    const archivedRow = await screen.findByRole('row', {
      name: /Salário arquivado/,
    })
    await user.click(
      within(archivedRow).getByRole('button', { name: /^Desarquivar/ }),
    )
    await waitFor(() => {
      expect(screen.queryByText(/Itens arquivados/)).not.toBeInTheDocument()
    })

    // A seção some: o drawer sai de "Itens arquivados" e a nota fica oculta.
    await user.click(sectionButton)
    region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    expect(await within(region).findByRole('textbox')).toHaveValue('')
    await user.click(within(region).getByRole('button', { name: 'Fechar' }))
    expect(
      await services.toolboxNotesService.get('section/plan/archived-items'),
    ).toBe('lembrete arquivados')

    // Arquivar novamente traz a seção de volta: a nota reaparece intacta.
    const activeRow = screen
      .getByText('Salário arquivado')
      .closest('tr') as HTMLElement
    await user.click(
      within(activeRow).getByRole('button', { name: 'Arquivar' }),
    )
    const archiveDialog = await screen.findByRole('dialog', {
      name: /Arquivar "Salário arquivado"\?/,
    })
    await user.click(
      within(archiveDialog).getByRole('button', { name: 'Arquivar' }),
    )
    await within(planNav).findByRole('link', { name: 'Itens arquivados' })
    await user.click(
      within(planNav).getByRole('link', { name: 'Itens arquivados' }),
    )
    await user.click(sectionButton)
    region = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Itens arquivados',
    })
    expect(await within(region).findByRole('textbox')).toHaveValue(
      'lembrete arquivados',
    )
  })
  it('mantém a Nota da seção aberta ao trocar para outra aba com seções, migrando para a primeira seção', async () => {
    const user = userEvent.setup()
    render(<App {...services} />)

    const header = screen.getByRole('banner')
    await within(header).findByText('Fontes de saldo')
    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const sectionButton = within(toolbox).getByRole('button', {
      name: 'Nota da seção',
    })

    await user.click(sectionButton)
    const planRegion = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Fontes de saldo',
    })
    const planTextarea = await within(planRegion).findByRole('textbox')
    await user.type(planTextarea, 'nota do plano')

    // Troca para aba com seções: a superfície continua aberta e o editor
    // migra para a 1ª seção da nova aba, gravando a nota pendente na antiga.
    await user.click(
      within(header).getByRole('button', { name: 'Movimentações' }),
    )
    const movementsRegion = await within(toolbox).findByRole('region', {
      name: 'Nota da seção — Nova movimentação',
    })
    const movementsTextarea =
      await within(movementsRegion).findByRole('textbox')
    expect(movementsTextarea).toHaveValue('')
    expect(
      await services.toolboxNotesService.get(
        'section/plan/balance-sources-list',
      ),
    ).toBe('nota do plano')
  })
})
