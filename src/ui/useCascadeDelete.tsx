import { useState } from 'react'
import type { ReactNode } from 'react'

import type {
  DeletionImpact,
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
  /** The confirmation dialog, or null while nothing was requested. */
  dialog: ReactNode
}

/**
 * Owns the permanent-deletion flow (ADR-0008): the DeletionImpact, the
 * dialog error and the purge-request state that the three deletion sites
 * used to copy-paste. The page supplies onDeleted (usually a refetch)
 * and routes preview failures to its action banner.
 */
export function useCascadeDelete(
  deletionService: DeletionService,
  onDeleted?: (target: PurgeTarget) => void,
): CascadeDelete {
  const [deleteImpact, setDeleteImpact] = useState<DeletionImpact | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  async function requestDelete(target: PurgeTarget) {
    // Re-thrown: the caller decides where the failure shows up.
    const impact = await deletionService.preview(target)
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
      await deletionService.purge(deleteImpact.target)
      setDeleteImpact(null)
      onDeleted?.(deleteImpact.target)
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setIsDeleting(false)
    }
  }

  return {
    requestDelete,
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
