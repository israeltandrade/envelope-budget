import { useState } from 'react'
import type { ReactNode } from 'react'

import { ConfirmActionDialog } from './ConfirmActionDialog'

export interface ConfirmAction<T extends { id: string; name: string }> {
  /** Opens the confirmation dialog with the given item. */
  confirm: (item: T, description: string) => void
  /** The confirmation dialog, or null while nothing was requested. */
  dialog: ReactNode
  /** Whether the action is currently being confirmed. */
  isConfirming: boolean
  /** Error message to display, if any. */
  error: string | null
  /** The item waiting for confirmation, if any. */
  pendingItem: { item: T; description: string } | null
  /** Execute the action (called when user confirms). */
  execute: () => Promise<void>
}

/**
 * Hook for handling confirmation dialogs for actions like archive.
 * Replaces window.confirm() with a native app modal.
 */
export function useConfirmAction<T extends { id: string; name: string }>(
  action: (item: T) => Promise<void>,
): ConfirmAction<T> {
  const [pendingAction, setPendingAction] = useState<{
    item: T
    description: string
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  function confirm(item: T, description: string) {
    setError(null)
    setPendingAction({ item, description })
  }

  async function execute() {
    if (pendingAction === null) {
      return
    }

    setIsConfirming(true)
    setError(null)

    try {
      await action(pendingAction.item)
      setPendingAction(null)
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Falha ao executar a ação.',
      )
    } finally {
      setIsConfirming(false)
    }
  }

  const dialog: ReactNode =
    pendingAction === null ? null : (
      <ConfirmActionDialog
        title={`Arquivar "${pendingAction.item.name}"?`}
        description={pendingAction.description}
        isConfirming={isConfirming}
        error={error}
        onCancel={() => setPendingAction(null)}
        onConfirm={execute}
      />
    )

  return {
    confirm,
    dialog,
    isConfirming,
    error,
    pendingItem: pendingAction,
    execute,
  }
}