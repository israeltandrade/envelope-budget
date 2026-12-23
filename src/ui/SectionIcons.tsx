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

export function HandMoneyBag({ className }: { className?: string }) {
  return (
    <SectionIcon className={className}>
      {/* Gargalo/laço da sacola (dois flancos abertos no topo) */}
      <path d="M9.5 5.5C8.8 4.5 7.9 3.9 6.9 3.5" />
      <path d="M14.5 5.5c0.7-1 1.6-1.6 2.6-2" />
      {/* Corpo da sacola, do gargalo ao fundo */}
      <path d="M9.5 5.5C7.2 7.3 6 9.8 6 12.3c0 3.3 2.7 4.5 6 4.5s6-1.2 6-4.5c0-2.5-1.2-5-3.5-6.8Z" />
      {/* Cifrão curto: haste vertical e curva S sobre o corpo */}
      <path d="M12 8.6v4.9" />
      <path d="M13.2 9.8C13.2 9.3 12.6 9.2 12 9.2C11.4 9.2 10.8 9.3 10.8 9.8C10.8 10.5 11.5 11 12 11C12.5 11 13.2 11.5 13.2 12.2C13.2 12.7 12.6 12.8 12 12.8C11.4 12.8 10.8 12.7 10.8 12.2" />
      {/* Mão segurando o corpo: palma sob a sacola e dedos */}
      <path d="M7 18.6c.7 2.3 2.6 3.1 5 3.1s4.3-.8 5-3.1" />
      <path d="M10 19.6v1.7" />
      <path d="M14 19.6v1.7" />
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
