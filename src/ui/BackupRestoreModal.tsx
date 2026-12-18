import { useState } from 'react'

import type { BackupService } from '../application/backup-service'
import { isoDate } from '../domain/period'
import { errorMessage } from './errors'
import { downloadTextFile, type DownloadOptions } from './BackupPage'

interface BackupRestoreModalProps {
  service: BackupService
  /** Injected for tests; the real browser download is the default. */
  download?: (options: DownloadOptions) => void
  isOpen: boolean
  /** True while a database read/write is running; blocks every action. */
  isBusy: boolean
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
  onCancel,
  onConfirm,
}: BackupRestoreModalProps) {
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-restore-modal-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2
          id="backup-restore-modal-title"
          className="text-xl font-bold tracking-tight text-slate-900"
        >
          Restaurar backup?
        </h2>

        <p className="mt-3 text-sm text-slate-600">
          Importar o backup substituirá <strong>TODOS</strong> os dados atuais.
          Antes de prosseguir, você pode baixar um backup do estado atual — a
          restauração não pode ser desfeita.
        </p>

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
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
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
    </div>
  )
}
