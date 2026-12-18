import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import type {
  BackupService,
  RestoreSummary,
} from '../application/backup-service'
import type { BackupMetadata } from '../application/backup-file'
import { formatDateLabel, isoDate } from '../domain/period'
import { downloadTextFile, type DownloadOptions } from './download'
import { errorMessage } from './errors'
import { formatDateTimeLocal } from './format'

/** Sum of one entity's counts, e.g. the total number of items in the file. */
function totalOf(counts: {
  balanceSources: number
  incomeCategories: number
  expenseEnvelopes: number
  transactions: number
}): number {
  return Object.values(counts).reduce((total, count) => total + count, 0)
}

/**
 * The "Conteúdo" key-value value: one phrase per entity, with the
 * Movimentações date interval `(de dd/mm/aaaa a dd/mm/aaaa)` only when there
 * are Movimentações in the file (otherwise `0 Movimentações`). Every
 * count+unit token is `whitespace-nowrap` so a line wrap can never split a
 * count from its unit (e.g. "12" / "Envelopes"): wraps happen only at the
 * " · " separators and before the date interval.
 */
function contentBreakdown(metadata: BackupMetadata): ReactNode {
  const { counts, dateRange } = metadata
  const mov = counts.transactions
  const interval =
    mov > 0 && dateRange.earliest !== null && dateRange.latest !== null
      ? ` (de ${formatDateLabel(dateRange.earliest)} a ${formatDateLabel(dateRange.latest)})`
      : null
  const nowrap = (text: string) => (
    <span className="whitespace-nowrap">{text}</span>
  )
  return (
    <>
      {nowrap(`${counts.balanceSources} Fontes de Saldo`)}
      {' · '}
      {nowrap(`${counts.incomeCategories} Receitas`)}
      {' · '}
      {nowrap(`${counts.expenseEnvelopes} Envelopes`)}
      {' · '}
      {nowrap(`${mov} Movimentações`)}
      {interval}
    </>
  )
}

interface BackupRestoreModalProps {
  service: BackupService
  /** Injected for tests; the real browser download is the default. */
  download?: (options: DownloadOptions) => void
  isOpen: boolean
  /** True while a database read/write is running; blocks every action. */
  isBusy: boolean
  /**
   * Dry-run preview of the imported file (BACKUP-04). When present the gate
   * shows the content summary before the user commits to the replace.
   */
  summary?: RestoreSummary
  /**
   * The selected file's name, shown in the "Arquivo:" key-value row so the
   * user can confirm the restore's origin before the destructive replace.
   */
  filename?: string
  onCancel: () => void
  /** Confirms the destructive replace of the current data. */
  onConfirm: () => void
}

/**
 * Confirmation gate for the destructive JSON restore. Replaces window.confirm
 * (Q10) and offers an escape hatch: downloading the current state before the
 * wipe+load makes the replace recoverable.
 */
export function BackupRestoreModal({
  service,
  download = downloadTextFile,
  isOpen,
  isBusy,
  summary,
  filename,
  onCancel,
  onConfirm,
}: BackupRestoreModalProps) {
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelBtnRef = useRef<HTMLButtonElement>(null)

  // Focus the Cancel button when the modal opens.
  useEffect(() => {
    if (isOpen) {
      cancelBtnRef.current?.focus()
    }
  }, [isOpen])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      // Escape cancels without side effects.
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCancel()
        return
      }

      // Focus trap: Tab / Shift+Tab cycle within the modal.
      if (event.key === 'Tab') {
        const container = dialogRef.current
        if (!container) return

        const focusables = container.querySelectorAll<HTMLElement>(
          'button:not(disabled), [href], input:not(disabled)',
        )
        if (focusables.length === 0) return

        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!first || !last) return

        const active = document.activeElement

        if (event.shiftKey) {
          if (active === first) {
            event.preventDefault()
            last.focus()
          }
        } else {
          if (active === last) {
            event.preventDefault()
            first.focus()
          }
        }
      }
    },
    [onCancel],
  )

  if (!isOpen) {
    return null
  }

  async function downloadCurrentBackup() {
    setIsDownloading(true)
    setError(null)
    try {
      const json = await service.exportJson()
      download({
        filename: `envelope-budget-backup-${isoDate()}.json`,
        content: json,
        mimeType: 'application/json',
      })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setIsDownloading(false)
    }
  }

  const archivedTotal =
    summary !== undefined ? totalOf(summary.metadata.archivedCounts) : 0

  /**
   * The "Resumo do backup importado" key-value rows. Optional rows appear
   * only when they have a value: "Arquivo:" needs a filename (the prop is
   * optional) and "Arquivados:" only when the file has archived items.
   */
  const resumoRows: { label: string; value: ReactNode }[] =
    summary === undefined
      ? []
      : [
          ...(filename
            ? [
                {
                  label: 'Arquivo:',
                  value: <span className="break-all">{filename}</span>,
                },
              ]
            : []),
          {
            label: 'Gerado em:',
            value: formatDateTimeLocal(new Date(summary.metadata.exportedAt)),
          },
          {
            label: 'Conteúdo:',
            value: contentBreakdown(summary.metadata),
          },
          {
            label: 'Versão do schema:',
            value: summary.metadata.schemaVersion,
          },
          ...(archivedTotal > 0
            ? [
                {
                  label: 'Arquivados:',
                  value: (
                    <span className="font-medium text-amber-700">
                      {archivedTotal}
                    </span>
                  ),
                },
              ]
            : []),
        ]

  return (
    <button
      data-testid="modal-backdrop"
      type="button"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onCancel}
      aria-label="Fechar modal de confirmação de restauração"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-restore-modal-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-8 shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <h2
          id="backup-restore-modal-title"
          className="text-xl font-bold tracking-tight text-slate-900"
        >
          Restaurar backup?
        </h2>

        <p className="mt-3 text-balance text-sm text-slate-600">
          Esta operação substituirá todos os dados atuais do dispositivo pelos
          dados contidos no arquivo.
        </p>
        <p className="mt-2 text-balance text-sm text-slate-600">
          A ação não poderá ser desfeita.
        </p>

        {summary !== undefined && (
          <>
            <section
              aria-label="Resumo do backup importado"
              className="mt-4 rounded-xl bg-slate-50 p-4 text-left text-sm text-slate-700"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Resumo do backup importado
              </p>
              <dl className="mt-2 space-y-1">
                {resumoRows.map(({ label, value }) => (
                  <div
                    key={label}
                    className="flex items-baseline gap-x-3 text-left"
                  >
                    <dt className="w-36 shrink-0 text-slate-500">{label}</dt>
                    <dd className="min-w-0 text-left">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {/* Full width of the modal's inner container: a direct child of
                the padded dialog, not inset inside the slate summary box. */}
            <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {summary.warning}
            </div>
          </>
        )}

        {error !== null && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-800"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void downloadCurrentBackup()}
            disabled={isBusy || isDownloading}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDownloading ? 'Baixando…' : 'Baixar backup atual'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Restaurar e substituir
          </button>
        </div>
      </div>
    </button>
  )
}
