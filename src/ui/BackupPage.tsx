import { type ChangeEvent, useRef, useState } from 'react'

import type {
  BackupService,
  RestoreSummary,
} from '../application/backup-service'
import type { BackupData } from '../application/ports'
import type { EntityKind } from '../application/ports'
import { isoDate } from '../domain/period'
import { errorMessage } from './errors'
import { BackupRestoreModal } from './BackupRestoreModal'
import { InfoHint } from './InfoHint'
import { useTransientWarning } from './useTransientWarning'

const LAST_EXPORT_KEY = 'envelope-budget.lastExport'
const LAST_RESTORE_KEY = 'envelope-budget.lastRestore'

/**
 * Produces a `dd/mm/aaaa às HH:mm` string (no seconds, pt-BR convention).
 * Used for the "Última exportação/restauração" display (BACKUP-11) and the
 * modal's "Gerado em" key-value row, so both read the same date language.
 */
export function formatDateTimeLocal(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`
}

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

export interface DownloadOptions {
  filename: string
  content: string
  mimeType: string
}

/** Browser download at the UI edge: a Blob URL and a temporary anchor. */
export function downloadTextFile({
  filename,
  content,
  mimeType,
}: DownloadOptions): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

const CSV_ENTITIES: readonly { kind: EntityKind; label: string }[] = [
  { kind: 'balanceSources', label: 'Fontes de Saldo' },
  { kind: 'incomeCategories', label: 'Receitas' },
  { kind: 'expenseEnvelopes', label: 'Envelopes' },
  { kind: 'transactions', label: 'Movimentações' },
]

interface BackupPageProps {
  service: BackupService
  /** Injected for tests; the real browser download is the default. */
  download?: (options: DownloadOptions) => void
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

  async function exportJson() {
    setIsBusy(true)
    setError(null)
    try {
      const json = await service.exportJson()
      download({
        filename: `envelope-budget-backup-${isoDate()}.json`,
        content: json,
        mimeType: 'application/json',
      })
      writeLastExport()
      setNotice('Backup JSON exportado.')
    } catch (err) {
      setError(errorMessage(err))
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
      download({
        filename: `envelope-budget-${kind}-${isoDate()}.csv`,
        // BOM so planilhas (Excel) read the UTF-8 text correctly.
        content: `\uFEFF${csv}`,
        mimeType: 'text/csv;charset=utf-8',
      })
      setNotice(`CSV de ${label} exportado.`)
    } catch (err) {
      setError(errorMessage(err))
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
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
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
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-slate-500">
            {lastExport && <span>Última exportação: {lastExport}</span>}
            {lastRestore && <span>Última restauração: {lastRestore}</span>}
          </div>
        )}
      </div>

      {error !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      {notice !== null && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {notice}
        </p>
      )}

      <section
        aria-labelledby="backup-json-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3
          id="backup-json-title"
          className="text-lg font-semibold text-slate-900"
        >
          Backup completo (JSON)
        </h3>
        <p className="mt-1.5 text-sm text-slate-500">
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
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBusy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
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
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3
          id="backup-csv-title"
          className="text-lg font-semibold text-slate-900"
        >
          Exportar CSV
        </h3>
        <p className="mt-1.5 text-sm text-slate-500">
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <BackupRestoreModal
        service={service}
        download={download}
        isOpen={pendingRestore !== null}
        isBusy={isBusy}
        summary={pendingRestore?.summary}
        filename={pendingRestore?.filename}
        onCancel={handleRestoreCancel}
        onConfirm={() => void handleRestoreConfirm()}
      />
    </div>
  )
}
