import type { ReactNode } from 'react'

import { Dialog } from './Dialog'
import { useRuntimeInfo } from './runtimeInfoContext'
import { ToolboxToolIcon } from './toolboxTools'
import type { RuntimeInfo } from '../runtime/ports'

const DIAGNOSTIC_ICON: ReactNode = (
  <path d="M12 9v4m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
)

interface DiagnosticDialogProps {
  /** Controla se o diálogo está aberto. */
  isOpen: boolean
  /** Callback ao fechar o diálogo. */
  onClose: () => void
}

const LABELS: readonly { key: keyof RuntimeInfo; label: string }[] = [
  { key: 'appVersion', label: 'Versão do aplicativo' },
  { key: 'environment', label: 'Ambiente de execução' },
  { key: 'databaseSchemaVersion', label: 'Versão do schema do banco' },
  { key: 'backupSchemaVersion', label: 'Versão do schema de backup' },
]

/**
 * Diálogo modal de diagnóstico para a toolbar compacta. Expõe o triplo
 * versionamento + ambiente vindos exclusivamente do `RuntimeInfoPort`
 * (fonte única). Renderiza `null` sem o provider (testes isolados não
 * montam o diálogo). Porta `createPortal` — só monta no DOM quando `isOpen`.
 */
export function DiagnosticDialog({ isOpen, onClose }: DiagnosticDialogProps) {
  const runtimeInfo = useRuntimeInfo()
  const info = runtimeInfo?.getInfo() ?? null

  if (info === null) return null

  return (
    <Dialog
      id="diagnostic-dialog"
      open={isOpen}
      onClose={onClose}
      title="Painel de diagnóstico"
      className="max-w-sm"
      skipAutoFocus
    >
      <div className="flex items-center gap-2 mb-4">
        <ToolboxToolIcon className="h-5 w-5 shrink-0 text-slate-600 dark:text-[#94A3B8]">
          {DIAGNOSTIC_ICON}
        </ToolboxToolIcon>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Informações de runtime
        </h3>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {LABELS.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              {label}
            </dt>
            <dd className="mt-0.5 text-sm font-mono text-slate-900 dark:text-[#F8FAFC] break-all">
              {info[key]}
            </dd>
          </div>
        ))}
      </dl>

      <details className="mt-6 rounded-lg border border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B]">
        <summary className="flex items-center justify-between px-3 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] cursor-pointer list-none">
          <span>Detalhes técnicos (JSON)</span>
        </summary>
        <pre className="px-3 pb-3 overflow-x-auto text-xs font-mono text-slate-600 dark:text-[#94A3B8]">
          {JSON.stringify(info, null, 2)}
        </pre>
      </details>
    </Dialog>
  )
}
