import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Hover opens the hint after a short pause; a click pins it immediately. */
const HOVER_DELAY_MS = 700
const VIEWPORT_MARGIN = 8
const MAX_POPOVER_WIDTH_PX = 640

interface InfoPopoverProps {
  /** Accessible name of the trigger button, e.g. "Sobre Movimentações". */
  label: string
  /** Content inside the trigger button (icon or sigla). */
  trigger: ReactNode
  /** Classes of the trigger button. */
  triggerClassName: string
  children: ReactNode
}

interface Position {
  top: number
  left: number
}

/**
 * Shared hover/click help popover. The trigger is a button; hovering opens
 * after a short pause, clicking pins it, and Escape or a click outside
 * closes it. The callout is rendered in a portal with fixed positioning so
 * triggers inside scrolling tables are never clipped by the table overflow.
 */
export function InfoPopover({
  label,
  trigger,
  triggerClassName,
  children,
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [position, setPosition] = useState<Position | null>(null)
  const rootRef = useRef<HTMLSpanElement>(null)
  const hoverTimer = useRef<number | null>(null)

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current)
      hoverTimer.current = null
    }
  }, [])

  useEffect(() => clearHoverTimer, [clearHoverTimer])

  const close = useCallback(() => {
    clearHoverTimer()
    setOpen(false)
    setPinned(false)
  }, [clearHoverTimer])

  const updatePosition = useCallback(() => {
    const rect = rootRef.current?.getBoundingClientRect()
    if (rect === undefined) {
      return
    }

    const width = Math.min(
      MAX_POPOVER_WIDTH_PX,
      window.innerWidth - VIEWPORT_MARGIN * 2,
    )
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, window.innerWidth - VIEWPORT_MARGIN - width),
    )

    setPosition({ top: rect.bottom + VIEWPORT_MARGIN, left })
  }, [])

  useEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }

    updatePosition()
    window.addEventListener('resize', close)
    // A fixed callout anchored to a scrolling table would drift; close it.
    window.addEventListener('scroll', close, true)

    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open, close, updatePosition])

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

  const popover =
    open && position !== null
      ? createPortal(
          <div
            role="note"
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              maxWidth: `min(${MAX_POPOVER_WIDTH_PX / 16}rem, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`,
            }}
            className="z-30 max-h-[70vh] w-max space-y-1 overflow-y-auto rounded-xl border border-sky-200 dark:border-[#38BDF8]/40 bg-sky-50 dark:bg-[#38BDF8]/10 px-3 py-2 text-sm font-normal leading-relaxed text-sky-900 dark:text-[#E2E8F0] shadow-lg"
          >
            {children}
          </div>,
          document.body,
        )
      : null

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the wrapper is the hover area for the hint; the button inside is the interactive element
    <span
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
        className={triggerClassName}
      >
        {trigger}
      </button>
      {popover}
    </span>
  )
}
