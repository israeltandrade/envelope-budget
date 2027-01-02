import type { ReactNode } from 'react'

import type { ToolboxNoteKind } from '../domain/toolbox-note'

/**
 * Casca visual da Toolbox compartilhada entre as três superfícies:
 * coluna lateral (`Toolbox`), acesso compacto no cabeçalho
 * (`ToolboxCompacta`) e a integração de ícones na barra inferior de
 * seções em telas compactas (`SectionNavigator`).
 *
 * É apenas visual: sem tema real, sem persistência e sem serviço.
 */

export const TOOLBOX_NOTE_LABELS: Record<ToolboxNoteKind, string> = {
  general: 'Nota geral',
  tab: 'Nota da aba',
  section: 'Nota da seção',
}

/** Mesmos traços de ícone das grades da Toolbox (SVG 24px, stroke 2). */
export const NOTE_TOOL_ICONS: Record<ToolboxNoteKind, ReactNode> = {
  general: (
    <>
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
      <path d="M15 3v6h6" />
    </>
  ),
  tab: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 9h18" />
    </>
  ),
  section: <path d="M4 6h16M4 12h16M4 18h10" />,
}

export const DARK_TOOL_ICON: ReactNode = (
  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
)

export const BACKUP_TOOL_ICON: ReactNode = (
  <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </>
)

export const DIAGNOSTIC_TOOL_ICON: ReactNode = (
  <path d="M12 9v4m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
)

/** Lixeira: Reset como remoção destrutiva por escopo, não recarga genérica. */
export const RESET_TOOL_ICON: ReactNode = (
  <>
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </>
)

export function ToolboxToolIcon({
  children,
  className = 'h-4 w-4',
}: {
  children: ReactNode
  className?: string
}) {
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
      className={`${className} shrink-0`}
    >
      {children}
    </svg>
  )
}

/**
 * Nome acessível contextual completo de cada Nota (região/dialog/textarea).
 * O visual usa `TOOLBOX_NOTE_LABELS` como título curto + subtítulo abaixo.
 */
export function toolboxNoteTitle(
  note: ToolboxNoteKind,
  activeTabLabel: string,
  activeSectionLabel: string | null,
): string {
  switch (note) {
    case 'general':
      return 'Nota geral'
    case 'tab':
      return `Nota da aba — ${activeTabLabel}`
    case 'section':
      return activeSectionLabel === null
        ? 'Nota da seção'
        : `Nota da seção — ${activeSectionLabel}`
  }
}

/**
 * Subtítulo visual (aba/seção ativa) exibido abaixo do título principal.
 * `null` para a Nota geral, que não tem contexto adicional.
 */
export function toolboxNoteSubtitle(
  note: ToolboxNoteKind,
  activeTabLabel: string,
  activeSectionLabel: string | null,
): string | null {
  switch (note) {
    case 'general':
      return null
    case 'tab':
      return activeTabLabel
    case 'section':
      return activeSectionLabel
  }
}
