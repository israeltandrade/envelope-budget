import { type ReactNode, useEffect, useRef } from 'react'

interface DialogProps {
  /** Unique id for the dialog (used for aria-labelledby) */
  id: string
  /** Dialog title */
  title: string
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
  description,
  children,
  onClose,
  isSubmitting = false,
  className,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const previousActiveElement = useRef<HTMLElement | null>(null)

  useEffect(() => {
    // Save the previously focused element to restore on close
    previousActiveElement.current = document.activeElement as HTMLElement

    // Focus the first focusable element in the dialog
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    focusable?.focus()

    // Prevent body scroll while preserving scrollbar space to avoid page shift
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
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
  }, [isSubmitting, onClose])

  function handleBackdropClick(event: React.MouseEvent) {
    if (event.target === event.currentTarget && !isSubmitting) {
      onClose()
    }
  }

  function handleBackdropKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!isSubmitting) {
        onClose()
      }
    }
  }

  return (
    <button
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={handleBackdropClick}
      onKeyDown={handleBackdropKeyDown}
      type="button"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className={`w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ${className ?? ''}`}
      >
        <h2
          id={`${id}-title`}
          className="text-xl font-bold tracking-tight text-slate-900 text-left"
        >
          {title}
        </h2>
        {description && (
          <p className="mt-2 text-sm text-slate-500 text-left">{description}</p>
        )}
        {children}
      </div>
    </button>
  )
}
