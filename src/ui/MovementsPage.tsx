import { useMemo, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { InfoHint } from './InfoHint'
import { MovementHistory } from './MovementHistory'
import { MovementIntake } from './MovementIntake'
import { PencilLine, ReceiptText } from './SectionIcons'
import { SectionNavigator, type SectionNavigatorItem } from './SectionNavigator'
import { SECTION_PAGE_CLASS } from './sectionNavigation'
import { useSectionPage } from './useSectionPage'
import { useFocusedSectionId } from './useFocusIsolation'
import { useFocusScrollLock } from './useFocusScrollLock'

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

  const navigatorSections = useMemo<SectionNavigatorItem[]>(
    () => [
      {
        id: 'movement-form',
        label: 'Nova movimentação',
        icon: PencilLine,
      },
      { id: 'extrato', label: 'Extrato', icon: ReceiptText },
    ],
    [],
  )

  const sectionIds = useMemo(
    () => navigatorSections.map((section) => section.id),
    [navigatorSections],
  )
  // Isolamento do Modo foco (T2): apenas a seção focada fica visível como
  // conteúdo principal; as demais permanecem no DOM, ocultas sem
  // `display:none`. Sem provider de Modo foco, `focusedSectionId` é null.
  const focusedSectionId = useFocusedSectionId(sectionIds)

  const { pageRef, trailingStyleFor } = useSectionPage({
    sections: navigatorSections,
  })
  useFocusScrollLock({ pageRef, focusedSectionId })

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
                Nova movimentação: registre uma entrada, uma saída ou uma
                transferência de saldo entre as fontes.
              </p>
              <p>
                Tipos: ENTRADA realiza a receita prevista, SAÍDA consome o
                envelope e TRANSFERÊNCIA move o saldo entre as fontes.
              </p>
              <p>
                Extrato: histórico consultável das movimentações, com filtros
                por período, tipo, fonte, categoria/envelope e faixa de valor.
              </p>
            </InfoHint>
          </div>
        </div>

        <div className="space-y-10">
          <MovementIntake
            movementsService={service}
            sourcesService={sourcesService}
            planService={planService}
            onCreated={() => setHistoryVersion((version) => version + 1)}
            visuallyHidden={
              focusedSectionId !== null && focusedSectionId !== 'movement-form'
            }
          />

          <MovementHistory
            service={service}
            sourcesService={sourcesService}
            planService={planService}
            deletionService={deletionService}
            reloadKey={historyVersion}
            style={trailingStyleFor('extrato')}
            visuallyHidden={
              focusedSectionId !== null && focusedSectionId !== 'extrato'
            }
          />
        </div>
      </div>
    </>
  )
}
