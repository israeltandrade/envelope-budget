import 'fake-indexeddb/auto'

import { afterEach, describe, expect, it } from 'vitest'

import { DATABASE_SCHEMA_VERSION, EnvelopeBudgetDatabase } from './database'

describe('DATABASE_SCHEMA_VERSION vs declaração do banco', () => {
  let db: EnvelopeBudgetDatabase | null = null

  afterEach(async () => {
    if (db !== null) {
      await db.delete()
      db = null
    }
  })

  it('coincide com a última versão declarada em EnvelopeBudgetDatabase (sem drift)', async () => {
    db = new EnvelopeBudgetDatabase(`envelope-budget-schema-test-${Date.now()}`)
    await db.open()

    expect(db.verno).toBe(DATABASE_SCHEMA_VERSION)
  })
})
