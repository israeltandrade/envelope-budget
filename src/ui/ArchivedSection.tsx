import type { ReactNode } from 'react'

interface ArchivedSectionProps {
  /** Section title without the count — the count is appended. */
  label: string
  count: number
  /** Text under the title explaining what is inside. */
  hint: string
  /** Identifies the section for assistive technology, when the title
   * alone is not enough. */
  ariaLabel?: string
  children: ReactNode
}

/**
 * The <details> chrome shared by the archived sections of the Extrato,
 * the Plano and the Fontes: collapsed by default, the count in the
 * title, the Mostrar/Ocultar toggle. What goes below the border is the
 * caller's.
 */
export function ArchivedSection({
  label,
  count,
  hint,
  ariaLabel,
  children,
}: ArchivedSectionProps) {
  return (
    <section
      aria-label={ariaLabel}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <details className="group">
        <summary className="cursor-pointer list-none px-5 py-4 transition hover:bg-slate-50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                {label} ({count})
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">{hint}</p>
            </div>
            <span className="text-xs font-medium text-slate-500">
              <span className="group-open:hidden">Mostrar</span>
              <span className="hidden group-open:inline">Ocultar</span>
            </span>
          </div>
        </summary>

        <div className="border-t border-slate-200">{children}</div>
      </details>
    </section>
  )
}
