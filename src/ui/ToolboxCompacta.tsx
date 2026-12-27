// no-op compatibility shim

export const COMPACT_TOOLBOX_POPOVER_ID = 'toolbox-compacto'
export const COMPACT_NOTE_DIALOG_ID = 'toolbox-compacto-nota'

export interface ToolboxCompactaProps {
  activeTabLabel: string
  activeSectionLabel: string | null
}

/**
 * Compatibilidade: o acesso compacto à Toolbox foi unificado no
 * `SectionNavigator` (footer único). Este componente permanece como
 * no-op para não quebrar as importações existentes.
 */
export function ToolboxCompacta(_props: ToolboxCompactaProps) {
  return null
}
