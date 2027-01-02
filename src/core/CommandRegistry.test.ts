import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  CommandRegistry,
  getCommandRegistry,
  setRegistryForTesting,
  type CommandAction,
} from './CommandRegistry'

function createMockCommand(
  overrides: Partial<CommandAction> = {},
): CommandAction {
  return {
    id: 'test.command',
    label: 'Test Command',
    shortcut: { key: 't', ctrl: true },
    description: 'A test command',
    execute: vi.fn(),
    ...overrides,
  }
}

describe('CommandRegistry', () => {
  let registry: CommandRegistry

  beforeEach(() => {
    registry = new CommandRegistry()
    setRegistryForTesting(registry)
  })

  describe('register', () => {
    it('registra um comando com id, label, shortcut e execute', () => {
      const command = createMockCommand()
      registry.register(command)

      expect(registry.get('test.command')).toEqual(command)
    })

    it('lança erro ao registrar comando com ID duplicado', () => {
      const command = createMockCommand()
      registry.register(command)

      expect(() => registry.register(command)).toThrow(
        'CommandRegistry: comando duplicado — id "test.command" já registrado',
      )
    })

    it('lança erro ao registrar dois comandos com o mesmo atalho', () => {
      const cmd1 = createMockCommand({
        id: 'cmd1',
        shortcut: { key: 'b', ctrl: true },
      })
      const cmd2 = createMockCommand({
        id: 'cmd2',
        shortcut: { key: 'b', ctrl: true },
      })

      registry.register(cmd1)

      expect(() => registry.register(cmd2)).toThrow(
        'CommandRegistry: conflito de atalho — "cmd2" e "cmd1" tentam registrar o mesmo atalho: Ctrl+B',
      )
    })

    it('permite atalhos com modificadores diferentes', () => {
      const cmd1 = createMockCommand({
        id: 'cmd1',
        shortcut: { key: 'b', ctrl: true },
      })
      const cmd2 = createMockCommand({
        id: 'cmd2',
        shortcut: { key: 'b', ctrl: true, shift: true },
      })

      registry.register(cmd1)
      registry.register(cmd2)

      expect(registry.get('cmd1')).toBeDefined()
      expect(registry.get('cmd2')).toBeDefined()
    })

    it('não distingue maiúsculas/minúsculas na key do atalho (normalizado para minúscula)', () => {
      const cmd1 = createMockCommand({
        id: 'cmd1',
        shortcut: { key: 'b', ctrl: true },
      })
      const cmd2 = createMockCommand({
        id: 'cmd2',
        shortcut: { key: 'B', ctrl: true },
      })

      registry.register(cmd1)

      // Mesmo atalho (case-insensitive) → conflito
      expect(() => registry.register(cmd2)).toThrow(
        'CommandRegistry: conflito de atalho',
      )
    })
  })

  describe('unregister', () => {
    it('remove comando existente e retorna true', () => {
      const command = createMockCommand()
      registry.register(command)

      expect(registry.unregister('test.command')).toBe(true)
      expect(registry.get('test.command')).toBeUndefined()
    })

    it('retorna false para comando inexistente', () => {
      expect(registry.unregister('nonexistent')).toBe(false)
    })

    it('libera o atalho para novo registro', () => {
      const cmd1 = createMockCommand({
        id: 'cmd1',
        shortcut: { key: 'b', ctrl: true },
      })
      registry.register(cmd1)
      registry.unregister('cmd1')

      const cmd2 = createMockCommand({
        id: 'cmd2',
        shortcut: { key: 'b', ctrl: true },
      })
      expect(() => registry.register(cmd2)).not.toThrow()
    })
  })

  describe('list', () => {
    it('retorna todos os comandos registrados', () => {
      const cmd1 = createMockCommand({ id: 'cmd1', shortcut: { key: '1' } })
      const cmd2 = createMockCommand({ id: 'cmd2', shortcut: { key: '2' } })
      registry.register(cmd1)
      registry.register(cmd2)

      const list = registry.list()
      expect(list).toHaveLength(2)
      expect(list.map((c) => c.id)).toContain('cmd1')
      expect(list.map((c) => c.id)).toContain('cmd2')
    })

    it('retorna array vazio quando nenhum comando registrado', () => {
      expect(registry.list()).toEqual([])
    })
  })

  describe('hasShortcut', () => {
    it('retorna true para atalho registrado', () => {
      registry.register(
        createMockCommand({ shortcut: { key: 's', ctrl: true } }),
      )
      expect(registry.hasShortcut({ key: 's', ctrl: true })).toBe(true)
    })

    it('retorna false para atalho não registrado', () => {
      expect(registry.hasShortcut({ key: 's', ctrl: true })).toBe(false)
    })

    it('distingue modificadores', () => {
      registry.register(
        createMockCommand({ shortcut: { key: 's', ctrl: true } }),
      )
      expect(registry.hasShortcut({ key: 's', ctrl: true, shift: true })).toBe(
        false,
      )
    })
  })

  describe('formatShortcut', () => {
    it('formata atalho simples', () => {
      expect(CommandRegistry.prototype.formatShortcut({ key: 'Escape' })).toBe(
        'Escape',
      )
    })

    it('formata atalho com Ctrl', () => {
      expect(
        CommandRegistry.prototype.formatShortcut({ key: 'b', ctrl: true }),
      ).toBe('Ctrl+B')
    })

    it('formata atalho com Shift', () => {
      expect(
        CommandRegistry.prototype.formatShortcut({ key: 'b', shift: true }),
      ).toBe('Shift+B')
    })

    it('formata atalho com Ctrl+Shift', () => {
      expect(
        CommandRegistry.prototype.formatShortcut({
          key: 'r',
          ctrl: true,
          shift: true,
        }),
      ).toBe('Ctrl+Shift+R')
    })

    it('formata atalho com Alt', () => {
      expect(
        CommandRegistry.prototype.formatShortcut({ key: 'f', alt: true }),
      ).toBe('Alt+F')
    })

    it('formata atalho com Meta (Cmd no Mac)', () => {
      expect(
        CommandRegistry.prototype.formatShortcut({ key: 'k', meta: true }),
      ).toBe('Meta+K')
    })

    it('formata teclas especiais', () => {
      expect(CommandRegistry.prototype.formatShortcut({ key: 'Enter' })).toBe(
        'Enter',
      )
      expect(CommandRegistry.prototype.formatShortcut({ key: 'Tab' })).toBe(
        'Tab',
      )
      expect(CommandRegistry.prototype.formatShortcut({ key: ' ' })).toBe(
        'Space',
      )
      expect(CommandRegistry.prototype.formatShortcut({ key: 'ArrowUp' })).toBe(
        'ArrowUp',
      )
      expect(CommandRegistry.prototype.formatShortcut({ key: 'F1' })).toBe('F1')
    })
  })

  describe('shouldSuppressShortcut (ergonomia)', () => {
    it('retorna false quando nenhum elemento focado', () => {
      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(false)
    })

    it('retorna true quando foco em input', () => {
      const input = document.createElement('input')
      document.body.appendChild(input)
      input.focus()

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(true)

      document.body.removeChild(input)
    })

    it('retorna true quando foco em textarea', () => {
      const textarea = document.createElement('textarea')
      document.body.appendChild(textarea)
      textarea.focus()

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(true)

      document.body.removeChild(textarea)
    })

    it('retorna true quando foco em contenteditable', () => {
      const div = document.createElement('div')
      div.setAttribute('contenteditable', 'true')
      document.body.appendChild(div)
      div.focus()

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(true)

      document.body.removeChild(div)
    })

    it('retorna true durante composição IME', () => {
      const input = document.createElement('input')
      document.body.appendChild(input)
      input.focus()

      const event = new KeyboardEvent('keydown', {
        key: 'b',
        ctrlKey: true,
        isComposing: true,
      })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(true)

      document.body.removeChild(input)
    })

    it('retorna false quando foco em button', () => {
      const button = document.createElement('button')
      document.body.appendChild(button)
      button.focus()

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      expect(CommandRegistry.shouldSuppressShortcut(event)).toBe(false)

      document.body.removeChild(button)
    })
  })

  describe('handleKeyDown (handler global)', () => {
    it('executa comando quando atalho corresponde e não está em campo de edição', () => {
      const execute = vi.fn()
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      const preventDefaultSpy = vi.spyOn(event, 'preventDefault')
      registry.handleKeyDown(event)

      expect(execute).toHaveBeenCalledTimes(1)
      expect(preventDefaultSpy).toHaveBeenCalledTimes(1)
    })

    it('não executa comando quando foco em input', () => {
      const execute = vi.fn()
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const input = document.createElement('input')
      document.body.appendChild(input)
      input.focus()

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      registry.handleKeyDown(event)

      expect(execute).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)

      document.body.removeChild(input)
    })

    it('não executa comando durante composição IME', () => {
      const execute = vi.fn()
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const input = document.createElement('input')
      document.body.appendChild(input)
      input.focus()

      const event = new KeyboardEvent('keydown', {
        key: 'b',
        ctrlKey: true,
        isComposing: true,
      })
      registry.handleKeyDown(event)

      expect(execute).not.toHaveBeenCalled()

      document.body.removeChild(input)
    })

    it('não executa comando para atalho não registrado', () => {
      const execute = vi.fn()
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const event = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true })
      registry.handleKeyDown(event)

      expect(execute).not.toHaveBeenCalled()
    })

    it('rejeita registro de atalho Escape (reservado para fechar modais)', () => {
      const execute = vi.fn()

      expect(() =>
        registry.register(
          createMockCommand({
            id: 'cmd1',
            shortcut: { key: 'Escape' },
            execute,
          }),
        ),
      ).toThrow(
        'CommandRegistry: atalho reservado — "Escape" não pode ser registrado como comando',
      )
    })

    it('não previne default para Escape (deixar modais consumirem)', () => {
      // Escape não pode ser registrado, mas se pressionado não deve quebrar
      // (handler apenas retorna sem fazer nada)
      const execute = vi.fn()
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const event = new KeyboardEvent('keydown', { key: 'Escape' })
      registry.handleKeyDown(event)

      expect(execute).not.toHaveBeenCalled()
    })

    it('executa comando assíncrono', async () => {
      const execute = vi.fn().mockResolvedValue(undefined)
      registry.register(
        createMockCommand({
          id: 'cmd1',
          shortcut: { key: 'b', ctrl: true },
          execute,
        }),
      )

      const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })
      registry.handleKeyDown(event)

      // Aguarda a promise resolver
      await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(1))
    })
  })

  describe('singleton getCommandRegistry', () => {
    it('retorna a instância configurada', () => {
      const customRegistry = new CommandRegistry()
      setRegistryForTesting(customRegistry)
      expect(getCommandRegistry()).toBe(customRegistry)
    })
  })
})
