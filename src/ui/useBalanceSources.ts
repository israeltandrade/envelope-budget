import { useState } from 'react'

import type {
  BalanceSourceInput,
  BalanceSourcesService,
} from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { BalanceSource } from '../domain/balance-source'
import { errorMessage } from './errors'
import { useCascadeDelete } from './useCascadeDelete'
import { useConfirmAction } from './useConfirmAction'
import { useEntityList } from './useEntityList'

export type BalanceSourceDialogState =
  { mode: 'create' } | { mode: 'edit'; source: BalanceSource } | null

/**
 * Owns everything the Fontes de Saldo section needs now that it lives
 * inside the Fontes e Planejamento page: the list load, the create/edit
 * dialog, archive/unarchive and the cascade-deletion flow. The page only
 * renders the active section and the archived subgroup from the returned
 * state, so the sources and the plan share one screen without sharing
 * their state.
 */
export function useBalanceSources(
  service: BalanceSourcesService,
  deletionService: DeletionService,
) {
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<BalanceSourceDialogState>(null)

  const { data, isLoading, loadError, refetch } = useEntityList(
    () => service.list({ includeArchived: true }),
    [service],
  )
  const summaries = data ?? []

  const deletion = useCascadeDelete(deletionService, (target) => {
    if (dialog?.mode === 'edit' && dialog.source.id === target.id) {
      setDialog(null)
    }
    refetch()
  })

  const archiveConfirm = useConfirmAction<BalanceSource>(async (source) => {
    await service.archive(source.id)
    setActionError(null)
    if (dialog?.mode === 'edit' && dialog.source.id === source.id) {
      setDialog(null)
    }
    refetch()
  })

  const activeSources = summaries.filter(({ source }) => !source.isArchived)
  const archivedSources = summaries.filter(({ source }) => source.isArchived)

  async function submitDialog(input: BalanceSourceInput) {
    if (dialog?.mode === 'edit') {
      await service.update(dialog.source.id, input)
    } else {
      await service.create(input)
    }

    setActionError(null)
    setDialog(null)
    refetch()
  }

  function handleArchive(source: BalanceSource) {
    archiveConfirm.confirm(
      source,
      'Ela sai da lista ativa, mas o histórico de Movimentações é preservado.',
    )
  }

  /**
   * Desarquiva uma Fonte. Retorna a mensagem de erro (ou null no sucesso) para
   * permitir que o fluxo em lote reporte falhas parciais de forma determinística.
   */
  async function handleUnarchive(
    source: BalanceSource,
  ): Promise<string | null> {
    try {
      await service.unarchive(source.id)
      setActionError(null)
      refetch()
      return null
    } catch (error) {
      const message = errorMessage(error)
      setActionError(message)
      return message
    }
  }

  async function handleRequestDelete(source: BalanceSource) {
    try {
      await deletion.requestDelete({ kind: 'balanceSource', id: source.id })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return {
    activeSources,
    archivedSources,
    isLoading,
    loadError,
    actionError,
    dialog,
    openCreate: () => setDialog({ mode: 'create' }),
    openEdit: (source: BalanceSource) => setDialog({ mode: 'edit', source }),
    closeDialog: () => setDialog(null),
    submitDialog,
    handleArchive,
    handleUnarchive,
    handleRequestDelete,
    refetch,
    deletionDialog: deletion.dialog,
    archiveConfirmDialog: archiveConfirm.dialog,
  }
}
