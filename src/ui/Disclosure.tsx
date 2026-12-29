import type { CSSProperties, DetailsHTMLAttributes, ReactNode } from 'react'
import { SECTION_SCROLL_MARGIN_TOP } from './sectionNavigation'
import { useViewportProfile } from './useViewportProfile'

interface DisclosureProps {
  /** Title of the section (without count) */
  title: string
  /** Optional subtitle/hint under the title */
  hint?: ReactNode
  /** Optional count badge appended to the title */
  count?: number
  /** Content revealed when open */
  children: ReactNode
  /** Whether the section starts expanded (default: true for plan summary) */
  defaultOpen?: boolean
  /** Unique id for the summary element (for aria-controls) */
  id?: string
  /** Additional className for the container section */
  className?: string
  /** Additional inline style merged with the section anchor offset */
  style?: CSSProperties
  /** Optional aria-label for the content section (when title is not descriptive enough) */
  ariaLabel?: string
  /**
   * Optional action rendered as a strip inside the collapsible body, below
   * the header and above the content; collapsing the section hides it.
   */
  action?: ReactNode
  /** Optional adornment rendered inline next to the title (e.g. InfoHint). */
  titleAdornment?: ReactNode
  /**
   * Quando o Modo foco está ligado, oculta a seção visualmente sem removê-la
   * do DOM (sem `display:none`, que distorceria medições de folga final).
   * Fica inacessível ao pointer e aos leitores de tela.
   */
  visuallyHidden?: boolean
}

/**
 * Reusable disclosure (collapsible section) using native <details>/<summary>.
 * Toggle with fixed-width background, "Mostrar"/"Ocultar" labels, chevron icon.
 * Uncontrolled <details> with defaultOpen, CSS group-open for toggle — no flickering.
 */
export function Disclosure({
  title,
  hint,
  count,
  children,
  defaultOpen = true,
  id,
  className,
  style,
  ariaLabel,
  action,
  titleAdornment,
  visuallyHidden = false,
}: DisclosureProps) {
  const { isShort } = useViewportProfile()
  const summaryId = id ? `${id}-summary` : undefined
  const contentId = id ? `${id}-content` : undefined

  // `open` seeds the native state: React only rewrites the attribute when
  // the prop changes, so toggling the <details> by hand still works.
  const detailsProps: DetailsHTMLAttributes<HTMLDetailsElement> = {
    className: 'group',
    open: defaultOpen,
  }

  const sectionStyle: CSSProperties = {
    ...style,
    scrollMarginTop: SECTION_SCROLL_MARGIN_TOP,
    ...(visuallyHidden
      ? {
          // Oculta visualmente sem `display:none` (que distorceria
          // `contentBottom` e as medições de folga final de
          // `useTrailingSectionSpace`): permanece no fluxo, sem opacidade,
          // inacessível ao pointer e aos leitores de tela.
          opacity: 0,
          visibility: 'hidden',
          pointerEvents: 'none',
        }
      : {}),
  }

  return (
    <section
      data-section-id={id}
      style={sectionStyle}
      className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] shadow-sm transition-opacity duration-150 ease-out motion-reduce:transition-none ${visuallyHidden ? 'hidden' : ''} ${className ?? ''}`}
    >
      <details {...detailsProps}>
        <summary
          id={summaryId}
          aria-controls={contentId}
          className={`cursor-pointer list-none px-5 ${isShort ? 'py-3' : 'py-4'} transition hover:bg-slate-50 dark:hover:bg-[#1E293B] flex flex-wrap items-center justify-between gap-2`}
        >
          <div className="flex flex-1 items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC] truncate tabular-nums">
                  {title}
                  {count !== undefined ? ` (${count})` : ''}
                </h3>
                {titleAdornment}
              </div>
              {hint && (
                <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A3B8] whitespace-pre-line tabular-nums">
                  {hint}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#E2E8F0] transition group-hover:bg-slate-200 dark:group-hover:bg-[#334155] group-focus-within:ring-2 group-focus-within:ring-slate-600 shrink-0 min-w-[100px]">
            <span className="group-open:hidden">Mostrar</span>
            <span className="hidden group-open:inline">Ocultar</span>
            <svg
              className="w-4 h-4 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </summary>

        <section
          id={contentId}
          aria-labelledby={ariaLabel ? undefined : summaryId}
          aria-label={ariaLabel}
          className="border-t border-slate-200 dark:border-[#334155]"
        >
          {action !== undefined && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-[#334155] px-5 py-4">
              {action}
            </div>
          )}
          {children}
        </section>
      </details>
    </section>
  )
}
