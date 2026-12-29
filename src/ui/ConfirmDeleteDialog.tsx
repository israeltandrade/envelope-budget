import { useEffect, useRef } from 'react'

import {
  PURGE_TARGET_LABELS,
  type DeleteImpact,
} from '../application/deletion-service'
import { formatBRL } from '../domain/money'
import { formatDateLabel } from '../domain/period'
import { movementDescriptionText } from './movementText'
import { movementTypeLabel } from './movementLabel'

const PREVIEW_LIMIT = 20

interface ConfirmDeleteDialogProps {
  impact: DeleteImpact
  isDeleting: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Confirmation gate for permanent deletion (ADR-0008). It must explain the
 * whole cascade before the destructive action becomes available.
 */
export function ConfirmDeleteDialog({
  impact,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const visible = impact.transactions.slice(0, PREVIEW_LIMIT)
  const hidden = Math.max(impact.transactions.length - visible.length, 0)
  const isBatch = impact.kind === 'movements'
  const affectedCount = impact.transactions.length
  const targetLabel = isBatch
    ? 'Movimentação'
    : PURGE_TARGET_LABELS[impact.target.kind]

  useEffect(() => {
    previousActiveElement.current = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()

    const overlay = overlayRef.current
    const inerted: Element[] = []
    if (overlay !== null) {
      let node: Element | null = overlay
      while (node !== null) {
        const parent: HTMLElement | null = node.parentElement
        if (parent === null) {
          break
        }
        for (const sibling of Array.from(parent.children)) {
          if (sibling !== node && !sibling.hasAttribute('inert')) {
            sibling.setAttribute('inert', '')
            inerted.push(sibling)
          }
        }
        if (parent === document.body) {
          break
        }
        node = parent
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      for (const element of inerted) {
        element.removeAttribute('inert')
      }
      document.body.style.overflow = previousOverflow
      previousActiveElement.current?.focus()
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isDeleting) {
        onCancel()
        return
      }

      if (event.key === 'Tab' && panelRef.current !== null) {
        const focusableElements =
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]
        if (firstElement === undefined || lastElement === undefined) {
          return
        }

        const active = document.activeElement
        const insidePanel = active !== null && panelRef.current.contains(active)
        if (event.shiftKey) {
          if (active === firstElement || !insidePanel) {
            event.preventDefault()
            lastElement.focus()
          }
        } else if (active === lastElement || !insidePanel) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isDeleting, onCancel])

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-dialog-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <h2
          id="delete-dialog-title"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
        >
          {isBatch
            ? affectedCount === 1
              ? 'Excluir permanentemente movimentação?'
              : `Excluir permanentemente ${affectedCount} movimentações?`
            : `Excluir permanentemente ${targetLabel.toLowerCase()}?`}
        </h2>

        <p className="mt-3 text-sm text-slate-600 dark:text-[#E2E8F0]">
          {isBatch ? (
            <>
              Você está prestes a excluir{' '}
              <strong className="text-slate-900 dark:text-[#F8FAFC]">
                {affectedCount}{' '}
                {affectedCount === 1
                  ? 'Movimentação selecionada'
                  : 'Movimentações selecionadas'}
              </strong>
              . Esta ação não pode ser desfeita.
            </>
          ) : (
            <>
              Você está prestes a excluir{' '}
              <strong className="text-slate-900 dark:text-[#F8FAFC]">
                {impact.name}
              </strong>
              . Esta ação não pode ser desfeita.
            </>
          )}
        </p>

        <section className="mt-5 rounded-xl border border-rose-200 dark:border-[#FB7185]/40 bg-rose-50 dark:bg-[#FB7185]/10 p-4">
          <h3 className="text-sm font-semibold text-rose-800 dark:text-[#FB7185]">
            Registros que serão excluídos ({affectedCount})
          </h3>

          {impact.transactions.length === 0 ? (
            <p className="mt-2 text-sm text-rose-700 dark:text-[#FB7185]">
              Nenhuma Movimentação vinculada será excluída.
            </p>
          ) : (
            <>
              <ul className="mt-2 space-y-1">
                {visible.map((transaction) => (
                  <li
                    key={transaction.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-rose-800 dark:text-[#FB7185]"
                  >
                    <span>
                      {formatDateLabel(transaction.date)} ·{' '}
                      {movementDescriptionText(transaction.description)} ·{' '}
                      {movementTypeLabel(transaction.type)}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatBRL(transaction.amount)}
                    </span>
                  </li>
                ))}
              </ul>

              {hidden > 0 && (
                <p className="mt-2 text-sm font-medium text-rose-800 dark:text-[#FB7185]">
                  e mais {hidden}{' '}
                  {hidden === 1 ? 'Movimentação' : 'Movimentações'}…
                </p>
              )}

              {!isBatch &&
                impact.target.kind === 'balanceSource' &&
                impact.transactions.some(
                  (transaction) => transaction.type === 'TRANSFER',
                ) && (
                  <p className="mt-2 text-sm text-rose-800 dark:text-[#FB7185]">
                    As Transferências para outras Fontes também serão excluídas,
                    alterando o saldo delas.
                  </p>
                )}

              <p className="mt-3 border-t border-rose-200 dark:border-[#FB7185]/40 pt-2 text-sm font-semibold text-rose-800 dark:text-[#FB7185]">
                Total das Movimentações afetadas:{' '}
                <span className="font-mono tabular-nums">
                  {formatBRL(impact.totalAmount)}
                </span>
              </p>
            </>
          )}
        </section>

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
            disabled={isDeleting}
            className="rounded-lg border border-slate-300 dark:border-[#334155] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-lg bg-rose-600 dark:bg-[#FB7185] px-4 py-2 text-sm font-semibold text-white dark:text-[#0B1120] transition hover:bg-rose-500 dark:hover:bg-[#FDA4AF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? 'Excluindo…' : 'Excluir permanentemente'}
          </button>
        </div>
      </div>
    </div>
  )
}
