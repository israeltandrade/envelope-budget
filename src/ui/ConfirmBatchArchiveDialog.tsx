import { useEffect, useRef } from 'react'

/**
 * Diálogo de confirmação para arquivamento em lote nas seções ativas
 * (Fontes de saldo, Receitas, Envelopes). Exibe a lista de nomes dos itens
 * selecionados, a descrição do efeito (histórico preservado) e os botões de
 * confirmar/cancelar.
 */
interface ConfirmBatchArchiveDialogProps {
  items: readonly { id: string; name: string }[]
  section: 'fontes' | 'income' | 'envelope'
  isConfirming: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmBatchArchiveDialog({
  items,
  section,
  isConfirming,
  error,
  onCancel,
  onConfirm,
}: ConfirmBatchArchiveDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  const sectionLabel =
    section === 'fontes'
      ? 'Fontes de saldo'
      : section === 'income'
        ? 'Receitas'
        : 'Envelopes'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Arquivar ${items.length} ${items.length === 1 ? 'item' : 'itens'} em ${sectionLabel.toLowerCase()}?`}
        className="max-w-md w-full rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155]"
      >
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
          Arquivar {items.length} {items.length === 1 ? 'item' : 'itens'} em{' '}
          {sectionLabel.toLowerCase()}?
        </h2>

        <p className="mt-3 text-sm text-slate-600 dark:text-[#E2E8F0]">
          Os itens selecionados sairão da lista ativa de{' '}
          <strong className="text-slate-900 dark:text-[#F8FAFC]">
            {sectionLabel}
          </strong>
          , mas o histórico é preservado. Eles poderão ser desarquivados
          posteriormente.
        </p>

        <section className="mt-5 rounded-xl border border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] p-4">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-[#E2E8F0]">
            Itens selecionados ({items.length})
          </h3>
          <ul className="mt-2 space-y-1">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 text-sm text-slate-700 dark:text-[#E2E8F0]"
              >
                <span className="font-medium text-slate-900 dark:text-[#F8FAFC]">
                  {item.name}
                </span>
              </li>
            ))}
          </ul>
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
            disabled={isConfirming}
            className="rounded-lg border border-slate-300 dark:border-[#334155] px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isConfirming ? 'Arquivando…' : 'Arquivar'}
          </button>
        </div>
      </div>
    </div>
  )
}
