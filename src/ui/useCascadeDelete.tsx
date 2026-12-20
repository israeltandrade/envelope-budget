import { useState } from 'react'
import type { ReactNode } from 'react'

import type {
  DeleteImpact,
  DeletionService,
} from '../application/deletion-service'
import type { PurgeTarget } from '../application/ports'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { errorMessage } from './errors'

export interface CascadeDelete {
  /**
   * Previews the cascade and opens the confirmation dialog. Preview
   * failures (unknown item, not archived yet) are re-thrown: the page
   * routes them into its own action banner.
   */
  requestDelete: (target: PurgeTarget) => Promise<void>
  /**
   * Previews deleting the explicitly selected Movimentações and opens the
   * same confirmation dialog. Preview failures are re-thrown, like
   * `requestDelete`.
   */
  requestDeleteMovements: (movementIds: readonly string[]) => Promise<void>
  /** The confirmation dialog, or null while nothing was requested. */
  dialog: ReactNode
}

/**
 * Owns the permanent-deletion flow (ADR-0008): the DeleteImpact, the
 * dialog error and the purge-request state used by both unit and batch
 * deletions. The page supplies onDeleted (usually a refetch) and routes
 * preview failures to its action banner; a batch success invokes the
 * optional onMovementsDeleted callback with the deleted ids.
 */
export function useCascadeDelete(
  deletionService: DeletionService,
  onDeleted?: (target: PurgeTarget) => void,
  onMovementsDeleted?: (movementIds: readonly string[]) => void,
): CascadeDelete {
  const [deleteImpact, setDeleteImpact] = useState<DeleteImpact | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  async function requestDelete(target: PurgeTarget) {
    // Re-thrown: the caller decides where the failure shows up.
    const impact = await deletionService.preview(target)
    setDeleteError(null)
    setDeleteImpact(impact)
  }

  async function requestDeleteMovements(movementIds: readonly string[]) {
    // Re-thrown: the caller decides where the failure shows up.
    const impact = await deletionService.previewMovements(movementIds)
    setDeleteError(null)
    setDeleteImpact(impact)
  }

  async function handleConfirm() {
    if (deleteImpact === null) {
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    try {
      if (deleteImpact.kind === 'target') {
        await deletionService.purge(deleteImpact.target)
        setDeleteImpact(null)
        onDeleted?.(deleteImpact.target)
      } else {
        const movementIds = deleteImpact.transactions.map(
          (transaction) => transaction.id,
        )
        await deletionService.purgeMovements(movementIds)
        setDeleteImpact(null)
        onMovementsDeleted?.(movementIds)
      }
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setIsDeleting(false)
    }
  }

  return {
    requestDelete,
    requestDeleteMovements,
    dialog:
      deleteImpact === null ? null : (
        <ConfirmDeleteDialog
          impact={deleteImpact}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={() => void handleConfirm()}
        />
      ),
  }
}
