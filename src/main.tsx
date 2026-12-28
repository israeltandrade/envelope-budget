import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BackupService } from './application/backup-service'
import { DashboardService } from './application/dashboard-service'
import { DeletionService } from './application/deletion-service'
import { MovementsService } from './application/movements-service'
import { PlanService } from './application/plan-service'
import { BalanceSourcesService } from './application/balance-sources-service'
import { EnvelopeBudgetDatabase } from './infra/database'
import { ToolboxNotesService } from './application/toolbox-notes-service'
import {
  DexieBalanceSourceRepository,
  DexieBackupRepository,
  DexieExpenseEnvelopeRepository,
  DexieIncomeCategoryRepository,
  DexiePurgeRepository,
  DexieTransactionRepository,
  DexieToolboxNoteRepository,
} from './infra/dexie-repositories'
import './index.css'
import { App } from './ui/App'

const database = new EnvelopeBudgetDatabase()

const sourceRepository = new DexieBalanceSourceRepository(database)
const incomeCategoryRepository = new DexieIncomeCategoryRepository(database)
const expenseEnvelopeRepository = new DexieExpenseEnvelopeRepository(database)
const transactionRepository = new DexieTransactionRepository(database)

const service = new BalanceSourcesService(
  sourceRepository,
  transactionRepository,
)

const planService = new PlanService(
  incomeCategoryRepository,
  expenseEnvelopeRepository,
  transactionRepository,
)

const dashboardService = new DashboardService(service, planService)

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

const rootElement = document.getElementById('root')
if (rootElement === null) {
  throw new Error('Elemento #root não encontrado.')
}

createRoot(rootElement).render(
  <StrictMode>
    <App
      service={service}
      movementsService={movementsService}
      planService={planService}
      dashboardService={dashboardService}
      deletionService={deletionService}
      backupService={backupService}
      toolboxNotesService={toolboxNotesService}
    />
  </StrictMode>,
)
