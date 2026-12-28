import { beforeEach, describe, expect, it } from 'vitest'

import { TOOLBOX_NOTE_MAX_LENGTH } from '../domain/toolbox-note'
import { InMemoryToolboxNoteRepository } from '../test/in-memory-repositories'
import { ToolboxNotesService } from './toolbox-notes-service'

describe('ToolboxNotesService (Seam A)', () => {
  let repo: InMemoryToolboxNoteRepository
  let service: ToolboxNotesService

  beforeEach(() => {
    repo = new InMemoryToolboxNoteRepository()
    service = new ToolboxNotesService(repo)
  })

  it('returns an empty string when no note is stored', async () => {
    await expect(service.get('general')).resolves.toBe('')
    await expect(repo.get('general')).resolves.toBeUndefined()
  })

  it('stores and reads back a note', async () => {
    await service.set('general', 'reunião na terça')

    await expect(service.get('general')).resolves.toBe('reunião na terça')
  })

  it('trims the ends while preserving internal newlines', async () => {
    await service.set('tab/plan', '  linha um\nlinha dois  \n ')

    await expect(service.get('tab/plan')).resolves.toBe('linha um\nlinha dois')
  })

  it('caps the body at the maximum length', async () => {
    const body = 'x'.repeat(TOOLBOX_NOTE_MAX_LENGTH + 500)

    const stored = await service.set('general', body)

    expect(stored).toHaveLength(TOOLBOX_NOTE_MAX_LENGTH)
    await expect(service.get('general')).resolves.toHaveLength(
      TOOLBOX_NOTE_MAX_LENGTH,
    )
  })

  it('discards empty and whitespace-only bodies (removes the row)', async () => {
    await service.set('general', 'conteúdo')
    const result = await service.set('general', '   \n  ')

    expect(result).toBeNull()
    await expect(repo.get('general')).resolves.toBeUndefined()
    await expect(service.get('general')).resolves.toBe('')
  })

  it('last-write-wins: a later set replaces the earlier value', async () => {
    await service.set('tab/plan', 'antiga')
    await service.set('tab/plan', 'nova')

    await expect(service.get('tab/plan')).resolves.toBe('nova')
    await expect(repo.listAll()).resolves.toEqual([
      { key: 'tab/plan', text: 'nova' },
    ])
  })

  it('lists all stored notes', async () => {
    await service.set('general', 'g')
    await service.set('tab/plan', 't')

    const all = (await service.listAll()).sort((a, b) =>
      a.key.localeCompare(b.key),
    )

    expect(all).toEqual([
      { key: 'general', text: 'g' },
      { key: 'tab/plan', text: 't' },
    ])
  })

  it('removes a note outright', async () => {
    await service.set('general', 'x')

    await service.remove('general')

    await expect(repo.get('general')).resolves.toBeUndefined()
  })
})
