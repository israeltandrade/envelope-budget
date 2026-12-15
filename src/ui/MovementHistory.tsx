import { useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { FinancialTransaction } from '../domain/balance-source'
import { Disclosure } from './Disclosure'
import { errorMessage } from './errors'
import {
  MovementList,
  readStoredPageSize,
  storePageSize,
  type PageSize,
} from './MovementList'
import { MovementEditDialog } from './MovementEditDialog'
import { movementDescriptionText } from './movementText'
import { useCascadeDelete } from './useCascadeDelete'
import { useEntityList } from './useEntityList'

interface MovementHistoryProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
  /** Bumped by the page after a creation, to reload the list. */
  reloadKey?: number
}

/**
 * The Extrato: the active Movimentações in one card and the archived ones
 * in a sibling card below. Both are the same MovementList, mounted twice
 * with independent filters, sort and page; only the page-size preference
 * is shared.
 */
export function MovementHistory({
  service,
  sourcesService,
  planService,
  deletionService,
  reloadKey = 0,
}: MovementHistoryProps) {
  const [pageSize, setPageSize] = useState<PageSize>(readStoredPageSize)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  const { data, loadError, refetch } = useEntityList(async () => {
    const [rows, sourceSummaries, plan] = await Promise.all([
      service.list({ includeArchived: true }),
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
    ])
    return {
      movements: rows,
      sources: sourceSummaries.map((summary) => summary.source),
      balances: Object.fromEntries(
        sourceSummaries.map((summary) => [
          summary.source.id,
          summary.currentBalance,
        ]),
      ),
      envelopes: plan.envelopes.map((line) => line.item),
      categories: plan.incomeCategories.map((line) => line.item),
    }
  }, [service, sourcesService, planService, reloadKey])
  const {
    movements = [],
    sources = [],
    balances = {},
    envelopes = [],
    categories = [],
  } = data ?? {}

  const deletion = useCascadeDelete(deletionService, refetch)

  const activeMovements = movements.filter((movement) => !movement.isArchived)
  const archivedMovements = movements.filter((movement) => movement.isArchived)
  const archivedTotal = archivedMovements.length

  function changePageSize(size: PageSize) {
    setPageSize(size)
    storePageSize(size)
  }

  async function handleSaveEdit(
    id: string,
    input: MovementInput,
  ): Promise<void> {
    await service.update(id, input)
    setActionError(null)
    setEditingId(null)
    refetch()
  }

  async function handleEdit(movement: FinancialTransaction) {
    setEditingId(movement.id)
  }

  async function handleEditCancel() {
    setEditingId(null)
  }

  async function handleEditSubmit(input: MovementInput) {
    if (editingId) {
      await handleSaveEdit(editingId, input)
    }
  }

  async function handleArchive(movement: FinancialTransaction) {
    const confirmed = window.confirm(
      `Arquivar a Movimentação "${movementDescriptionText(movement.description)}"? Ela sairá da lista, mas o histórico será preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.archive(movement.id)
      setActionError(null)
      refetch()
    } catch (archiveError) {
      setActionError(errorMessage(archiveError))
    }
  }

  async function handleUnarchive(movement: FinancialTransaction) {
    const confirmed = window.confirm(
      `Desarquivar a Movimentação "${movementDescriptionText(movement.description)}"? Ela voltará à lista ativa.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.unarchive(movement.id)
      setActionError(null)
      refetch()
    } catch (unarchiveError) {
      setActionError(errorMessage(unarchiveError))
    }
  }

  async function handleRequestDelete(movement: FinancialTransaction) {
    try {
      await deletion.requestDelete({ kind: 'transaction', id: movement.id })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      {loadError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {loadError}
        </p>
      )}

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <Disclosure
        id="extrato"
        title="Extrato"
        hint="Histórico completo das Movimentações, com filtros combináveis."
      >
        <MovementList
          idPrefix="extrato"
          mode="active"
          movements={activeMovements}
          sources={sources}
          balances={balances}
          envelopes={envelopes}
          categories={categories}
          pageSize={pageSize}
          onPageSizeChange={changePageSize}
          emptyMessage="Nenhuma Movimentação registrada ainda."
          onEdit={handleEdit}
          onArchive={(movement) => void handleArchive(movement)}
          onUnarchive={(movement) => void handleUnarchive(movement)}
          onRequestDelete={(movement) => void handleRequestDelete(movement)}
        />
        {editingId && (
          <MovementEditDialog
            id="edit-movement"
            movement={activeMovements.find((m) => m.id === editingId)!}
            sources={sources}
            envelopes={envelopes}
            categories={categories}
            onSubmit={handleEditSubmit}
            onCancel={handleEditCancel}
          />
        )}
      </Disclosure>

      {archivedTotal > 0 && (
        <Disclosure
          id="archived-movements"
          title="Movimentações arquivadas"
          count={archivedTotal}
          hint="Fora do saldo e dos totais ativos, com histórico preservado. Desarquive para voltar a usá-las."
          ariaLabel="Movimentações arquivadas"
          defaultOpen={false}
        >
          <MovementList
            idPrefix="archived"
            mode="archived"
            movements={archivedMovements}
            sources={sources}
            balances={balances}
            envelopes={envelopes}
            categories={categories}
            pageSize={pageSize}
            onPageSizeChange={changePageSize}
            emptyMessage="Nenhuma Movimentação arquivada."
            onArchive={(movement) => void handleArchive(movement)}
            onUnarchive={(movement) => void handleUnarchive(movement)}
            onRequestDelete={(movement) => void handleRequestDelete(movement)}
          />
        </Disclosure>
      )}

      {deletion.dialog}
    </div>
  )
}
