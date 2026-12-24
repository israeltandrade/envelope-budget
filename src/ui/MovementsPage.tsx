import { useMemo, useRef, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { useAppHeaderContext } from './appHeader'
import { InfoHint } from './InfoHint'
import { MovementHistory } from './MovementHistory'
import { MovementIntake } from './MovementIntake'
import { PencilLine, ReceiptText } from './SectionIcons'
import { SectionNavigator, type SectionNavigatorItem } from './SectionNavigator'
import {
  SECTION_ANCHOR_OFFSET_PX,
  SECTION_PAGE_CLASS,
} from './sectionNavigation'
import { useTrailingSectionSpace } from './useTrailingSectionSpace'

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
  const pageRef = useRef<HTMLDivElement>(null)
  const headerContext = useAppHeaderContext()
  const headerOffset = headerContext?.headerOffset ?? SECTION_ANCHOR_OFFSET_PX

  const navigatorSections = useMemo<SectionNavigatorItem[]>(
    () => [
      {
        id: 'movement-form',
        label: 'Registrar movimentação',
        icon: PencilLine,
      },
      { id: 'extrato', label: 'Extrato', icon: ReceiptText },
    ],
    [],
  )
  const lastSectionId = navigatorSections.at(-1)?.id ?? null
  const trailingSpace = useTrailingSectionSpace(
    pageRef,
    lastSectionId,
    headerOffset,
  )
  const trailingStyle =
    lastSectionId !== null && trailingSpace > 0
      ? { marginBottom: `${trailingSpace}px` }
      : undefined

  return (
    <>
      <SectionNavigator
        sections={navigatorSections}
        ariaLabel="Seções de Movimentações"
      />
      <div ref={pageRef} className={SECTION_PAGE_CLASS}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Movimentações
            </h2>
            <InfoHint label="Sobre Movimentações">
              <p>
                Fontes de saldo: Onde o dinheiro fica guardado no dia a dia
                (ex.: conta bancária, carteira).
              </p>
              <p>
                Saldo mínimo: Referência de segurança para acompanhar quando uma
                fonte se aproxima do limite.
              </p>
              <p>
                Receitas: Entradas previstas que ajudam a planejar o mês (ex.:
                salário).
              </p>
              <p>
                Envelopes: Limites de gasto definidos por categoria para
                orientar o consumo.
              </p>
              <p>
                Valor previsto: Meta de planejamento do envelope, não um saldo
                separado.
              </p>
              <p>
                Itens arquivados: Mantêm o histórico sem poluir o uso atual e
                podem ser restaurados quando necessário.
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
          style={trailingStyle}
        />
      </div>
    </>
  )
}
