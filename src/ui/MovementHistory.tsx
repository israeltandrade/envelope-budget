import { useState, type CSSProperties } from 'react'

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
import { useCascadeDelete } from './useCascadeDelete'
import { useEntityList } from './useEntityList'

interface MovementHistoryProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  deletionService: DeletionService
  /** Bumped by the page after a creation, to reload the list. */
  reloadKey?: number
  /** Optional inline style forwarded to the Extrato Disclosure section. */
  style?: CSSProperties
  /**
   * Isolamento do Modo foco (T2): oculta esta seção visualmente sem
   * `display:none` quando outra seção está focada.
   */
  visuallyHidden?: boolean
  /**
   * Estilo extra no Disclosure do Extrato (ex.: opacidade animada da
   * transição de fade entre seções, T3). Mesclado com a folga final.
   */
  sectionStyle?: CSSProperties
}

/**
 * The Extrato: the complete Movimentações history with filters and pagination.
 * All movements are shown together; filtering by archived state is not supported
 * since archiving is being removed in favor of permanent deletion.
 */
export function MovementHistory({
  service,
  sourcesService,
  planService,
  deletionService,
  reloadKey = 0,
  style,
  visuallyHidden = false,
  sectionStyle,
}: MovementHistoryProps) {
  const [pageSize, setPageSize] = useState<PageSize>(readStoredPageSize)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectionResetKey, setSelectionResetKey] = useState(0)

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

  const deletion = useCascadeDelete(deletionService, refetch, () => {
    setSelectionResetKey((value) => value + 1)
    refetch()
  })

  // All movements are shown together
  const allMovements = movements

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

  async function handleRequestDelete(movement: FinancialTransaction) {
    try {
      await deletion.requestDelete({ kind: 'transaction', id: movement.id })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleRequestDeleteSelected(movementIds: readonly string[]) {
    try {
      await deletion.requestDeleteMovements(movementIds)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      {loadError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
        >
          {loadError}
        </p>
      )}

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
        >
          {actionError}
        </p>
      )}

      <Disclosure
        id="extrato"
        title="Extrato"
        hint="Histórico completo das Movimentações, com filtros combináveis."
        style={
          sectionStyle === undefined ? style : { ...style, ...sectionStyle }
        }
        visuallyHidden={visuallyHidden}
      >
        <MovementList
          idPrefix="extrato"
          movements={allMovements}
          sources={sources}
          balances={balances}
          envelopes={envelopes}
          categories={categories}
          pageSize={pageSize}
          onPageSizeChange={changePageSize}
          emptyMessage="Nenhuma Movimentação registrada ainda."
          onEdit={handleEdit}
          onDelete={(movement) => void handleRequestDelete(movement)}
          onDeleteSelected={(ids) => void handleRequestDeleteSelected(ids)}
          selectionResetKey={selectionResetKey}
        />
        {editingId && (
          <MovementEditDialog
            id="edit-movement"
            movement={allMovements.find((m) => m.id === editingId)!}
            sources={sources}
            envelopes={envelopes}
            categories={categories}
            onSubmit={handleEditSubmit}
            onCancel={handleEditCancel}
          />
        )}
      </Disclosure>

      {deletion.dialog}
    </div>
  )
}
