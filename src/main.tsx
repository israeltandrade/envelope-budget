import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BalanceSourcesService } from './application/balance-sources-service'
import { PlanService } from './application/plan-service'
import { EnvelopeBudgetDatabase } from './infra/database'
import {
  DexieBalanceSourceRepository,
  DexieExpenseEnvelopeRepository,
  DexieIncomeCategoryRepository,
  DexieTransactionRepository,
} from './infra/dexie-repositories'
import './index.css'
import { App } from './ui/App'

const database = new EnvelopeBudgetDatabase()

const service = new BalanceSourcesService(
  new DexieBalanceSourceRepository(database),
  new DexieTransactionRepository(database),
)

const planService = new PlanService(
  new DexieIncomeCategoryRepository(database),
  new DexieExpenseEnvelopeRepository(database),
)

const rootElement = document.getElementById('root')
if (rootElement === null) {
  throw new Error('Elemento #root não encontrado.')
}

createRoot(rootElement).render(
  <StrictMode>
    <App service={service} planService={planService} />
  </StrictMode>,
)
