import { useEffect, useRef } from 'react'

interface ConfirmActionDialogProps {
  title: string
  description: string
  isConfirming: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Generic confirmation dialog for destructive actions (archive, etc).
 * Uses the same visual pattern as DeleteDialog but for non-permanent actions.
 */
export function ConfirmActionDialog({
  title,
  description,
  isConfirming,
  error,
  onCancel,
  onConfirm,
}: ConfirmActionDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isConfirming) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isConfirming, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-dialog-title"
        className="max-w-md w-full rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <h2
          id="action-dialog-title"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
        >
          {title}
        </h2>

        <p className="mt-3 text-sm text-slate-600 dark:text-[#E2E8F0]">
          {description}
        </p>

        {error !== null && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-rose-100 dark:bg-[#FB7185]/15 px-3 py-2 text-sm text-rose-800 dark:text-[#FB7185]"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={isConfirming}
            className="rounded-lg border border-slate-300 dark:border-[#334155] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isConfirming ? 'Arquivando…' : 'Arquivar'}
          </button>
        </div>
      </div>
    </div>
  )
}
