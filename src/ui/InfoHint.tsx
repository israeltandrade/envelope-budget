import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

interface InfoHintProps {
  /** Accessible name of the trigger button, e.g. "Sobre Movimentações". */
  label: string
  children: ReactNode
}

/** Hover opens the hint after a short pause; a click pins it immediately. */
const HOVER_DELAY_MS = 700

/**
 * A small "i" trigger next to a title that opens a floating sky-blue
 * callout. Keeps long explanations out of the page body while staying
 * reachable: hover briefly, toggle by click or Enter/Space, close by
 * clicking outside or pressing Escape.
 *
 * The icon is an inline SVG so the dot and stem always sit in the same
 * place, regardless of the font metrics of the surrounding title.
 */
export function InfoHint({ label, children }: InfoHintProps) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const hoverTimer = useRef<number | null>(null)

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current)
      hoverTimer.current = null
    }
  }, [])

  useEffect(() => clearHoverTimer, [clearHoverTimer])

  function close() {
    clearHoverTimer()
    setOpen(false)
    setPinned(false)
  }

  useEffect(() => {
    if (!open) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        close()
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
    // biome-ignore lint/correctness/useExhaustiveDependencies: close only touches stable setters and clearHoverTimer
  }, [open, close])

  function handleMouseEnter() {
    if (open) {
      return
    }

    clearHoverTimer()
    hoverTimer.current = window.setTimeout(() => {
      setOpen(true)
      setPinned(false)
    }, HOVER_DELAY_MS)
  }

  function handleMouseLeave() {
    clearHoverTimer()
    if (open && !pinned) {
      setOpen(false)
    }
  }

  function handleClick() {
    clearHoverTimer()
    if (!open) {
      setOpen(true)
      setPinned(true)
      return
    }

    // Hover-opened hints are pinned by the first click; a pinned hint
    // closes on the next one.
    if (!pinned) {
      setPinned(true)
      return
    }

    close()
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the wrapper is the hover area for the hint; the button inside stays the interactive element
    <div
      ref={rootRef}
      className="relative inline-flex"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={handleClick}
        className="inline-flex h-4 w-4 translate-y-px items-center justify-center rounded-full text-slate-600 transition hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="h-3.5 w-3.5"
          fill="none"
        >
          <circle
            cx="8"
            cy="8"
            r="6.75"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
          <path
            d="M8 7.25v4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="note"
          className="absolute left-0 top-full z-30 mt-2 max-h-[70vh] w-max max-w-[min(40rem,calc(100vw-2rem))] space-y-1 overflow-y-auto rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-normal leading-relaxed text-sky-900 shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  )
}
