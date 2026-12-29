import type { ReactNode } from 'react'

/**
 * Barra de seleção contextual: aparece apenas quando há ao menos um item
 * selecionado. Mostra a contagem (`1 item selecionado` / `N itens
 * selecionados`) e as ações em massa (`Arquivar selecionados` nas seções
 * ativas, `Excluir selecionados` na seção Itens arquivados) mais `Limpar
 * seleção`.
 *
 * Estados de seleção são isolados por seção — cada instância recebe o seu
 * próprio `selectedCount`, `onArchive`, `onDelete` e `onClear`.
 */
export interface SelectionBarProps {
  /** Quantidade de itens selecionados (total global, inclusive outras páginas). */
  selectedCount: number
  /** Label da ação em massa (ex.: "Arquivar selecionados" ou "Excluir selecionados"). */
  actionLabel: string
  /** Dispara a ação em massa sobre os itens selecionados da página atual. */
  onAction: () => void
  /** Zera a seleção e a âncora da seção. */
  onClear: () => void
  /** Quando definido, desabilita o botão de ação em massa. */
  disabled?: boolean
  /** Conteúdo extra renderizado dentro da área de ações (ex.: um diálogo). */
  children?: ReactNode
}

export function SelectionBar({
  selectedCount,
  actionLabel,
  onAction,
  onClear,
  disabled = false,
  children,
}: SelectionBarProps) {
  return (
    <section
      aria-label="Seleção de itens"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] px-5 py-3"
    >
      <p className="text-sm font-medium text-slate-700 dark:text-[#E2E8F0]">
        {selectedCount}{' '}
        {selectedCount === 1 ? 'item selecionado' : 'itens selecionados'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className="rounded-lg border border-rose-200 dark:border-[#FB7185]/40 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {actionLabel}
        </button>
        <button
          type="button"
          onClick={onClear}
          className="rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]"
        >
          Limpar seleção
        </button>
      </div>
      {children !== null && children !== undefined ? (
        <div className="flex items-center gap-2">{children}</div>
      ) : null}
    </section>
  )
}
