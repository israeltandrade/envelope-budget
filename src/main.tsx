import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { createRuntimeModule } from './runtime/runtime-detection'
import './index.css'
import { App } from './ui/App'

async function bootstrap() {
  const runtime = await createRuntimeModule()

  const rootElement = document.getElementById('root')
  if (rootElement === null) {
    throw new Error('Elemento #root não encontrado.')
  }

  createRoot(rootElement).render(
    <StrictMode>
      <App
        service={runtime.services.balanceSourcesService}
        movementsService={runtime.services.movementsService}
        planService={runtime.services.planService}
        dashboardService={runtime.services.dashboardService}
        deletionService={runtime.services.deletionService}
        backupService={runtime.services.backupService}
        resetService={runtime.services.resetService}
        toolboxNotesService={runtime.services.toolboxNotesService}
        backupFile={runtime.ports.backupFile}
        runtimeInfo={runtime.ports.runtimeInfo}
      />
    </StrictMode>,
  )
}

bootstrap()
