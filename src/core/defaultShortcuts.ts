import {
  getCommandRegistry,
  type CommandRegistry,
  type Shortcut,
  type CommandAction,
} from './CommandRegistry'

/**
 * IDs das ações padrão do aplicativo.
 * Usados para registrar, buscar e referenciar comandos.
 */
export const DefaultCommandIds = {
  // Toolbar / Utilidades globais
  BACKUP_OPEN: 'backup.open',
  RESET_OPEN: 'reset.open',

  // Visual / UI
  FOCUS_TOGGLE: 'focus.toggle',
  THEME_TOGGLE: 'theme.toggle',

  // Notas da Toolbox
  NOTE_GENERAL_OPEN: 'note.general.open',
  NOTE_TAB_OPEN: 'note.tab.open',
  NOTE_SECTION_OPEN: 'note.section.open',

  // Navegação (futuro)
  // TAB_NEXT: 'tab.next',
  // TAB_PREVIOUS: 'tab.previous',
} as const

export type DefaultCommandId =
  (typeof DefaultCommandIds)[keyof typeof DefaultCommandIds]

/**
 * Atalhos padrão para as ações principais.
 * Definidos conforme decisão Q9 (CommandRegistry mínimo).
 * Sem remapeamento persistido no MVP.
 */
export const DEFAULT_SHORTCUTS: Record<DefaultCommandId, Shortcut> = {
  [DefaultCommandIds.BACKUP_OPEN]: { key: 'b', ctrl: true, shift: true }, // Ctrl+Shift+B
  [DefaultCommandIds.RESET_OPEN]: { key: 'r', ctrl: true, shift: true }, // Ctrl+Shift+R

  [DefaultCommandIds.FOCUS_TOGGLE]: { key: 'f', ctrl: true }, // Ctrl+F
  [DefaultCommandIds.THEME_TOGGLE]: { key: 'd', ctrl: true }, // Ctrl+D

  [DefaultCommandIds.NOTE_GENERAL_OPEN]: { key: 'g', ctrl: true, shift: true }, // Ctrl+Shift+G
  [DefaultCommandIds.NOTE_TAB_OPEN]: { key: 't', ctrl: true, shift: true }, // Ctrl+Shift+T
  [DefaultCommandIds.NOTE_SECTION_OPEN]: { key: 's', ctrl: true, shift: true }, // Ctrl+Shift+S
}

/**
 * Rótulos padrão para as ações (usados em tooltips, UI).
 */
export const DEFAULT_LABELS: Record<DefaultCommandId, string> = {
  [DefaultCommandIds.BACKUP_OPEN]: 'Abrir Backup',
  [DefaultCommandIds.RESET_OPEN]: 'Abrir Reset',

  [DefaultCommandIds.FOCUS_TOGGLE]: 'Alternar Modo Foco',
  [DefaultCommandIds.THEME_TOGGLE]: 'Alternar Tema Escuro',

  [DefaultCommandIds.NOTE_GENERAL_OPEN]: 'Nota Geral',
  [DefaultCommandIds.NOTE_TAB_OPEN]: 'Nota da Aba',
  [DefaultCommandIds.NOTE_SECTION_OPEN]: 'Nota da Seção',
}

/**
 * Descrições padrão para documentação.
 */
export const DEFAULT_DESCRIPTIONS: Record<DefaultCommandId, string> = {
  [DefaultCommandIds.BACKUP_OPEN]:
    'Abre o modal de Backup (exportar/restaurar)',
  [DefaultCommandIds.RESET_OPEN]: 'Abre o modal de Reset granular',
  [DefaultCommandIds.FOCUS_TOGGLE]:
    'Alterna o Modo Foco (oculta Toolbox e distrações)',
  [DefaultCommandIds.THEME_TOGGLE]: 'Alterna entre tema claro e escuro',
  [DefaultCommandIds.NOTE_GENERAL_OPEN]: 'Abre a nota geral da Toolbox',
  [DefaultCommandIds.NOTE_TAB_OPEN]: 'Abre a nota da aba ativa',
  [DefaultCommandIds.NOTE_SECTION_OPEN]: 'Abre a nota da seção ativa',
}

/**
 * Cria um CommandAction completo para um ID de comando padrão.
 * O callback `execute` deve ser fornecido pelo consumidor (UI).
 */
export function createDefaultCommand(
  id: DefaultCommandId,
  execute: () => void | Promise<void>,
): CommandAction {
  return {
    id,
    label: DEFAULT_LABELS[id],
    shortcut: DEFAULT_SHORTCUTS[id],
    description: DEFAULT_DESCRIPTIONS[id],
    execute,
  }
}

/**
 * Registra todos os comandos padrão no CommandRegistry.
 * Requer que o consumidor forneça os callbacks `execute` para cada ação.
 * Lança erro se houver conflito de atalho.
 */
export function registerDefaultCommands(
  executeMap: Partial<Record<DefaultCommandId, () => void | Promise<void>>>,
  registry: CommandRegistry = getCommandRegistry(),
): void {
  for (const id of Object.values(DefaultCommandIds)) {
    const execute = executeMap[id]
    if (!execute) continue

    const command = createDefaultCommand(id, execute)
    registry.register(command)
  }
}

/**
 * Verifica se todos os atalhos padrão estão livres de conflito no registry.
 * Útil para testes e validação.
 */
export function assertDefaultShortcutsAvailable(
  registry: CommandRegistry = getCommandRegistry(),
): void {
  for (const [id, shortcut] of Object.entries(DEFAULT_SHORTCUTS)) {
    const existing = registry.findCommandByShortcut(shortcut)
    if (existing) {
      throw new Error(
        `Conflito de atalho padrão: "${id}" (${registry.formatShortcut(shortcut)}) ` +
          `já registrado por "${existing.id}"`,
      )
    }
  }
}
