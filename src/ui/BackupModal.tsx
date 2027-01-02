import { useEffect, useRef, useState } from 'react'

import type {
  BackupService,
  RestoreSummary,
} from '../application/backup-service'
import type { BackupData, EntityKind } from '../application/ports'
import { isoDate } from '../domain/period'
import type { BackupFilePort, CompletedFileOperation } from '../runtime/ports'
import { exportBackupJson } from './backupExport'
import { errorMessage } from './errors'
import { formatDateTimeLocal } from './format'
import { BackupRestoreModal } from './BackupRestoreModal'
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

interface BackupModalProps {
  service: BackupService
  backupFile: BackupFilePort
  isOpen: boolean
  onClose: () => void
}

export function BackupModal({
  service,
  backupFile,
  isOpen,
  onClose,
}: BackupModalProps) {
  const [notice, setNotice] = useTransientWarning()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [pendingRestore, setPendingRestore] = useState<{
    data: BackupData
    summary: RestoreSummary
    filename: string
  } | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelBtnRef = useRef<HTMLButtonElement>(null)

  // Focus the Cancel button when the restore modal gate opens.
  useEffect(() => {
    if (pendingRestore !== null) {
      cancelBtnRef.current?.focus()
    }
  }, [pendingRestore])

  function handleError(err: unknown) {
    setError(errorMessage(err))
  }

  async function exportJson() {
    setIsBusy(true)
    setError(null)
    try {
      const result = await exportBackupJson(service, backupFile)
      if (result.status === 'completed') {
        if (result.delivery === 'confirmed') {
          writeLastExport()
          setNotice('Backup JSON exportado.')
        } else {
          setNotice('Download do backup JSON iniciado.')
        }
      }
    } catch (err) {
      handleError(err)
    } finally {
      setIsBusy(false)
    }
  }

  async function importJson() {
    setError(null)
    try {
      const result = await backupFile.openTextFile({
        accept: [{ accept: { 'application/json': ['.json'] } }],
      })
      if (result.status === 'completed') {
        await importFile(result.content ?? '', result.filename)
      }
    } catch (err) {
      handleError(err)
    }
  }

  async function importFile(json: string, filename: string | undefined) {
    let data: BackupData
    let summary: RestoreSummary
    try {
      data = service.readBackup(json)
      summary = service.getRestoreSummary(json)
    } catch (err) {
      handleError(err)
      return
    }
    setPendingRestore({ data, summary, filename: filename ?? 'backup.json' })
  }

  function handleRestoreCancel() {
    setPendingRestore(null)
  }

  async function handleRestoreConfirm() {
    const pending = pendingRestore
    setPendingRestore(null)
    if (pending === null) {
      return
    }
    setIsBusy(true)
    try {
      await service.restoreBackup(pending.data)
      writeLastRestore()
      setNotice('Backup importado: todos os dados foram substituídos.')
    } catch (err) {
      handleError(err)
    } finally {
      setIsBusy(false)
    }
  }

  async function exportCsv(kind: EntityKind, label: string) {
    setIsBusy(true)
    setError(null)
    try {
      const csv = await service.exportCsv(kind)
      const result = await backupFile.saveTextFile({
        suggestedName: `envelope-budget-${kind}-${isoDate()}.csv`,
        content: `\uFEFF${csv}`,
        mimeType: 'text/csv;charset=utf-8',
      })
      if (result.status === 'completed') {
        if (result.delivery === 'confirmed') {
          setNotice(`CSV de ${label} exportado.`)
        } else {
          setNotice(`Download do CSV de ${label} iniciado.`)
        }
      }
    } catch (err) {
      handleError(err)
    } finally {
      setIsBusy(false)
    }
  }

  async function onDownloadSuccess(result: CompletedFileOperation) {
    if (result.delivery === 'confirmed') {
      writeLastExport()
      setNotice('Backup JSON exportado.')
    } else {
      setNotice('Download do backup JSON iniciado.')
    }
  }

  const lastExport = readLastExport()
  const lastRestore = readLastRestore()

  if (!isOpen) {
    return null
  }

  return (
    <div
      data-testid="backup-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar modal de backup"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <div className="flex items-center justify-between">
          <h2
            id="backup-modal-title"
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
          >
            Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Fechar janela de backup"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <p className="mt-3 text-left text-pretty text-sm text-slate-600 dark:text-[#E2E8F0]">
          O backup JSON inclui Fontes de Saldo, Receitas, Envelopes e
          Movimentações, inclusive itens arquivados.
          <br />
          Importar substitui todos os dados atuais.
          <br />A exportação CSV também é completa: um arquivo por grupo.
        </p>

        {(lastExport || lastRestore) && (
          <div className="mt-2 flex flex-col gap-0.5 text-sm text-slate-500 dark:text-[#94A3B8]">
            {lastExport && <span>Última exportação: {lastExport}</span>}
            {lastRestore && <span>Última restauração: {lastRestore}</span>}
          </div>
        )}

        {error !== null && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {error}
          </p>
        )}
        {notice !== null && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 dark:bg-[#34D399]/10 px-4 py-3 text-sm text-emerald-700 dark:text-[#34D399]"
          >
            {notice}
          </p>
        )}

        <div className="mt-6 space-y-8">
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
                onClick={() => void importJson()}
                disabled={isBusy}
                title="Atenção: importar substitui todos os dados atuais"
                className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-2 text-sm font-semibold text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:opacity-50"
              >
                Importar JSON
              </button>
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
              Um arquivo por grupo, com todos os registros, inclusive
              arquivados.
              <br />
              Compatível com planilhas, valores em reais (ex.: 1.234,56).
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
          backupFile={backupFile}
          isOpen={pendingRestore !== null}
          isBusy={isBusy}
          summary={pendingRestore?.summary}
          filename={pendingRestore?.filename}
          onCancel={handleRestoreCancel}
          onConfirm={() => void handleRestoreConfirm()}
          onDownloadSuccess={onDownloadSuccess}
        />
      </div>
    </div>
  )
}
