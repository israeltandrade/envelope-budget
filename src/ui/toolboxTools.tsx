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

export function ToolboxToolIcon({ children }: { children: ReactNode }) {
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
      className="h-4 w-4 shrink-0"
    >
      {children}
    </svg>
  )
}

/** Título contextual em paridade com a Decisão #33 (Decisão #36). */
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
      return `Nota da seção — ${activeSectionLabel ?? 'Sem seção ativa'}`
  }
}
