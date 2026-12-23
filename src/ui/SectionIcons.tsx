import type { ComponentType, ReactNode } from 'react'

export type SectionIconComponent = ComponentType<{ className?: string }>

interface IconProps {
  className?: string
  children: ReactNode
}

function SectionIcon({ className = 'h-4 w-4', children }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  )
}

export function Wallet({ className }: { className?: string }) {
  return (
    <SectionIcon className={className}>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </SectionIcon>
  )
}

export function MoneyBag({ className }: { className?: string }) {
  return (
    <SectionIcon className={className}>
      {/* Corpo da sacola: silhueta arredondada com pescoço/gargalo no topo */}
      <path d="M6.5 10.5c0-2.2 1.8-3.5 3.7-4.2L9.5 4h5l-.7 2.3c1.9.7 3.7 2 3.7 4.2v6.5a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-6.5Z" />
      {/* Amarro: linha horizontal que cincha a sacola */}
      <path d="M9 8.5h6" />
      {/* Cifrão: haste vertical + S, legível em 16px */}
      <path d="M12 11.5v5M13.5 12.6a1.5 1.5 0 0 0-1.5-.6h-.4a1.2 1.2 0 0 0 0 2.4h2.8a1.2 1.2 0 0 1 0 2.4H12a1.5 1.5 0 0 1-1.5-.6" />
    </SectionIcon>
  )
}

export function Mail({ className }: { className?: string }) {
  return (
    <SectionIcon className={className}>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </SectionIcon>
  )
}

export function Archive({ className }: { className?: string }) {
  return (
    <SectionIcon className={className}>
      <rect width="20" height="5" x="2" y="3" rx="1" />
      <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </SectionIcon>
  )
}
