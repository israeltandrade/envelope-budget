import { useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { InfoHint } from './InfoHint'
import { MovementHistory } from './MovementHistory'
import { MovementIntake } from './MovementIntake'

interface MovementsPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
}

/**
 * Registration and consultation of Movimentações on one screen: the intake
 * on top, the Extrato (filterable, paginated history) below. The page owns
 * just the reload handshake between the two.
 */
export function MovementsPage({
  service,
  sourcesService,
  planService,
  deletionService,
}: MovementsPageProps) {
  // The intake never reads the history; it only says "something changed".
  const [historyVersion, setHistoryVersion] = useState(0)

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Movimentações
          </h2>
          <InfoHint label="Sobre Movimentações">
            <p>
              Entrada credita uma Fonte. Saída debita. Transferência apenas move
              dinheiro entre Fontes.
            </p>
            <p>Não é preciso digitar sinal negativo.</p>
            <p>
              O Extrato abaixo reúne o histórico completo, com filtros,
              paginação e arquivadas.
            </p>
          </InfoHint>
        </div>
      </div>

      <MovementIntake
        movementsService={service}
        sourcesService={sourcesService}
        planService={planService}
        onCreated={() => setHistoryVersion((version) => version + 1)}
      />

      <MovementHistory
        service={service}
        sourcesService={sourcesService}
        planService={planService}
        deletionService={deletionService}
        reloadKey={historyVersion}
      />
    </div>
  )
}
