import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type {
  PlanService,
  PlannedAmountInput,
} from '../application/plan-service'
import type { IncomeLine, EnvelopeLine } from '../core/plan'
import type { BalanceSourceSummary } from '../core/balance'
import type { PlannedItem } from '../domain/plan'
import type { BalanceSource } from '../domain/balance-source'
import { ArchivedItemsTable } from './ArchivedItemsTable'
import { BalanceSourceDialog } from './BalanceSourceDialog'
import { BalanceSourcesTable } from './BalanceSourcesTable'
import { Disclosure } from './Disclosure'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { PlanItemDialog } from './PlanItemDialog'
import { PlanItemsTable, type PlanTableRow } from './PlanItemsTable'
import { Archive, CircleDollarSign, Mail, Wallet } from './SectionIcons'
import { SelectionBar } from './SelectionBar'
import { ConfirmBatchArchiveDialog } from './ConfirmBatchArchiveDialog'
import {
  SectionNavigator,
  type SectionNavigatorHandle,
  type SectionNavigatorItem,
} from './SectionNavigator'
import {
  SECTION_PAGE_CLASS,
  SECTION_PAGE_CLASS_SHORT,
} from './sectionNavigation'
import { useBalanceSources } from './useBalanceSources'
import { useBatchCascadeDelete } from './useBatchCascadeDelete'
import { useCascadeDelete } from './useCascadeDelete'
import { useConfirmAction } from './useConfirmAction'
import { useEntityList } from './useEntityList'
import { useFocusAnchor } from './useFocusAnchor'
import { useFocusedSectionId } from './useFocusIsolation'
import { useFocusMode } from './focusMode'
import { SectionWithArrows } from './SectionWithArrows'
import { useSectionPage } from './useSectionPage'
import { useViewportProfile } from './useViewportProfile'
import { useRowSelection } from './useRowSelection'
import type { ArchiveItemRow } from './ArchivedItemsTable'
import type { ReferenceKind } from './referenceKind'

interface PlanPageProps {
  service: PlanService
  sourcesService: BalanceSourcesService
  deletionService: DeletionService
}

type ItemKind = 'income' | 'envelope'

type DialogState =
  | { kind: 'income'; mode: 'create' }
  | { kind: 'income'; mode: 'edit'; item: PlannedItem }
  | { kind: 'envelope'; mode: 'create' }
  | { kind: 'envelope'; mode: 'edit'; item: PlannedItem }
  | null

function incomeRows(lines: readonly IncomeLine[]): PlanTableRow[] {
  return lines.map(({ item, share, realized, occasions, realizedShare }) => ({
    item,
    share,
    realized,
    occasions,
    realizedShare,
  }))
}

function envelopeRows(lines: readonly EnvelopeLine[]): PlanTableRow[] {
  return lines.map(
    ({
      item,
      share,
      spent,
      occasions,
      remaining,
      consumedShare,
      overBudget,
    }) => ({
      item,
      share,
      realized: spent,
      occasions,
      remaining,
      consumedShare,
      overBudget,
    }),
  )
}

export function PlanPage({
  service,
  sourcesService,
  deletionService,
}: PlanPageProps) {
  const { isShort } = useViewportProfile()
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)

  const {
    data: summary,
    isLoading,
    loadError,
    refetch,
  } = useEntityList(() => service.getPlan(), [service])
  const sources = useBalanceSources(sourcesService, deletionService)
  const refetchSources = sources.refetch
  const deletion = useCascadeDelete(deletionService, (target) => {
    // An archived item being edited can vanish under the editor's feet.
    if (dialog?.mode === 'edit' && dialog.item.id === target.id) {
      setDialog(null)
    }
    refetch()
  })

  const batchDeletion = useBatchCascadeDelete(deletionService, () => {
    refetch()
    refetchSources()
  })

  const archiveIncomeConfirm = useConfirmAction<PlannedItem>(async (item) => {
    await service.archiveIncomeCategory(item.id)
    setActionError(null)
    if (dialog?.mode === 'edit' && dialog.item.id === item.id) {
      setDialog(null)
    }
    refetch()
  })

  const archiveEnvelopeConfirm = useConfirmAction<PlannedItem>(async (item) => {
    await service.archiveEnvelope(item.id)
    setActionError(null)
    if (dialog?.mode === 'edit' && dialog.item.id === item.id) {
      setDialog(null)
    }
    refetch()
  })

  // Chaves de reset da seleção por seção: incrementadas após ação em lote
  // concluída para limpar determinística o estado de seleção (ticket #128).
  const [sourcesResetKey, setSourcesResetKey] = useState(0)
  const [incomeResetKey, setIncomeResetKey] = useState(0)
  const [envelopeResetKey, setEnvelopeResetKey] = useState(0)
  const [archivedResetKey, setArchivedResetKey] = useState(0)

  // Estado do diálogo de confirmação de arquivamento em lote nas seções ativas.
  const [batchArchivePending, setBatchArchivePending] = useState<{
    section: 'fontes' | 'income' | 'envelope'
    items: { id: string; name: string }[]
  } | null>(null)
  const [batchArchiveConfirming, setBatchArchiveConfirming] = useState(false)

  const createByKind: Record<
    ItemKind,
    (input: PlannedAmountInput) => Promise<PlannedItem>
  > = {
    income: (input) => service.createIncomeCategory(input),
    envelope: (input) => service.createEnvelope(input),
  }

  const updateByKind: Record<
    ItemKind,
    (id: string, input: PlannedAmountInput) => Promise<PlannedItem>
  > = {
    income: (id, input) => service.updateIncomeCategory(id, input),
    envelope: (id, input) => service.updateEnvelope(id, input),
  }

  const unarchiveByKind: Record<
    ItemKind,
    (id: string) => Promise<PlannedItem>
  > = {
    income: (id) => service.unarchiveIncomeCategory(id),
    envelope: (id) => service.unarchiveEnvelope(id),
  }

  async function handleCreate(kind: ItemKind, input: PlannedAmountInput) {
    await createByKind[kind](input)
    setActionError(null)
    setDialog(null)
    refetch()
  }

  async function handleSave(
    kind: ItemKind,
    id: string,
    input: PlannedAmountInput,
  ) {
    await updateByKind[kind](id, input)
    setActionError(null)
    setDialog(null)
    refetch()
  }

  function handleArchive(kind: ItemKind, item: PlannedItem) {
    if (kind === 'income') {
      archiveIncomeConfirm.confirm(
        item,
        'O item sai do plano do período, mas o histórico é preservado.',
      )
    } else {
      archiveEnvelopeConfirm.confirm(
        item,
        'O item sai do plano do período, mas o histórico é preservado.',
      )
    }
  }

  /** Abre o diálogo de confirmação de arquivamento em lote para uma seção ativa. */
  function openBatchArchive(
    section: 'fontes' | 'income' | 'envelope',
    items: { id: string; name: string }[],
  ) {
    setBatchArchivePending({ section, items })
    setActionError(null)
  }

  /** Executa o arquivamento em lote solicitado, tratando erro parcial e resetando a seleção. */
  async function executeBatchArchive() {
    const pending = batchArchivePending
    if (pending === null) return
    setBatchArchiveConfirming(true)

    const errors: string[] = []
    for (const item of pending.items) {
      try {
        if (pending.section === 'fontes') {
          await sourcesService.archive(item.id)
        } else if (pending.section === 'income') {
          await service.archiveIncomeCategory(item.id)
        } else {
          await service.archiveEnvelope(item.id)
        }
      } catch (error) {
        errors.push(errorMessage(error))
      }
    }
    setBatchArchivePending(null)
    setBatchArchiveConfirming(false)

    // Reset determinístico da seleção da seção após a ação concluir.
    if (pending.section === 'fontes') setSourcesResetKey((k) => k + 1)
    else if (pending.section === 'income') setIncomeResetKey((k) => k + 1)
    else setEnvelopeResetKey((k) => k + 1)

    if (errors.length > 0) {
      setActionError(`Alguns itens não foram arquivados: ${errors.join('; ')}`)
    } else {
      setActionError(null)
    }
    if (pending.section === 'fontes') refetchSources()
    refetch()
  }

  /** Desarquiva um item planejado; retorna a mensagem de erro ou null. */
  async function unarchivePlannedItem(
    kind: ItemKind,
    item: PlannedItem,
  ): Promise<string | null> {
    try {
      await unarchiveByKind[kind](item.id)
      return null
    } catch (error) {
      return errorMessage(error)
    }
  }

  async function handleUnarchive(kind: ItemKind, item: PlannedItem) {
    const error = await unarchivePlannedItem(kind, item)
    setActionError(error)
    if (error === null) refetch()
  }

  /**
   * Desarquiva sequencialmente os itens selecionados de Itens arquivados,
   * reutilizando os handlers de cada tipo. Falhas parciais são reportadas
   * juntas no banner e a seleção é limpa via `selectionResetKey`.
   */
  async function handleBatchUnarchiveSelected(rows: readonly ArchiveItemRow[]) {
    const errors: string[] = []
    for (const row of rows) {
      if (row.kind === 'FNT') {
        const summary = sources.archivedSources.find(
          ({ source }) => source.id === row.id,
        )
        if (summary === undefined) continue
        const error = await sources.handleUnarchive(summary.source)
        if (error !== null) errors.push(error)
      } else if (row.kind === 'REC') {
        const item = archivedIncome.find(
          (line) => line.item.id === row.id,
        )?.item
        if (item === undefined) continue
        const error = await unarchivePlannedItem('income', item)
        if (error !== null) errors.push(error)
      } else {
        const item = archivedEnvelopes.find(
          (line) => line.item.id === row.id,
        )?.item
        if (item === undefined) continue
        const error = await unarchivePlannedItem('envelope', item)
        if (error !== null) errors.push(error)
      }
    }

    setArchivedResetKey((k) => k + 1)
    if (errors.length > 0) {
      setActionError(
        `Alguns itens não foram desarquivados: ${errors.join('; ')}`,
      )
    } else {
      setActionError(null)
    }
    refetchSources()
    refetch()
  }

  async function handleRequestDelete(kind: ItemKind, item: PlannedItem) {
    try {
      await deletion.requestDelete({
        kind: kind === 'income' ? 'incomeCategory' : 'expenseEnvelope',
        id: item.id,
      })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  const activeIncome = incomeRows(
    summary?.incomeCategories.filter(({ item }) => !item.isArchived) ?? [],
  )
  const archivedIncome =
    summary?.incomeCategories.filter(({ item }) => item.isArchived) ?? []
  const activeEnvelopes = envelopeRows(
    summary?.envelopes.filter(({ item }) => !item.isArchived) ?? [],
  )
  const archivedEnvelopes =
    summary?.envelopes.filter(({ item }) => item.isArchived) ?? []

  // Seleções para as tabelas de Receitas e Envelopes
  const incomeSelection = useRowSelection<PlanTableRow>({
    rows: activeIncome,
    pageRows: activeIncome,
    getId: (row) => row.item.id,
    selectionResetKey: incomeResetKey,
  })
  const envelopeSelection = useRowSelection<PlanTableRow>({
    rows: activeEnvelopes,
    pageRows: activeEnvelopes,
    getId: (row) => row.item.id,
    selectionResetKey: envelopeResetKey,
  })

  // Seleção para a tabela de Fontes de saldo.
  const sourceSelection = useRowSelection<BalanceSourceSummary>({
    rows: sources.activeSources,
    pageRows: sources.activeSources,
    getId: (row) => row.source.id,
    selectionResetKey: sourcesResetKey,
  })

  // O checkbox de cabeçalho de cada tabela delega o toggle das linhas da
  // página atual ao hook da seção, que zera a âncora do Shift+Click.
  function toggleIncomePageSelection(pageIds: readonly string[]) {
    incomeSelection.togglePageSelection(pageIds)
  }
  function toggleEnvelopePageSelection(pageIds: readonly string[]) {
    envelopeSelection.togglePageSelection(pageIds)
  }
  function handleToggleBalanceSourcesPage(pageIds: readonly string[]) {
    sourceSelection.togglePageSelection(pageIds)
  }

  // Callbacks estáveis para a ação em massa de cada seção (evita chaves
  // aninhadas no JSX).
  function handleBatchArchiveSources() {
    openBatchArchive(
      'fontes',
      Array.from(sourceSelection.selectedIds).map((id) => {
        const summary = sources.activeSources.find((s) => s.source.id === id)
        return { id, name: summary?.source.name ?? '' }
      }),
    )
  }
  function handleBatchArchiveIncome() {
    openBatchArchive(
      'income',
      Array.from(incomeSelection.selectedIds).map((id) => {
        const row = activeIncome.find((r) => r.item.id === id)
        return { id, name: row?.item.name ?? '' }
      }),
    )
  }
  function handleBatchArchiveEnvelope() {
    openBatchArchive(
      'envelope',
      Array.from(envelopeSelection.selectedIds).map((id) => {
        const row = activeEnvelopes.find((r) => r.item.id === id)
        return { id, name: row?.item.name ?? '' }
      }),
    )
  }

  // Build the unified list of archived items for the single "Itens arquivados" table.
  function buildArchivedRows(): ArchiveItemRow[] {
    const rows: ArchiveItemRow[] = []

    // Fontes - movementCount already calculated in BalanceSourceSummary.
    for (const sourceSummary of sources.archivedSources) {
      rows.push({
        kind: 'FNT' as ReferenceKind,
        id: sourceSummary.source.id,
        name: sourceSummary.source.name,
        movementCount: sourceSummary.movementCount,
        onUnarchive: () => void sources.handleUnarchive(sourceSummary.source),
        onDelete: () =>
          void sources.handleRequestDelete(
            sourceSummary.source as BalanceSource,
          ),
      })
    }

    // Receitas - occasions from the plan summary's archived ones.
    for (const line of archivedIncome) {
      rows.push({
        kind: 'REC' as ReferenceKind,
        id: line.item.id,
        name: line.item.name,
        movementCount: line.movementCount,
        onUnarchive: () => void handleUnarchive('income', line.item),
        onDelete: () => void handleRequestDelete('income', line.item),
      })
    }

    // Envelopes - occasions from the plan summary's archived ones.
    for (const line of archivedEnvelopes) {
      rows.push({
        kind: 'ENV' as ReferenceKind,
        id: line.item.id,
        name: line.item.name,
        movementCount: line.movementCount,
        onUnarchive: () => void handleUnarchive('envelope', line.item),
        onDelete: () => void handleRequestDelete('envelope', line.item),
      })
    }

    return rows
  }

  const archivedTotal =
    sources.archivedSources.length +
    archivedIncome.length +
    archivedEnvelopes.length

  const hasArchivedItems = archivedTotal > 0
  const navigatorSections = useMemo<SectionNavigatorItem[]>(() => {
    const sections: SectionNavigatorItem[] = [
      { id: 'balance-sources-list', label: 'Fontes de saldo', icon: Wallet },
      { id: 'income-list', label: 'Receitas', icon: CircleDollarSign },
      { id: 'envelope-list', label: 'Envelopes', icon: Mail },
    ]
    if (hasArchivedItems) {
      sections.push({
        id: 'archived-items',
        label: 'Itens arquivados',
        icon: Archive,
      })
    }
    return sections
  }, [hasArchivedItems])

  const sectionIds = useMemo(
    () => navigatorSections.map((section) => section.id),
    [navigatorSections],
  )
  // Isolamento do Modo foco (T2): apenas a seção focada fica visível como
  // conteúdo principal; as demais permanecem no DOM, ocultas sem
  // `display:none`. Sem provider de Modo foco, `focusedSectionId` é null.
  const focusedSectionId = useFocusedSectionId(sectionIds)
  const { focusMode } = useFocusMode()

  // Transição de fade entre seções (T3): estados espelhados do SectionNavigator
  // para aplicar opacidade nos Disclosures durante a troca.
  const [fadePhase, setFadePhase] = useState<'idle' | 'out' | 'in'>('idle')
  const [exitingSectionId, setExitingSectionId] = useState<string | null>(null)
  const [enteringSectionId, setEnteringSectionId] = useState<string | null>(
    null,
  )
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    navigatorSections[0]?.id ?? null,
  )
  const sectionFadeRef = useRef<SectionNavigatorHandle>(null)

  const { pageRef, trailingStyleFor, trailingBlockStyleFor } = useSectionPage({
    sections: navigatorSections,
    focusedSectionId,
  })
  useFocusAnchor({
    focusedSectionId,
    firstSectionId: sectionIds[0] ?? null,
  })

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

  /**
   * Opacidade da seção durante a transição de fade (T3):
   * - fase `out`: a seção que sai fica opaca 0 (fade out ~150ms).
   * - fase `in`: a seção que entra começa opaca 0 e volta a 1 no `idle`
   *   (fade in ~150ms, via CSS transition).
   * Sem movimento reduzido ou fora de transição: opacidade 1.
   */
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
    sectionFadeRef.current?.navigateToSection(id)
  }, [])

  return (
    <>
      <SectionNavigator
        sections={navigatorSections}
        ariaLabel="Seções de Fontes e planejamento"
        ref={sectionFadeRef}
        onFadeChange={handleFadeChange}
        onActiveChange={handleActiveChange}
      />
      <div
        ref={pageRef}
        className={isShort ? SECTION_PAGE_CLASS_SHORT : SECTION_PAGE_CLASS}
      >
        <div>
          <div className={`flex items-center gap-2 ${isShort ? 'pt-2' : ''}`}>
            <h2
              className={`text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]${focusMode && isShort ? ' sr-only' : ''}`}
            >
              Fontes e planejamento
            </h2>
            {!(focusMode && isShort) && (
              <InfoHint label="Sobre Fontes e planejamento">
                <p>
                  Fontes de saldo: Onde o dinheiro fica guardado no dia a dia
                  (ex.: conta bancária, carteira).
                </p>
                <p>
                  Saldo mínimo: Referência de segurança para acompanhar quando
                  uma fonte se aproxima do limite.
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
            )}
          </div>
        </div>

        {actionError !== null && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {actionError}
          </p>
        )}

        {sources.actionError !== null && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {sources.actionError}
          </p>
        )}

        {isLoading && summary === null ? (
          <p className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
            Carregando…
          </p>
        ) : loadError !== null ? (
          <p
            role="alert"
            className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-5 py-8 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {loadError}
          </p>
        ) : null}

        <div className="space-y-10">
          <SectionWithArrows
            sectionId="balance-sources-list"
            previous={undefined}
            next={navigatorSections[1]}
            isActive={activeSectionId === 'balance-sources-list'}
            hidden={
              focusedSectionId !== null &&
              focusedSectionId !== 'balance-sources-list'
            }
            style={trailingBlockStyleFor('balance-sources-list')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="balance-sources-list"
              title="Fontes de saldo"
              hint="Saldos atuais e distância até o saldo mínimo."
              visuallyHidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'balance-sources-list'
              }
              style={{
                ...trailingStyleFor('balance-sources-list'),
                ...sectionFadeStyle('balance-sources-list'),
              }}
              action={
                <button
                  type="button"
                  onClick={sources.openCreate}
                  className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] shrink-0 min-w-[140px]"
                >
                  Nova fonte
                </button>
              }
            >
              {sources.isLoading ? (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
                  Carregando…
                </p>
              ) : sources.loadError !== null ? (
                <p
                  role="alert"
                  className="px-5 py-8 text-sm text-rose-700 dark:text-[#FB7185]"
                >
                  {sources.loadError}
                </p>
              ) : sources.activeSources.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
                  Nenhuma Fonte de Saldo ativa. Use <strong>Nova fonte</strong>{' '}
                  para adicionar a primeira.
                </p>
              ) : (
                <>
                  {sourceSelection.selectedCount > 0 && (
                    <SelectionBar
                      selectedCount={sourceSelection.selectedCount}
                      actionLabel="Arquivar selecionados"
                      onAction={handleBatchArchiveSources}
                      onClear={sourceSelection.clearSelection}
                    />
                  )}
                  <BalanceSourcesTable
                    summaries={sources.activeSources}
                    onEdit={sources.openEdit}
                    onArchive={(source) => void sources.handleArchive(source)}
                    selectedIds={sourceSelection.selectedIds}
                    onToggleSelection={sourceSelection.toggleSelection}
                    onTogglePageSelection={handleToggleBalanceSourcesPage}
                  />
                </>
              )}
            </Disclosure>
          </SectionWithArrows>

          <SectionWithArrows
            sectionId="income-list"
            previous={navigatorSections[0]}
            next={navigatorSections[2]}
            isActive={activeSectionId === 'income-list'}
            hidden={
              focusedSectionId !== null && focusedSectionId !== 'income-list'
            }
            style={trailingBlockStyleFor('income-list')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="income-list"
              title="Receitas"
              hint="Realizado, participação e avanço sobre o previsto."
              visuallyHidden={
                focusedSectionId !== null && focusedSectionId !== 'income-list'
              }
              style={{
                ...trailingStyleFor('income-list'),
                ...sectionFadeStyle('income-list'),
              }}
              action={
                <button
                  type="button"
                  onClick={() => setDialog({ kind: 'income', mode: 'create' })}
                  className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] shrink-0 min-w-[140px]"
                >
                  Nova receita
                </button>
              }
            >
              {incomeSelection.selectedCount > 0 && (
                <SelectionBar
                  selectedCount={incomeSelection.selectedCount}
                  actionLabel="Arquivar selecionados"
                  onAction={handleBatchArchiveIncome}
                  onClear={incomeSelection.clearSelection}
                />
              )}
              <PlanItemsTable
                rows={activeIncome}
                variant="income"
                emptyMessage="Nenhuma Receita ativa. Adicione a primeira acima."
                selectedIds={incomeSelection.selectedIds}
                onToggleSelection={incomeSelection.toggleSelection}
                onTogglePageSelection={toggleIncomePageSelection}
                onEdit={(item) =>
                  setDialog({ kind: 'income', mode: 'edit', item })
                }
                onArchive={(item) => void handleArchive('income', item)}
              />
            </Disclosure>
          </SectionWithArrows>

          <SectionWithArrows
            sectionId="envelope-list"
            previous={navigatorSections[1]}
            next={navigatorSections[3]}
            isActive={activeSectionId === 'envelope-list'}
            hidden={
              focusedSectionId !== null && focusedSectionId !== 'envelope-list'
            }
            style={trailingBlockStyleFor('envelope-list')}
            onNavigate={handleArrowNavigate}
          >
            <Disclosure
              id="envelope-list"
              title="Envelopes"
              hint="Gasto, participação e consumo sobre o previsto."
              visuallyHidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'envelope-list'
              }
              style={{
                ...trailingStyleFor('envelope-list'),
                ...sectionFadeStyle('envelope-list'),
              }}
              action={
                <button
                  type="button"
                  onClick={() =>
                    setDialog({ kind: 'envelope', mode: 'create' })
                  }
                  className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] shrink-0 min-w-[140px]"
                >
                  Novo envelope
                </button>
              }
            >
              {envelopeSelection.selectedCount > 0 && (
                <SelectionBar
                  selectedCount={envelopeSelection.selectedCount}
                  actionLabel="Arquivar selecionados"
                  onAction={handleBatchArchiveEnvelope}
                  onClear={envelopeSelection.clearSelection}
                />
              )}
              <PlanItemsTable
                rows={activeEnvelopes}
                variant="envelope"
                emptyMessage="Nenhum Envelope ativo. Adicione o primeiro acima."
                selectedIds={envelopeSelection.selectedIds}
                onToggleSelection={envelopeSelection.toggleSelection}
                onTogglePageSelection={toggleEnvelopePageSelection}
                onEdit={(item) =>
                  setDialog({ kind: 'envelope', mode: 'edit', item })
                }
                onArchive={(item) => void handleArchive('envelope', item)}
              />
            </Disclosure>
          </SectionWithArrows>

          {archivedTotal > 0 && (
            <SectionWithArrows
              sectionId="archived-items"
              previous={navigatorSections[2]}
              next={undefined}
              isActive={activeSectionId === 'archived-items'}
              hidden={
                focusedSectionId !== null &&
                focusedSectionId !== 'archived-items'
              }
              style={trailingBlockStyleFor('archived-items')}
              onNavigate={handleArrowNavigate}
            >
              <Disclosure
                id="archived-items"
                title="Itens arquivados"
                count={archivedTotal}
                hint="Fora das listas ativas, com histórico preservado. Desarquive para voltar a usá-los."
                defaultOpen={false}
                visuallyHidden={
                  focusedSectionId !== null &&
                  focusedSectionId !== 'archived-items'
                }
                style={{
                  ...trailingStyleFor('archived-items'),
                  ...sectionFadeStyle('archived-items'),
                }}
              >
                <ArchivedItemsTable
                  rows={buildArchivedRows()}
                  emptyMessage="Nenhum item arquivado."
                  selectionResetKey={archivedResetKey}
                  onUnarchiveSelected={(rows) =>
                    void handleBatchUnarchiveSelected(rows)
                  }
                  onDeleteSelected={(targets) => {
                    batchDeletion
                      .requestDelete(targets)
                      .catch((error) => setActionError(errorMessage(error)))
                  }}
                />
              </Disclosure>
            </SectionWithArrows>
          )}
        </div>

        {sources.dialog !== null && (
          <BalanceSourceDialog
            source={
              sources.dialog.mode === 'edit' ? sources.dialog.source : undefined
            }
            onCancel={sources.closeDialog}
            onSubmit={sources.submitDialog}
          />
        )}

        {dialog !== null && (
          <PlanItemDialog
            kind={dialog.kind}
            item={dialog.mode === 'edit' ? dialog.item : undefined}
            onCancel={() => setDialog(null)}
            onSubmit={async (input) => {
              if (dialog.mode === 'create') {
                await handleCreate(dialog.kind, input)
              } else {
                await handleSave(dialog.kind, dialog.item.id, input)
              }
            }}
          />
        )}

        {sources.archiveConfirmDialog}
        {archiveIncomeConfirm.dialog}
        {archiveEnvelopeConfirm.dialog}

        {batchArchivePending !== null && (
          <ConfirmBatchArchiveDialog
            items={batchArchivePending.items}
            section={batchArchivePending.section}
            isConfirming={batchArchiveConfirming}
            error={null}
            onCancel={() => {
              setBatchArchivePending(null)
            }}
            onConfirm={() => void executeBatchArchive()}
          />
        )}

        {deletion.dialog}
        {sources.deletionDialog}
        {batchDeletion.dialog}
      </div>
    </>
  )
}
