import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CommandRegistry, setRegistryForTesting } from './CommandRegistry'
import {
  DefaultCommandIds,
  DEFAULT_SHORTCUTS,
  DEFAULT_LABELS,
  DEFAULT_DESCRIPTIONS,
  createDefaultCommand,
  registerDefaultCommands,
  assertDefaultShortcutsAvailable,
} from './defaultShortcuts'

describe('defaultShortcuts', () => {
  let registry: CommandRegistry

  beforeEach(() => {
    registry = new CommandRegistry()
    setRegistryForTesting(registry)
  })

  describe('DefaultCommandIds', () => {
    it('define todos os IDs esperados', () => {
      expect(DefaultCommandIds.BACKUP_OPEN).toBe('backup.open')
      expect(DefaultCommandIds.RESET_OPEN).toBe('reset.open')
      expect(DefaultCommandIds.FOCUS_TOGGLE).toBe('focus.toggle')
      expect(DefaultCommandIds.THEME_TOGGLE).toBe('theme.toggle')
      expect(DefaultCommandIds.NOTE_GENERAL_OPEN).toBe('note.general.open')
      expect(DefaultCommandIds.NOTE_TAB_OPEN).toBe('note.tab.open')
      expect(DefaultCommandIds.NOTE_SECTION_OPEN).toBe('note.section.open')
    })
  })

  describe('DEFAULT_SHORTCUTS', () => {
    it('define atalho único para cada comando', () => {
      const shortcuts = Object.values(DEFAULT_SHORTCUTS)
      const uniqueKeys = new Set(shortcuts.map((s) => JSON.stringify(s)))
      expect(uniqueKeys.size).toBe(shortcuts.length)
    })

    it('não tem conflitos entre atalhos padrão', () => {
      // Registra todos no registry e verifica que não lança
      const entries = Object.entries(DEFAULT_SHORTCUTS)
      expect(entries.length).toBe(7)
      for (const [id, shortcut] of entries) {
        registry.register({
          id,
          label: '',
          shortcut,
          execute: vi.fn(),
        })
      }
      expect(registry.list()).toHaveLength(7)
    })

    it('atalhos esperados para Backup e Reset (tickets T3/T4)', () => {
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.BACKUP_OPEN]).toEqual({
        key: 'b',
        ctrl: true,
        shift: true,
      })
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.RESET_OPEN]).toEqual({
        key: 'r',
        ctrl: true,
        shift: true,
      })
    })

    it('atalhos para Focus e Theme', () => {
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.FOCUS_TOGGLE]).toEqual({
        key: 'f',
        ctrl: true,
      })
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.THEME_TOGGLE]).toEqual({
        key: 'd',
        ctrl: true,
      })
    })

    it('atalhos para Notas', () => {
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.NOTE_GENERAL_OPEN]).toEqual({
        key: 'g',
        ctrl: true,
        shift: true,
      })
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.NOTE_TAB_OPEN]).toEqual({
        key: 't',
        ctrl: true,
        shift: true,
      })
      expect(DEFAULT_SHORTCUTS[DefaultCommandIds.NOTE_SECTION_OPEN]).toEqual({
        key: 's',
        ctrl: true,
        shift: true,
      })
    })
  })

  describe('DEFAULT_LABELS', () => {
    it('tem label para cada comando', () => {
      for (const id of Object.values(DefaultCommandIds)) {
        expect(DEFAULT_LABELS[id]).toBeDefined()
        expect(DEFAULT_LABELS[id].length).toBeGreaterThan(0)
      }
    })

    it('labels em português', () => {
      expect(DEFAULT_LABELS[DefaultCommandIds.BACKUP_OPEN]).toBe('Abrir Backup')
      expect(DEFAULT_LABELS[DefaultCommandIds.RESET_OPEN]).toBe('Abrir Reset')
      expect(DEFAULT_LABELS[DefaultCommandIds.FOCUS_TOGGLE]).toBe(
        'Alternar Modo Foco',
      )
      expect(DEFAULT_LABELS[DefaultCommandIds.THEME_TOGGLE]).toBe(
        'Alternar Tema Escuro',
      )
    })
  })

  describe('DEFAULT_DESCRIPTIONS', () => {
    it('tem descrição para cada comando', () => {
      for (const id of Object.values(DefaultCommandIds)) {
        expect(DEFAULT_DESCRIPTIONS[id]).toBeDefined()
        expect(DEFAULT_DESCRIPTIONS[id].length).toBeGreaterThan(0)
      }
    })
  })

  describe('createDefaultCommand', () => {
    it('cria CommandAction completo com execute fornecido', () => {
      const execute = vi.fn()
      const command = createDefaultCommand(
        DefaultCommandIds.BACKUP_OPEN,
        execute,
      )

      expect(command.id).toBe(DefaultCommandIds.BACKUP_OPEN)
      expect(command.label).toBe('Abrir Backup')
      expect(command.shortcut).toEqual({ key: 'b', ctrl: true, shift: true })
      expect(command.description).toBe(
        'Abre o modal de Backup (exportar/restaurar)',
      )
      expect(command.execute).toBe(execute)
    })
  })

  describe('registerDefaultCommands', () => {
    it('registra apenas comandos com execute fornecido', () => {
      const executeBackup = vi.fn()
      const executeReset = vi.fn()

      registerDefaultCommands({
        [DefaultCommandIds.BACKUP_OPEN]: executeBackup,
        [DefaultCommandIds.RESET_OPEN]: executeReset,
      })

      expect(registry.get(DefaultCommandIds.BACKUP_OPEN)).toBeDefined()
      expect(registry.get(DefaultCommandIds.RESET_OPEN)).toBeDefined()
      expect(registry.get(DefaultCommandIds.FOCUS_TOGGLE)).toBeUndefined()
      expect(registry.list()).toHaveLength(2)
    })

    it('executa callbacks corretos', () => {
      const executeBackup = vi.fn()
      registerDefaultCommands({
        [DefaultCommandIds.BACKUP_OPEN]: executeBackup,
      })

      const command = registry.get(DefaultCommandIds.BACKUP_OPEN)!
      command.execute()
      expect(executeBackup).toHaveBeenCalledTimes(1)
    })

    it('lança erro se houver conflito com comando já registrado', () => {
      // Registra um comando que conflita com BACKUP_OPEN (Ctrl+Shift+B)
      registry.register({
        id: 'custom.cmd',
        label: 'Custom',
        shortcut: { key: 'b', ctrl: true, shift: true },
        execute: vi.fn(),
      })

      expect(() =>
        registerDefaultCommands({
          [DefaultCommandIds.BACKUP_OPEN]: vi.fn(),
        }),
      ).toThrow('CommandRegistry: conflito de atalho')
    })

    it('não registra comandos sem execute', () => {
      registerDefaultCommands({})

      expect(registry.list()).toHaveLength(0)
    })
  })

  describe('assertDefaultShortcutsAvailable', () => {
    it('passa quando nenhum atalho padrão está ocupado', () => {
      expect(() => assertDefaultShortcutsAvailable(registry)).not.toThrow()
    })

    it('lança erro quando atalho padrão já está registrado', () => {
      registry.register({
        id: 'other.cmd',
        label: 'Other',
        shortcut: DEFAULT_SHORTCUTS[DefaultCommandIds.BACKUP_OPEN],
        execute: vi.fn(),
      })

      expect(() => assertDefaultShortcutsAvailable(registry)).toThrow(
        'Conflito de atalho padrão: "backup.open"',
      )
    })
  })
})
