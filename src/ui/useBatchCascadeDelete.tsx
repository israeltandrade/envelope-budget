import { useState } from 'react'
import type { ReactNode } from 'react'

import type { DeletionService } from '../application/deletion-service'
import type { PurgeTarget } from '../application/ports'
import type { FinancialTransaction } from '../domain/balance-source'
import type { Cents } from '../domain/money'
import { ConfirmBatchDeleteDialog } from './ConfirmBatchDeleteDialog'
import { errorMessage } from './errors'
import type { ReferenceKind } from './referenceKind'

/**
 * One archived item inside a batch deletion: its kind pill (FNT/REC/ENV),
 * display name and the Movimentações its cascade deletes (already previewed
 * by `DeletionService.preview`).
 */
export interface BatchCascadeItem {
  target: PurgeTarget
  kind: ReferenceKind | null
  name: string
  /** Movimentações vinculadas that will be deleted together with the item. */
  transactions: readonly FinancialTransaction[]
}

/**
 * Everything the consolidated dialog explains before the destructive action:
 * the selected items and the deduplicated Movimentações preview with its
 * summed total.
 */
export interface BatchCascadePreview {
  items: readonly BatchCascadeItem[]
  /** Movimentações afetadas, deduplicated and newest first. */
  transactions: readonly FinancialTransaction[]
  /** Sum of the affected amount values, for orientation only. */
  totalAmount: Cents
}

export interface BatchCascadeDelete {
  /**
   * Previews every target in order and opens the consolidated confirmation
   * dialog. Preview failures (unknown item, not archived yet) are re-thrown
   * so the page routes them into its own action banner.
   */
  requestDelete: (targets: readonly PurgeTarget[]) => Promise<void>
  /** The confirmation dialog, or null while nothing was requested. */
  dialog: ReactNode
}

/** Maps a purge target kind to its FNT/REC/ENV pill (no per-item lookup). */
const TARGET_KINDS: Record<PurgeTarget['kind'], ReferenceKind | null> = {
  balanceSource: 'FNT',
  incomeCategory: 'REC',
  expenseEnvelope: 'ENV',
  transaction: null,
}

function newestFirst(
  transactions: readonly FinancialTransaction[],
): FinancialTransaction[] {
  return [...transactions].sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * Owns the batch permanent-deletion flow (ADR-0008): the consolidated
 * preview, the dialog error and the sequential purge of each target. Each
 * target purge is atomic on its own (service contract); the batch across
 * targets is not — a failure keeps the dialog open with the error, and the
 * already-purged targets stay deleted.
 */
export function useBatchCascadeDelete(
  deletionService: DeletionService,
  onDeleted?: (targets: readonly PurgeTarget[]) => void,
): BatchCascadeDelete {
  const [preview, setPreview] = useState<BatchCascadePreview | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  async function requestDelete(targets: readonly PurgeTarget[]) {
    // Re-thrown: the caller decides where the failure shows up.
    const previews = await Promise.all(
      targets.map(async (target) => ({
        target,
        impact: await deletionService.preview(target),
      })),
    )

    // The same Movimentação can depend on two selected items (a Transfer
    // between two deleted Fontes): list and total it once.
    const unique = new Map<string, FinancialTransaction>()
    for (const { impact } of previews) {
      for (const transaction of impact.transactions) {
        unique.set(transaction.id, transaction)
      }
    }
    const transactions = newestFirst([...unique.values()])

    setDeleteError(null)
    setPreview({
      items: previews.map(({ target, impact }) => ({
        target,
        kind: TARGET_KINDS[target.kind],
        name: impact.name,
        transactions: impact.transactions,
      })),
      transactions,
      totalAmount: transactions.reduce(
        (total, transaction) => total + transaction.amount,
        0,
      ),
    })
  }

  async function handleConfirm() {
    if (preview === null) {
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    try {
      // Sequential by design: each target purge is atomic, the batch is
      // not — a failed target keeps the already-purged ones deleted.
      for (const item of preview.items) {
        await deletionService.purge(item.target)
      }
      setPreview(null)
      onDeleted?.(preview.items.map((item) => item.target))
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setIsDeleting(false)
    }
  }

  return {
    requestDelete,
    dialog:
      preview === null ? null : (
        <ConfirmBatchDeleteDialog
          preview={preview}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => setPreview(null)}
          onConfirm={() => void handleConfirm()}
        />
      ),
  }
}
