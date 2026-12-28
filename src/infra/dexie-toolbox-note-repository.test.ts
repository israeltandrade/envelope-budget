import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { EnvelopeBudgetDatabase } from './database'
import { DexieToolboxNoteRepository } from './dexie-repositories'

describe('DexieToolboxNoteRepository (Seam C)', () => {
  let counter = 0
  let db: EnvelopeBudgetDatabase
  let name: string
  let repo: DexieToolboxNoteRepository

  beforeEach(() => {
    counter += 1
    name = `envelope-budget-note-test-${counter}`
    db = new EnvelopeBudgetDatabase(name)
    repo = new DexieToolboxNoteRepository(db)
  })

  afterEach(async () => {
    await db.delete()
  })

  it('stores, reads and lists notes', async () => {
    const note = { key: 'tab/plan', text: 'notas da aba plan' }
    await repo.save(note)

    await expect(repo.get('tab/plan')).resolves.toEqual(note)
    await expect(repo.listAll()).resolves.toEqual([note])
  })

  it('upserts an existing key (last-write-wins)', async () => {
    await repo.save({ key: 'general', text: 'v1' })
    await repo.save({ key: 'general', text: 'v2' })

    await expect(repo.get('general')).resolves.toEqual({
      key: 'general',
      text: 'v2',
    })
    await expect(repo.listAll()).resolves.toEqual([
      { key: 'general', text: 'v2' },
    ])
  })

  it('removes a note by key', async () => {
    await repo.save({ key: 'general', text: 'x' })

    await repo.remove('general')

    await expect(repo.get('general')).resolves.toBeUndefined()
    await expect(repo.listAll()).resolves.toEqual([])
  })

  it('persists notes across database connections', async () => {
    await repo.save({ key: 'section/plan/income-list', text: 'persiste' })
    db.close()

    const reopened = new EnvelopeBudgetDatabase(name)
    const reopenedRepo = new DexieToolboxNoteRepository(reopened)

    await expect(reopenedRepo.get('section/plan/income-list')).resolves.toEqual(
      { key: 'section/plan/income-list', text: 'persiste' },
    )

    await reopened.delete()
  })
})
