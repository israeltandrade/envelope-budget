import { describe, expect, it } from 'vitest'

import { resolveToolboxNoteKey } from './toolbox-note-key'

describe('resolveToolboxNoteKey (canonical note key)', () => {
  it('returns the single global key for a general note, ignoring tab/section', () => {
    expect(resolveToolboxNoteKey('general', 'plan', 'income-list')).toBe(
      'general',
    )
    expect(resolveToolboxNoteKey('general', 'backup', null)).toBe('general')
  })

  it('returns a tab-scoped key that ignores the section', () => {
    expect(resolveToolboxNoteKey('tab', 'movements', 'extrato')).toBe(
      'tab/movements',
    )
    expect(resolveToolboxNoteKey('tab', 'dashboard', null)).toBe(
      'tab/dashboard',
    )
  })

  it('returns a section key scoped to the tab when a section is active', () => {
    expect(resolveToolboxNoteKey('section', 'plan', 'income-list')).toBe(
      'section/plan/income-list',
    )
    expect(resolveToolboxNoteKey('section', 'dashboard', 'alerts')).toBe(
      'section/dashboard/alerts',
    )
  })

  it('returns null for a section note with no active section', () => {
    expect(resolveToolboxNoteKey('section', 'backup', null)).toBeNull()
    expect(resolveToolboxNoteKey('section', 'backup', undefined)).toBeNull()
    expect(resolveToolboxNoteKey('section', 'backup', '')).toBeNull()
  })

  it('never collides across tabs even when two sections share an id', () => {
    const plan = resolveToolboxNoteKey('section', 'plan', 'income-list')
    const dashboard = resolveToolboxNoteKey(
      'section',
      'dashboard',
      'income-list',
    )
    expect(plan).not.toBe(dashboard)
  })
})
