/**
 * Representa um atalho de teclado.
 * Ex.: { key: 'b', ctrl: true } → Ctrl+B
 * Ex.: { key: 'Escape' } → Escape
 * Ex.: { key: 'r', ctrl: true, shift: true } → Ctrl+Shift+R
 */
export interface Shortcut {
  key: string
  ctrl?: boolean
  shift?: boolean
  alt?: boolean
  meta?: boolean
}

/**
 * Ação registrada no CommandRegistry.
 */
export interface CommandAction {
  /** Identificador único da ação (ex.: 'backup.open', 'reset.open', 'focus.toggle'). */
  id: string
  /** Rótulo humano para UI/tooltip. */
  label: string
  /** Atalho padrão da ação. */
  shortcut: Shortcut
  /** Descrição opcional para documentação. */
  description?: string
  /** Callback executado quando o atalho é disparado (fora de campos de edição). */
  execute: () => void | Promise<void>
}

/**
 * Registro central de comandos do aplicativo.
 * - Registra ações com atalhos padrão
 * - Detecta conflitos de atalho (dois comandos com mesmo atalho falham explicitamente)
 * - Fornece handler global que respeita ergonomia (foco em input/textarea, IME, Esc em modais)
 */
export class CommandRegistry {
  private commands = new Map<string, CommandAction>()
  private shortcutIndex = new Map<string, string>() // shortcutKey -> commandId

  /**
   * Registra um comando no registry.
   * Lança erro se já existir comando com o mesmo ID ou mesmo atalho,
   * ou se o atalho tentar usar `Escape` (reservado para fechar modais —
   * ergonomia Q9: nunca há comando disputando o Esc).
   */
  register(command: CommandAction): void {
    if (this.commands.has(command.id)) {
      throw new Error(
        `CommandRegistry: comando duplicado — id "${command.id}" já registrado`,
      )
    }

    if (command.shortcut.key.toLowerCase() === 'escape') {
      throw new Error(
        `CommandRegistry: atalho reservado — "Escape" não pode ser registrado como comando ` +
          `(reservado para fechar modais); comando "${command.id}"`,
      )
    }

    const shortcutKey = this.shortcutToKey(command.shortcut)
    if (this.shortcutIndex.has(shortcutKey)) {
      const existingId = this.shortcutIndex.get(shortcutKey)!
      throw new Error(
        `CommandRegistry: conflito de atalho — "${command.id}" e "${existingId}" ` +
          `tentam registrar o mesmo atalho: ${this.formatShortcut(command.shortcut)}`,
      )
    }

    this.commands.set(command.id, command)
    this.shortcutIndex.set(shortcutKey, command.id)
  }

  /**
   * Remove um comando do registry.
   */
  unregister(commandId: string): boolean {
    const command = this.commands.get(commandId)
    if (!command) return false

    const shortcutKey = this.shortcutToKey(command.shortcut)
    this.shortcutIndex.delete(shortcutKey)
    this.commands.delete(commandId)
    return true
  }

  /**
   * Obtém um comando pelo ID.
   */
  get(commandId: string): CommandAction | undefined {
    return this.commands.get(commandId)
  }

  /**
   * Lista todos os comandos registrados.
   */
  list(): readonly CommandAction[] {
    return Array.from(this.commands.values())
  }

  /**
   * Verifica se um atalho está registrado.
   */
  hasShortcut(shortcut: Shortcut): boolean {
    return this.shortcutIndex.has(this.shortcutToKey(shortcut))
  }

  /**
   * Retorna o comando dono de um atalho, se houver.
   */
  findCommandByShortcut(shortcut: Shortcut): CommandAction | undefined {
    const owner = this.shortcutIndex.get(this.shortcutToKey(shortcut))
    if (owner === undefined) return undefined
    return this.commands.get(owner)
  }

  /**
   * Converte um Shortcut para string de chave única.
   * Ordem canônica: ctrl, shift, alt, meta, key.
   */
  private shortcutToKey(shortcut: Shortcut): string {
    const parts: string[] = []
    if (shortcut.ctrl) parts.push('ctrl')
    if (shortcut.shift) parts.push('shift')
    if (shortcut.alt) parts.push('alt')
    if (shortcut.meta) parts.push('meta')
    parts.push(shortcut.key.toLowerCase())
    return parts.join('+')
  }

  /**
   * Formata um atalho para exibição (ex.: "Ctrl+B", "Escape", "Ctrl+Shift+R").
   */
  formatShortcut(shortcut: Shortcut): string {
    const parts: string[] = []
    if (shortcut.ctrl) parts.push('Ctrl')
    if (shortcut.shift) parts.push('Shift')
    if (shortcut.alt) parts.push('Alt')
    if (shortcut.meta) parts.push('Meta')
    parts.push(this.formatKey(shortcut.key))
    return parts.join('+')
  }

  private formatKey(key: string): string {
    const lower = key.toLowerCase()
    // Teclas especiais
    const specialKeys: Record<string, string> = {
      escape: 'Escape',
      enter: 'Enter',
      tab: 'Tab',
      ' ': 'Space',
      backspace: 'Backspace',
      delete: 'Delete',
      arrowup: 'ArrowUp',
      arrowdown: 'ArrowDown',
      arrowleft: 'ArrowLeft',
      arrowright: 'ArrowRight',
      home: 'Home',
      end: 'End',
      pageup: 'PageUp',
      pagedown: 'PageDown',
      insert: 'Insert',
      f1: 'F1',
      f2: 'F2',
      f3: 'F3',
      f4: 'F4',
      f5: 'F5',
      f6: 'F6',
      f7: 'F7',
      f8: 'F8',
      f9: 'F9',
      f10: 'F10',
      f11: 'F11',
      f12: 'F12',
    }
    if (specialKeys[lower]) return specialKeys[lower]
    // Letras/números: maiúscula
    if (key.length === 1) return key.toUpperCase()
    return key
  }

  /**
   * Verifica se o evento deve ser suprimido por ergonomia:
   * - Foco em input/textarea/contenteditable
   * - Composição IME ativa
   */
  static shouldSuppressShortcut(event: KeyboardEvent): boolean {
    const active = document.activeElement
    if (!active) return false

    const tag = active.tagName
    const isInput = tag === 'INPUT' || tag === 'TEXTAREA'
    const isContentEditable = active.getAttribute('contenteditable') === 'true'
    const isComposing = event.isComposing

    return isInput || isContentEditable || isComposing
  }

  /**
   * Handler global de teclado para ser usado em `useEffect` no App.
   * Respeita ergonomia: não dispara atalhos em campos de edição/IME.
   * Escape fecha modais (delegado para modais próprios via stopPropagation).
   */
  handleKeyDown = (event: KeyboardEvent): void => {
    // Ergonomia: suprimir atalhos em campos de edição e durante IME
    if (CommandRegistry.shouldSuppressShortcut(event)) {
      return
    }

    const shortcutKey = this.eventToShortcutKey(event)
    const commandId = this.shortcutIndex.get(shortcutKey)
    if (!commandId) return

    const command = this.commands.get(commandId)
    if (!command) return

    // Escape é especial: modais consomem via stopPropagation
    // Se chegou aqui, nenhum modal consumiu → não fazemos nada (comportamento padrão do browser)
    if (event.key === 'Escape') {
      return
    }

    event.preventDefault()
    void command.execute()
  }

  /**
   * Converte KeyboardEvent para chave de atalho.
   */
  private eventToShortcutKey(event: KeyboardEvent): string {
    const parts: string[] = []
    if (event.ctrlKey) parts.push('ctrl')
    if (event.shiftKey) parts.push('shift')
    if (event.altKey) parts.push('alt')
    if (event.metaKey) parts.push('meta')
    parts.push(event.key.toLowerCase())
    return parts.join('+')
  }
}

/**
 * Instância singleton do CommandRegistry para uso global.
 * Em testes, pode ser substituída via `setRegistryForTesting`.
 */
let registryInstance: CommandRegistry = new CommandRegistry()

export function getCommandRegistry(): CommandRegistry {
  return registryInstance
}

export function setRegistryForTesting(registry: CommandRegistry): void {
  registryInstance = registry
}
