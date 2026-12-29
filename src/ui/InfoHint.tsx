import type { ReactNode } from 'react'

import { InfoPopover } from './InfoPopover'

interface InfoHintProps {
  /** Accessible name of the trigger button, e.g. "Sobre Movimentações". */
  label: string
  children: ReactNode
}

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
  return (
    <InfoPopover
      label={label}
      triggerClassName="inline-flex h-4 w-4 translate-y-px items-center justify-center rounded-full text-slate-600 dark:text-[#E2E8F0] transition hover:text-slate-900 dark:hover:text-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 dark:focus-visible:ring-[#38BDF8]"
      trigger={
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
      }
    >
      {children}
    </InfoPopover>
  )
}
