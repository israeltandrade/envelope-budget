import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BACKUP_SCHEMA_VERSION } from '../../application/backup-constants'
import { DATABASE_SCHEMA_VERSION } from '../../infra/database'
import { TauriRuntimeInfoAdapter } from './tauri-runtime-info-adapter'

const repoRoot = resolve(__dirname, '../../..')

describe('TauriRuntimeInfoAdapter (RuntimeInfoPort — tauri)', () => {
  it('exposes the triple versioning and the tauri environment', () => {
    const info = new TauriRuntimeInfoAdapter().getInfo()

    expect(info).toEqual({
      appVersion: JSON.parse(
        readFileSync(resolve(repoRoot, 'package.json'), 'utf-8'),
      ).version,
      databaseSchemaVersion: DATABASE_SCHEMA_VERSION,
      backupSchemaVersion: BACKUP_SCHEMA_VERSION,
      environment: 'tauri',
    })
  })
})
