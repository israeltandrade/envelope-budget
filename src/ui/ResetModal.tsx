import { useCallback, useEffect, useRef, useState } from 'react'

import type { BackupFilePort } from '../runtime/ports'
import type { ResetImpact, ResetScope } from '../application/ports'
import {
  RESET_SCOPE_LABELS,
  type ResetService,
} from '../application/reset-service'
import type { BackupService } from '../application/backup-service'
import { exportBackupJson } from './backupExport'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { BACKUP_TOOL_ICON, ToolboxToolIcon } from './toolboxTools'
import { useTransientWarning } from './useTransientWarning'

/** Descrição curta (uma linha objetiva) para os cards de escopo. */
const RESET_SCOPE_SHORT_DESCRIPTIONS: Record<ResetScope, string> = {
  general: 'Apaga todos os dados, incluindo Notas da Toolbox',
  envelopes: 'Apaga os Envelopes e as Movimentações vinculadas',
  incomeCategories:
    'Apaga as Categorias de Receita e as Movimentações vinculadas',
  periodPlanning: 'Zera o Valor Previsto de Receitas e Envelopes',
  movements: 'Apaga todas as Movimentações',
}

interface ResetModalProps {
  service: ResetService
  backupService: BackupService
  backupFile: BackupFilePort
  isOpen: boolean
  onClose: () => void
  /** Chamado após um Reset concluído com sucesso (recarrega os dados da UI). */
  onResetComplete?: () => void
}

export function ResetModal({
  service,
  backupService,
  backupFile,
  isOpen,
  onClose,
  onResetComplete,
}: ResetModalProps) {
  const [notice, setNotice] = useTransientWarning()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [step, setStep] = useState<'scope' | 'confirm'>('scope')
  const [selectedScope, setSelectedScope] = useState<ResetScope | null>(null)
  const [preview, setPreview] = useState<ResetImpact | null>(null)
  const [isExportingBackup, setIsExportingBackup] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  const resetFlow = useCallback(() => {
    setStep('scope')
    setSelectedScope(null)
    setPreview(null)
    setError(null)
    setNotice(null)
  }, [setNotice])

  // Foca o primeiro escopo quando o modal abre ou volta ao passo 1.
  useEffect(() => {
    if (isOpen && step === 'scope') {
      dialogRef.current
        ?.querySelector<HTMLButtonElement>('[data-scope-card]')
        ?.focus()
    }
  }, [isOpen, step])

  // Recomeça do passo 1 a cada abertura do modal.
  useEffect(() => {
    if (isOpen) {
      resetFlow()
    }
  }, [isOpen, resetFlow])

  // Esc fecha o modal (quando não há operação em andamento).
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        resetFlow()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isBusy, onClose, resetFlow])

  if (!isOpen) return null

  async function handleScopeSelect(scope: ResetScope) {
    setSelectedScope(scope)
    setError(null)
    try {
      setIsBusy(true)
      const impact = await service.preview(scope)
      setPreview(impact)
      setStep('confirm')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  async function handleConfirm() {
    if (!selectedScope) return
    setIsBusy(true)
    setError(null)
    try {
      await service.execute(selectedScope)
      resetFlow()
      onResetComplete?.()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  async function handleExportBackup() {
    setIsExportingBackup(true)
    setError(null)
    try {
      const result = await exportBackupJson(backupService, backupFile)
      if (result.status === 'completed') {
        if (result.delivery === 'confirmed') {
          setNotice('Backup exportado antes do Reset.')
        } else {
          setNotice('Download do backup iniciado.')
        }
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setIsExportingBackup(false)
    }
  }

  return (
    <div
      data-testid="reset-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4"
    >
      <button
        type="button"
        data-testid="reset-modal-backdrop-button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar modal de Reset"
        onClick={() => {
          if (isBusy) return
          resetFlow()
          onClose()
        }}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-modal-title"
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <div className="flex items-center justify-between">
          <h2
            id="reset-modal-title"
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
          >
            Reset do aplicativo
          </h2>
          <button
            type="button"
            onClick={() => {
              resetFlow()
              onClose()
            }}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Fechar modal de Reset"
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
          {step === 'scope'
            ? 'Selecione o escopo do Reset. Cada opção mostra o impacto exato antes da confirmação.'
            : 'Revise o impacto exato antes de confirmar o Reset.'}
        </p>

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

        {step === 'scope' && (
          <div className="mt-6 space-y-3">
            <InfoHint label="Sobre o Reset">
              <p>
                O Reset zera o aplicativo por escopo, sem arquivamento prévio.
              </p>
              <p>
                O backup JSON continua sendo o caminho de recuperação universal.
              </p>
            </InfoHint>
            <div className="space-y-2">
              {(Object.keys(RESET_SCOPE_LABELS) as ResetScope[]).map(
                (scope) => (
                  <button
                    key={scope}
                    type="button"
                    data-scope-card
                    onClick={() => handleScopeSelect(scope)}
                    disabled={isBusy}
                    className="w-full text-left rounded-xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-4 shadow-sm hover:bg-slate-50 dark:hover:bg-[#1E293B] transition disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        {RESET_SCOPE_LABELS[scope]}
                      </p>
                      <span className="shrink-0 rounded-full bg-rose-50 dark:bg-[#FB7185]/10 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:text-[#FB7185]">
                        Irreversível
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-[#94A3B8]">
                      {RESET_SCOPE_SHORT_DESCRIPTIONS[scope]}.
                    </p>
                  </button>
                ),
              )}
            </div>
          </div>
        )}

        {step === 'confirm' && preview && (
          <div className="mt-6 space-y-4">
            <section className="rounded-xl bg-slate-50 dark:bg-[#1E293B] p-4 text-left text-sm text-slate-700 dark:text-[#E2E8F0]">
              <p className="text-xs font-semibold tracking-wide text-slate-500 dark:text-[#94A3B8]">
                Prévia de impacto — {RESET_SCOPE_LABELS[preview.scope]}
              </p>
              <dl className="mt-2 space-y-1">
                <div className="flex items-baseline gap-x-3">
                  <dt className="w-36 shrink-0 text-slate-500 dark:text-[#94A3B8]">
                    Entidades diretas:
                  </dt>
                  <dd className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                    {preview.counts.direct}
                  </dd>
                </div>
                <div className="flex items-baseline gap-x-3">
                  <dt className="w-36 shrink-0 text-slate-500 dark:text-[#94A3B8]">
                    Em cascata (Movimentações):
                  </dt>
                  <dd className="font-mono text-lg font-bold text-rose-700 dark:text-rose-300">
                    {preview.counts.cascade}
                  </dd>
                </div>
              </dl>
            </section>

            <div className="mt-2 rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-4 py-3 text-center text-sm text-rose-700 dark:text-[#FB7185]">
              <p>
                {preview.warningSegments.map((segment) => {
                  const key = `${segment.emphasis ? 'strong' : 'plain'}-${segment.text}`
                  return segment.emphasis ? (
                    <strong key={key} className="font-semibold">
                      {segment.text}
                    </strong>
                  ) : (
                    <span key={key}>{segment.text}</span>
                  )
                })}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('scope')
                  setSelectedScope(null)
                  setPreview(null)
                  setError(null)
                }}
                disabled={isBusy}
                className="flex-1 rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isBusy}
                className="flex-1 rounded-lg bg-rose-600 dark:bg-[#FB7185] px-4 py-2 text-sm font-semibold text-white dark:text-[#0B1120] transition hover:bg-rose-500 dark:hover:bg-[#FDA4AF] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy
                  ? 'Executando…'
                  : `Confirmar Reset ${RESET_SCOPE_LABELS[selectedScope!]}`}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#334155]">
              <button
                type="button"
                onClick={handleExportBackup}
                disabled={isBusy || isExportingBackup}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ToolboxToolIcon className="h-4 w-4">
                  {BACKUP_TOOL_ICON}
                </ToolboxToolIcon>
                <span>
                  {isExportingBackup
                    ? 'Exportando backup…'
                    : 'Exportar backup antes'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
