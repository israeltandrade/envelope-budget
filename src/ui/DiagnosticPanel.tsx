import { useCallback, useEffect } from 'react'

import { useRuntimeInfo } from './runtimeInfoContext'
import type { RuntimeInfo } from '../runtime/ports'

const DRAWER_ID = 'diagnostic-drawer'
const DRAWER_TITLE_ID = 'diagnostic-drawer-title'

interface DiagnosticPanelProps {
  /** Callback ao fechar o painel (Esc ou botão Fechar). */
  onClose: () => void
}

const LABELS: readonly { key: keyof RuntimeInfo; label: string }[] = [
  { key: 'appVersion', label: 'Versão do aplicativo' },
  { key: 'environment', label: 'Ambiente de execução' },
  { key: 'databaseSchemaVersion', label: 'Versão do schema do banco' },
  { key: 'backupSchemaVersion', label: 'Versão do schema de backup' },
]

/**
 * Painel de dados/diagnóstico (drawer não-modal da Toolbox lateral): expõe o
 * triplo versionamento + ambiente vindos exclusivamente do `RuntimeInfoPort`
 * (fonte única). Nenhum número de versão é hardcoded aqui — o painel exibe o
 * que o port retorna (T6). Renderiza `null` sem o provider (superfícies
 * isoladas de teste não montam o painel).
 */
export function DiagnosticPanel({ onClose }: DiagnosticPanelProps) {
  const runtimeInfo = useRuntimeInfo()
  const info = runtimeInfo?.getInfo() ?? null

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    },
    [onClose],
  )

  useEffect(() => {
    if (info === null) return
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [info, handleKeyDown])

  if (info === null) return null

  return (
    <section
      id={DRAWER_ID}
      aria-labelledby={DRAWER_TITLE_ID}
      className="w-full rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] p-4 shadow-sm"
    >
      <div className="relative">
        <h2
          id={DRAWER_TITLE_ID}
          className="min-w-0 pr-16 text-sm font-semibold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
        >
          <span className="block">Painel de diagnóstico</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="absolute right-0 top-0 shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] transition-colors hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-900 dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] motion-reduce:transition-none"
        >
          Fechar
        </button>
      </div>

      <dl className="mt-4 grid gap-3">
        {LABELS.map(({ key, label }) => (
          <div key={key} className="flex items-baseline justify-between gap-3">
            <dt className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              {label}
            </dt>
            <dd className="font-mono text-sm text-slate-900 dark:text-[#F8FAFC]">
              {info[key]}
            </dd>
          </div>
        ))}
      </dl>

      <details className="mt-4 rounded-lg border border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B]">
        <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
          Detalhes técnicos (JSON)
        </summary>
        <pre className="overflow-x-auto px-3 pb-3 font-mono text-xs text-slate-600 dark:text-[#94A3B8]">
          {JSON.stringify(info, null, 2)}
        </pre>
      </details>
    </section>
  )
}
