import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import { InfoHint } from './InfoHint'
import { MovementHistory } from './MovementHistory'
import { MovementIntake } from './MovementIntake'
import { PencilLine, ReceiptText } from './SectionIcons'
import {
  SectionNavigator,
  type SectionNavigatorHandle,
  type SectionNavigatorItem,
} from './SectionNavigator'
import { SectionWithArrows } from './SectionWithArrows'
import {
  SECTION_PAGE_CLASS,
  SECTION_PAGE_CLASS_SHORT,
} from './sectionNavigation'
import { useFocusAnchor } from './useFocusAnchor'
import { useFocusedSectionId } from './useFocusIsolation'
import { useFocusMode } from './focusMode'
import { useSectionPage } from './useSectionPage'
import { useViewportProfile } from './useViewportProfile'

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
  const { isShort } = useViewportProfile()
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
  const { focusMode } = useFocusMode()

  const { pageRef, trailingStyleFor, trailingBlockStyleFor } = useSectionPage({
    sections: navigatorSections,
    focusedSectionId,
  })
  useFocusAnchor({
    focusedSectionId,
    firstSectionId: sectionIds[0] ?? null,
  })

  // Transição de fade entre seções (T3): estados espelhados do
  // SectionNavigator para aplicar opacidade nos Disclosures durante a troca.
  const [fadePhase, setFadePhase] = useState<'idle' | 'out' | 'in'>('idle')
  const [exitingSectionId, setExitingSectionId] = useState<string | null>(null)
  const [enteringSectionId, setEnteringSectionId] = useState<string | null>(
    null,
  )
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    navigatorSections[0]?.id ?? null,
  )
  const sectionNavigatorRef = useRef<SectionNavigatorHandle>(null)

  const handleFadeChange = useCallback(
    ({
      phase,
      exitingSectionId: exiting,
      enteringSectionId: entering,
    }: {
      phase: 'idle' | 'out' | 'in'
      exitingSectionId: string | null
      enteringSectionId: string | null
    }) => {
      // O fade entre seções só ocorre no Modo foco; em modo normal o
      // SectionNavigator não notifica fases e nada fica opaco.
      if (!focusMode) return
      setFadePhase(phase)
      setExitingSectionId(exiting)
      setEnteringSectionId(entering)
    },
    [focusMode],
  )

  const handleActiveChange = useCallback((activeId: string | null) => {
    setActiveSectionId(activeId)
  }, [])

  const sectionFadeStyle = useCallback(
    (id: string): CSSProperties => {
      // Em modo normal não há fade: nada fica com opacidade 0.
      if (!focusMode) return {}
      if (fadePhase === 'out' && exitingSectionId === id) {
        return { opacity: 0 }
      }
      if (fadePhase === 'in' && enteringSectionId === id) {
        return { opacity: 0 }
      }
      return {}
    },
    [fadePhase, exitingSectionId, enteringSectionId, focusMode],
  )

  const handleArrowNavigate = useCallback((id: string) => {
    sectionNavigatorRef.current?.navigateToSection(id)
  }, [])

  return (
    <>
      <SectionNavigator
        sections={navigatorSections}
        ariaLabel="Seções de Movimentações"
        ref={sectionNavigatorRef}
        onFadeChange={handleFadeChange}
        onActiveChange={handleActiveChange}
      />
      <div
        ref={pageRef}
        className={isShort ? SECTION_PAGE_CLASS_SHORT : SECTION_PAGE_CLASS}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2
              className={`text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]${focusMode && isShort ? ' sr-only' : ''}`}
            >
              Movimentações
            </h2>
            {!(focusMode && isShort) && (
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
            )}
          </div>
        </div>

        <div className="space-y-10">
          <SectionWithArrows
            sectionId="movement-form"
            previous={undefined}
            next={navigatorSections[1]}
            isActive={activeSectionId === 'movement-form'}
            hidden={
              focusedSectionId !== null && focusedSectionId !== 'movement-form'
            }
            style={trailingBlockStyleFor('movement-form')}
            onNavigate={handleArrowNavigate}
          >
            <MovementIntake
              movementsService={service}
              sourcesService={sourcesService}
              planService={planService}
              onCreated={() => setHistoryVersion((version) => version + 1)}
              visuallyHidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'movement-form'
              }
              style={sectionFadeStyle('movement-form')}
            />
          </SectionWithArrows>

          <SectionWithArrows
            sectionId="extrato"
            previous={navigatorSections[0]}
            next={undefined}
            isActive={activeSectionId === 'extrato'}
            hidden={focusedSectionId !== null && focusedSectionId !== 'extrato'}
            style={trailingBlockStyleFor('extrato')}
            onNavigate={handleArrowNavigate}
          >
            <MovementHistory
              service={service}
              sourcesService={sourcesService}
              planService={planService}
              deletionService={deletionService}
              reloadKey={historyVersion}
              style={trailingStyleFor('extrato')}
              sectionStyle={sectionFadeStyle('extrato')}
              visuallyHidden={
                focusedSectionId !== null && focusedSectionId !== 'extrato'
              }
            />
          </SectionWithArrows>
        </div>
      </div>
    </>
  )
}
