import { type ReactNode, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

interface DialogProps {
  /** Unique id for the dialog (used for aria-labelledby) */
  id: string
  /** Dialog title */
  title: string
  /** Optional subtitle under the title (single line, muted) */
  subtitle?: string
  /** Optional full accessible name for the title (keeps main+subtitle label) */
  titleAriaLabel?: string
  /** Optional description under the title */
  description?: string
  /** Dialog content */
  children: ReactNode
  /** Called when the dialog should close (Escape, backdrop click, Cancel) */
  onClose: () => void
  /** Whether the dialog is currently submitting (disables close) */
  isSubmitting?: boolean
  /** Additional className for the dialog panel */
  className?: string
  /** If true, skips auto-focusing the first focusable element */
  skipAutoFocus?: boolean
  /**
   * Controla visibilidade sem desmontar o conteúdo (preserva editor/estado
   * interno enquanto suspenso). Quando falso, o portal fica oculto e os
   * efeitos de foco/scroll/Esc são desligados.
   */
  open?: boolean
}

/**
 * Shared accessible modal dialog shell.
 * - Backdrop with click-to-close
 * - Escape key to close (when not submitting)
 * - Focus trap (auto-focus first focusable element)
 * - aria-modal="true" with aria-labelledby
 * - Fixed centered positioning with max-width
 * - Prevents page shift by preserving scrollbar space
 */
export function Dialog({
  id,
  title,
  subtitle,
  titleAriaLabel,
  description,
  children,
  onClose,
  isSubmitting = false,
  className,
  skipAutoFocus = false,
  open = true,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const previousActiveElement = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return

    // Save the previously focused element to restore on close
    previousActiveElement.current = document.activeElement as HTMLElement

    // Focus the dialog container for accessibility (or first focusable if not skipped)
    if (!skipAutoFocus) {
      // Focus the first focusable element in the dialog
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      focusable?.focus()
    } else {
      // Focus the panel itself for a cleaner initial state
      panelRef.current?.focus()
    }

    document.body.style.overflow = 'hidden'
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
      // Basic focus trap: Tab cycles within dialog
      if (event.key === 'Tab' && panelRef.current) {
        const focusableElements =
          panelRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
          )
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement?.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement?.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
      // Restore focus to the element that opened the dialog
      previousActiveElement.current?.focus()
    }
  }, [open, isSubmitting, onClose, skipAutoFocus])

  function handleBackdropClick(event: React.MouseEvent) {
    if (open && event.target === event.currentTarget && !isSubmitting) {
      onClose()
    }
  }

  // Portal no `<body>`: posiciona o overlay à parte do tree de render, de
  // modo que um antecessor com `transform` (ex.: o grupo do acesso compacto)
  // não vire containing block e colapse a largura/posição do modal.
  return createPortal(
    <div
      hidden={!open}
      aria-hidden={!open || undefined}
      className={
        open
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B1120]/80 p-4'
          : 'hidden'
      }
      onClick={handleBackdropClick}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape' && !isSubmitting) {
          onClose()
        }
      }}
    >
      <div
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open || undefined}
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className={`w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] p-6 shadow-xl dark:border dark:border-[#334155] ${className ?? ''}`}
      >
        <h2
          id={`${id}-title`}
          aria-label={titleAriaLabel}
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] text-left"
        >
          <span
            className="block"
            aria-hidden={titleAriaLabel !== undefined ? 'true' : undefined}
          >
            {title}
          </span>
          {subtitle !== undefined && (
            <span
              className="mt-1.5 block whitespace-nowrap text-xs font-medium text-slate-500 dark:text-[#94A3B8]"
              aria-hidden={titleAriaLabel !== undefined ? 'true' : undefined}
            >
              {subtitle}
            </span>
          )}
        </h2>
        {description && (
          <p className="mt-2 text-sm text-slate-500 dark:text-[#94A3B8] text-left">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>,
    document.body,
  )
}
