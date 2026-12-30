/**
 * Detecção de runtime Tauri validada contra a API real do Tauri 2.
 * Não assume o global reservado — usa a API oficial `isTauri()`.
 * Confinado ao composition root; import dinâmico apenas no caminho Tauri.
 */

import type { RuntimeModule } from './ports'

// Flag de build-time: true no build Tauri (via define no vite.config.ts), false no build web
// Isso elimina o import dinâmico de @tauri-apps/api/core do build web
const __TAURI_BUILD__ = import.meta.env?.TAURI_BUILD === true

/**
 * Verifica se estamos rodando dentro do Tauri 2 usando a API oficial.
 * Em Tauri 2, `@tauri-apps/api/core` exporta `isTauri()` que valida
 * corretamente o contexto (não apenas a presença do global reservado).
 * No build web, retorna false imediatamente (sem import dinâmico).
 */
export async function detectTauriRuntime(): Promise<boolean> {
  if (!__TAURI_BUILD__) {
    // Build web: sabemos que não estamos no Tauri, sem import dinâmico
    return false
  }
  try {
    // Import dinâmico: só roda no build Tauri; build web não inclui @tauri-apps/*
    const { isTauri } = await import('@tauri-apps/api/core')
    return await isTauri()
  } catch {
    // Se o import falhar ou isTauri lançar, não estamos no Tauri
    return false
  }
}

/**
 * Cria o módulo de runtime para Web (browser).
 * Zero dependências Tauri; usa adaptadores browser nativos.
 */
export async function createWebRuntime(): Promise<RuntimeModule> {
  // Imports estáticos apenas de código próprio — nenhum pacote Tauri
  const { EnvelopeBudgetDatabase } = await import('../infra/database')
  const {
    DexieBalanceSourceRepository,
    DexieBackupRepository,
    DexieExpenseEnvelopeRepository,
    DexieIncomeCategoryRepository,
    DexiePurgeRepository,
    DexieTransactionRepository,
    DexieToolboxNoteRepository,
  } = await import('../infra/dexie-repositories')
  const { BalanceSourcesService } = await import(
    '../application/balance-sources-service'
  )
  const { PlanService } = await import('../application/plan-service')
  const { DashboardService } = await import('../application/dashboard-service')
  const { MovementsService } = await import('../application/movements-service')
  const { DeletionService } = await import('../application/deletion-service')
  const { BackupService } = await import('../application/backup-service')
  const { ToolboxNotesService } = await import(
    '../application/toolbox-notes-service'
  )
  const { BrowserBackupFileAdapter } = await import(
    './adapters/browser-backup-file-adapter'
  )
  const { BrowserRuntimeInfoAdapter } = await import(
    './adapters/browser-runtime-info-adapter'
  )

  const database = new EnvelopeBudgetDatabase()

  const sourceRepository = new DexieBalanceSourceRepository(database)
  const incomeCategoryRepository = new DexieIncomeCategoryRepository(database)
  const expenseEnvelopeRepository = new DexieExpenseEnvelopeRepository(database)
  const transactionRepository = new DexieTransactionRepository(database)

  const balanceSourcesService = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
  )

  const planService = new PlanService(
    incomeCategoryRepository,
    expenseEnvelopeRepository,
    transactionRepository,
  )

  const dashboardService = new DashboardService(
    balanceSourcesService,
    planService,
  )

  const backupService = new BackupService(new DexieBackupRepository(database))

  const movementsService = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeCategoryRepository,
    expenseEnvelopeRepository,
  )

  const deletionService = new DeletionService(
    sourceRepository,
    incomeCategoryRepository,
    expenseEnvelopeRepository,
    transactionRepository,
    new DexiePurgeRepository(database),
  )

  const toolboxNotesService = new ToolboxNotesService(
    new DexieToolboxNoteRepository(database),
  )

  return {
    services: {
      backupService,
      planService,
      dashboardService,
      movementsService,
      deletionService,
      balanceSourcesService,
      toolboxNotesService,
    },
    ports: {
      backupFile: new BrowserBackupFileAdapter(),
      runtimeInfo: new BrowserRuntimeInfoAdapter(),
    },
  }
}

/**
 * Cria o módulo de runtime para Tauri (desktop).
 * Import dinâmico de @tauri-apps/* APENAS aqui — build web não carrega este módulo.
 */
export async function createTauriRuntime(): Promise<RuntimeModule> {
  // Imports estáticos apenas de código próprio
  const { EnvelopeBudgetDatabase } = await import('../infra/database')
  const {
    DexieBalanceSourceRepository,
    DexieBackupRepository,
    DexieExpenseEnvelopeRepository,
    DexieIncomeCategoryRepository,
    DexiePurgeRepository,
    DexieTransactionRepository,
    DexieToolboxNoteRepository,
  } = await import('../infra/dexie-repositories')
  const { BalanceSourcesService } = await import(
    '../application/balance-sources-service'
  )
  const { PlanService } = await import('../application/plan-service')
  const { DashboardService } = await import('../application/dashboard-service')
  const { MovementsService } = await import('../application/movements-service')
  const { DeletionService } = await import('../application/deletion-service')
  const { BackupService } = await import('../application/backup-service')
  const { ToolboxNotesService } = await import(
    '../application/toolbox-notes-service'
  )

  // Imports dinâmicos dos adaptadores Tauri (só existem neste módulo)
  const { TauriBackupFileAdapter } = await import(
    './adapters/tauri-backup-file-adapter'
  )
  const { TauriRuntimeInfoAdapter } = await import(
    './adapters/tauri-runtime-info-adapter'
  )

  const database = new EnvelopeBudgetDatabase()

  const sourceRepository = new DexieBalanceSourceRepository(database)
  const incomeCategoryRepository = new DexieIncomeCategoryRepository(database)
  const expenseEnvelopeRepository = new DexieExpenseEnvelopeRepository(database)
  const transactionRepository = new DexieTransactionRepository(database)

  const balanceSourcesService = new BalanceSourcesService(
    sourceRepository,
    transactionRepository,
  )

  const planService = new PlanService(
    incomeCategoryRepository,
    expenseEnvelopeRepository,
    transactionRepository,
  )

  const dashboardService = new DashboardService(
    balanceSourcesService,
    planService,
  )

  const backupService = new BackupService(new DexieBackupRepository(database))

  const movementsService = new MovementsService(
    transactionRepository,
    sourceRepository,
    incomeCategoryRepository,
    expenseEnvelopeRepository,
  )

  const deletionService = new DeletionService(
    sourceRepository,
    incomeCategoryRepository,
    expenseEnvelopeRepository,
    transactionRepository,
    new DexiePurgeRepository(database),
  )

  const toolboxNotesService = new ToolboxNotesService(
    new DexieToolboxNoteRepository(database),
  )

  return {
    services: {
      backupService,
      planService,
      dashboardService,
      movementsService,
      deletionService,
      balanceSourcesService,
      toolboxNotesService,
    },
    ports: {
      backupFile: new TauriBackupFileAdapter(),
      runtimeInfo: new TauriRuntimeInfoAdapter(),
    },
  }
}

/**
 * Função única de bootstrap: detecta runtime e cria o módulo apropriado.
 * Chamada uma única vez no `main.tsx`.
 */
export async function createRuntimeModule(): Promise<RuntimeModule> {
  const isTauri = await detectTauriRuntime()
  if (isTauri) {
    return createTauriRuntime()
  }
  return createWebRuntime()
}
