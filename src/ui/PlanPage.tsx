import { useMemo, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type {
  PlanService,
  PlannedAmountInput,
} from '../application/plan-service'
import type { IncomeLine, EnvelopeLine } from '../core/plan'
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
import { SectionNavigator, type SectionNavigatorItem } from './SectionNavigator'
import { SECTION_PAGE_CLASS } from './sectionNavigation'
import { useBalanceSources } from './useBalanceSources'
import { useBatchCascadeDelete } from './useBatchCascadeDelete'
import { useCascadeDelete } from './useCascadeDelete'
import { useConfirmAction } from './useConfirmAction'
import { useEntityList } from './useEntityList'
import { useSectionPage } from './useSectionPage'
import { useRowSelection, type UseRowSelectionResult } from './useRowSelection'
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
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)

  const {
    data: summary,
    isLoading,
    loadError,
    refetch,
  } = useEntityList(() => service.getPlan(), [service])
  const sources = useBalanceSources(sourcesService, deletionService)
  const deletion = useCascadeDelete(deletionService, (target) => {
    // An archived item being edited can vanish under the editor's feet.
    if (dialog?.mode === 'edit' && dialog.item.id === target.id) {
      setDialog(null)
    }
    refetch()
  })

  const batchDeletion = useBatchCascadeDelete(deletionService, () => refetch())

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

  async function handleUnarchive(kind: ItemKind, item: PlannedItem) {
    try {
      await unarchiveByKind[kind](item.id)
      setActionError(null)
      refetch()
    } catch (error) {
      setActionError(errorMessage(error))
    }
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
  })
  const envelopeSelection = useRowSelection<PlanTableRow>({
    rows: activeEnvelopes,
    pageRows: activeEnvelopes,
    getId: (row) => row.item.id,
  })

  // Helpers para toggle de página (selecionar/desmarcar todas as linhas da página)
  function toggleIncomePageSelection(pageIds: readonly string[]) {
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => incomeSelection.selectedIds.has(id))
    for (const id of pageIds) {
      if (allSelected === incomeSelection.selectedIds.has(id)) {
        incomeSelection.toggleSelection(id)
      }
    }
  }
  function toggleEnvelopePageSelection(pageIds: readonly string[]) {
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => envelopeSelection.selectedIds.has(id))
    for (const id of pageIds) {
      if (allSelected === envelopeSelection.selectedIds.has(id)) {
        envelopeSelection.toggleSelection(id)
      }
    }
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

  const { pageRef, trailingStyleFor } = useSectionPage({
    sections: navigatorSections,
  })

  return (
    <>
      <SectionNavigator
        sections={navigatorSections}
        ariaLabel="Seções de Fontes e planejamento"
      />
      <div ref={pageRef} className={SECTION_PAGE_CLASS}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Fontes e planejamento
            </h2>
            <InfoHint label="Sobre Fontes e planejamento">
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

        {actionError !== null && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {actionError}
          </p>
        )}

        {sources.actionError !== null && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {sources.actionError}
          </p>
        )}

        {isLoading && summary === null ? (
          <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-500">
            Carregando…
          </p>
        ) : loadError !== null ? (
          <p
            role="alert"
            className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-rose-700"
          >
            {loadError}
          </p>
        ) : null}

        <Disclosure
          id="balance-sources-list"
          title="Fontes de saldo"
          hint="Saldos atuais e distância até o saldo mínimo."
          style={trailingStyleFor('balance-sources-list')}
          action={
            <button
              type="button"
              onClick={sources.openCreate}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
            >
              Nova fonte
            </button>
          }
        >
          {sources.isLoading ? (
            <p className="px-5 py-8 text-sm text-slate-500">Carregando…</p>
          ) : sources.loadError !== null ? (
            <p role="alert" className="px-5 py-8 text-sm text-rose-700">
              {sources.loadError}
            </p>
          ) : sources.activeSources.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">
              Nenhuma Fonte de Saldo ativa. Use <strong>Nova fonte</strong> para
              adicionar a primeira.
            </p>
          ) : (
            <BalanceSourcesTable
              summaries={sources.activeSources}
              onEdit={sources.openEdit}
              onArchive={(source) => void sources.handleArchive(source)}
            />
          )}
        </Disclosure>

        <Disclosure
          id="income-list"
          title="Receitas"
          hint="Realizado, participação e avanço sobre o previsto."
          style={trailingStyleFor('income-list')}
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'income', mode: 'create' })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
            >
              Nova receita
            </button>
          }
        >
          <PlanItemsTable
            rows={activeIncome}
            variant="income"
            emptyMessage="Nenhuma Receita ativa. Adicione a primeira acima."
            selectedIds={incomeSelection.selectedIds}
            onToggleSelection={incomeSelection.toggleSelection}
            onTogglePageSelection={toggleIncomePageSelection}
            onEdit={(item) => setDialog({ kind: 'income', mode: 'edit', item })}
            onArchive={(item) => void handleArchive('income', item)}
          />
        </Disclosure>

        <Disclosure
          id="envelope-list"
          title="Envelopes"
          hint="Gasto, participação e consumo sobre o previsto."
          style={trailingStyleFor('envelope-list')}
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'envelope', mode: 'create' })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
            >
              Novo envelope
            </button>
          }
        >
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

        {archivedTotal > 0 && (
          <Disclosure
            id="archived-items"
            title="Itens arquivados"
            count={archivedTotal}
            hint="Fora das listas ativas, com histórico preservado. Desarquive para voltar a usá-los."
            defaultOpen={false}
            style={trailingStyleFor('archived-items')}
          >
            <ArchivedItemsTable
              rows={buildArchivedRows()}
              emptyMessage="Nenhum item arquivado."
              onDeleteSelected={(targets) => {
                batchDeletion
                  .requestDelete(targets)
                  .catch((error) => setActionError(errorMessage(error)))
              }}
            />
          </Disclosure>
        )}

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

        {deletion.dialog}
        {sources.deletionDialog}
        {batchDeletion.dialog}
      </div>
    </>
  )
}
