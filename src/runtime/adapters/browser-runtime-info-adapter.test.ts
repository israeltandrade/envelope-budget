import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BACKUP_SCHEMA_VERSION } from '../../application/backup-constants'
import { DATABASE_SCHEMA_VERSION } from '../../infra/database'
import { BrowserRuntimeInfoAdapter } from './browser-runtime-info-adapter'

const repoRoot = resolve(__dirname, '../../..')

function packageJsonVersion(): string {
  return JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf-8'))
    .version as string
}

function tauriManifestVersion(): string {
  return JSON.parse(
    readFileSync(resolve(repoRoot, 'src-tauri/tauri.conf.json'), 'utf-8'),
  ).version as string
}

describe('BrowserRuntimeInfoAdapter (RuntimeInfoPort — web)', () => {
  it('exposes the triple versioning and the web environment', () => {
    const info = new BrowserRuntimeInfoAdapter().getInfo()

    expect(info).toEqual({
      appVersion: packageJsonVersion(),
      databaseSchemaVersion: DATABASE_SCHEMA_VERSION,
      backupSchemaVersion: BACKUP_SCHEMA_VERSION,
      environment: 'web',
    })
  })

  it('sanity check: app version is the single source shared with the native manifest', () => {
    expect(packageJsonVersion()).toBe(tauriManifestVersion())

    const info = new BrowserRuntimeInfoAdapter().getInfo()
    expect(info.appVersion).toBe(packageJsonVersion())
  })
})
