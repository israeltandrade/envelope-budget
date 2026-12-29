import { type ChangeEvent, useRef, useState } from 'react'

import type {
  BackupService,
  RestoreSummary,
} from '../application/backup-service'
import type { BackupData } from '../application/ports'
import type { EntityKind } from '../application/ports'
import { isoDate } from '../domain/period'
import {
  downloadTextFile,
  DownloadCancelledError,
  type DownloadMethod,
  type DownloadOptions,
} from './download'
import { errorMessage } from './errors'
import { formatDateTimeLocal } from './format'
import { BackupRestoreModal } from './BackupRestoreModal'
import { InfoHint } from './InfoHint'
import { useTransientWarning } from './useTransientWarning'

const LAST_EXPORT_KEY = 'envelope-budget.lastExport'
const LAST_RESTORE_KEY = 'envelope-budget.lastRestore'

function readLastExport(): string | null {
  return localStorage.getItem(LAST_EXPORT_KEY)
}

function writeLastExport(): void {
  localStorage.setItem(LAST_EXPORT_KEY, formatDateTimeLocal())
}

function readLastRestore(): string | null {
  return localStorage.getItem(LAST_RESTORE_KEY)
}

function writeLastRestore(): void {
  localStorage.setItem(LAST_RESTORE_KEY, formatDateTimeLocal())
}

const CSV_ENTITIES: readonly { kind: EntityKind; label: string }[] = [
  { kind: 'balanceSources', label: 'Fontes de saldo' },
  { kind: 'incomeCategories', label: 'Receitas' },
  { kind: 'expenseEnvelopes', label: 'Envelopes' },
  { kind: 'transactions', label: 'Movimentações' },
]

interface BackupPageProps {
  service: BackupService
  /** Injected for tests; the real browser download is the default. */
  download?: (
    options: DownloadOptions,
  ) => Promise<DownloadMethod | undefined> | DownloadMethod | undefined
}

export function BackupPage({
  service,
  download = downloadTextFile,
}: BackupPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useTransientWarning()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  /**
   * The pending import, awaiting the modal gate. Current data stays
   * untouched until confirmation (Q10). The selected file's name travels
   * alongside so the modal can show it in the "Arquivo:" key-value row.
   */
  const [pendingRestore, setPendingRestore] = useState<{
    data: BackupData
    summary: RestoreSummary
    filename: string
  } | null>(null)

  /**
   * A cancelled save dialog is not an error: it stays silent (no success
   * notice, no timestamp) and no error alert appears. Any other failure
   * surfaces through the error alert.
   */
  function handleDownloadFailure(err: unknown) {
    if (err instanceof DownloadCancelledError) {
      setNotice(null)
    } else {
      setError(errorMessage(err))
    }
  }

  /**
   * Only the File System Access picker confirms the save. The anchor
   * fallback fires the browser download and resolves immediately, so it
   * must not record a "last export" nor claim the save was confirmed.
   */
  function reportJsonDownload(method: DownloadMethod) {
    if (method === 'picker') {
      writeLastExport()
      setNotice('Backup JSON exportado.')
    } else {
      setNotice('Download do backup JSON iniciado.')
    }
  }

  async function exportJson() {
    setIsBusy(true)
    setError(null)
    try {
      const json = await service.exportJson()
      const method =
        (await download({
          filename: `envelope-budget-backup-${isoDate()}.json`,
          content: json,
          mimeType: 'application/json',
        })) ?? 'picker'
      reportJsonDownload(method)
    } catch (err) {
      handleDownloadFailure(err)
    } finally {
      setIsBusy(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Reset so the same file can be selected again, even after the modal
    // gate is cancelled.
    event.target.value = ''
    if (file === undefined) {
      return
    }
    void importFile(file)
  }

  async function importFile(file: File) {
    setError(null)

    // 1) Validate the file and build the dry-run preview before opening
    // the gate (Q10). Invalid files stop here with an alert; the modal
    // is never shown for them.
    let data: BackupData
    let summary: RestoreSummary
    try {
      const json = await file.text()
      data = service.readBackup(json)
      summary = service.getRestoreSummary(json)
    } catch (err) {
      setError(errorMessage(err))
      return
    }

    // 2) Open the gate; cancel/close keeps the current data intact.
    setPendingRestore({ data, summary, filename: file.name })
  }

  function handleRestoreCancel() {
    // Cancel or close: nothing is persisted, current data is untouched.
    setPendingRestore(null)
  }

  async function handleRestoreConfirm() {
    const pending = pendingRestore
    setPendingRestore(null)
    if (pending === null) {
      return
    }

    // 3) Persist: transactional wipe+load, blocked while isBusy.
    setIsBusy(true)
    try {
      await service.restoreBackup(pending.data)
      writeLastRestore()
      setNotice('Backup importado: todos os dados foram substituídos.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  async function exportCsv(kind: EntityKind, label: string) {
    setIsBusy(true)
    setError(null)
    try {
      const csv = await service.exportCsv(kind)
      const method =
        (await download({
          filename: `envelope-budget-${kind}-${isoDate()}.csv`,
          // BOM so planilhas (Excel) read the UTF-8 text correctly.
          content: `\uFEFF${csv}`,
          mimeType: 'text/csv;charset=utf-8',
        })) ?? 'picker'
      // CSV never updates the complete-backup timestamp.
      setNotice(
        method === 'picker'
          ? `CSV de ${label} exportado.`
          : `Download do CSV de ${label} iniciado.`,
      )
    } catch (err) {
      handleDownloadFailure(err)
    } finally {
      setIsBusy(false)
    }
  }

  const lastExport = readLastExport()
  const lastRestore = readLastRestore()

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
            Backup
          </h2>
          <InfoHint label="Sobre o Backup">
            <p>
              O backup JSON inclui Fontes de Saldo, Receitas, Envelopes e
              Movimentações, inclusive os itens arquivados.
            </p>
            <p>Importar substitui todos os dados atuais.</p>
            <p>A exportação CSV também é completa: um arquivo por grupo.</p>
          </InfoHint>
        </div>
        {(lastExport || lastRestore) && (
          <div className="mt-2 flex flex-col gap-0.5 text-sm text-slate-500 dark:text-[#94A3B8]">
            {lastExport && <span>Última exportação: {lastExport}</span>}
            {lastRestore && <span>Última restauração: {lastRestore}</span>}
          </div>
        )}
      </div>

      {error !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
        >
          {error}
        </p>
      )}
      {notice !== null && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 dark:bg-[#34D399]/10 px-4 py-3 text-sm text-emerald-700 dark:text-[#34D399]"
        >
          {notice}
        </p>
      )}

      <div className="space-y-10">
        <section
          aria-labelledby="backup-json-title"
          className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-5 shadow-sm"
        >
          <h3
            id="backup-json-title"
            className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]"
          >
            Backup completo (JSON)
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A3B8]">
            Exportar salva todo o estado da aplicação em um arquivo.
            <br />
            Importar substitui todos os dados atuais por um arquivo de backup
            previamente salvo.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void exportJson()}
              disabled={isBusy}
              className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              Exportar JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              title="Atenção: importar substitui todos os dados atuais"
              className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-2 text-sm font-semibold text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:opacity-50"
            >
              Importar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Arquivo de backup JSON"
              onChange={handleFileChange}
            />
          </div>
        </section>

        <section
          aria-labelledby="backup-csv-title"
          className="rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-5 shadow-sm"
        >
          <h3
            id="backup-csv-title"
            className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]"
          >
            Exportar CSV
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A3B8]">
            Um arquivo por grupo, com todos os registros, inclusive arquivados.
            <br />
            Compatível com planilhas, valores em centavos.
            <br />O CSV não restaura dados.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {CSV_ENTITIES.map(({ kind, label }) => (
              <button
                key={kind}
                type="button"
                onClick={() => void exportCsv(kind, label)}
                disabled={isBusy}
                className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>

      <BackupRestoreModal
        service={service}
        download={download}
        isOpen={pendingRestore !== null}
        isBusy={isBusy}
        summary={pendingRestore?.summary}
        filename={pendingRestore?.filename}
        onCancel={handleRestoreCancel}
        onConfirm={() => void handleRestoreConfirm()}
        onDownloadSuccess={reportJsonDownload}
      />
    </div>
  )
}
