import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { TauriRuntimeInfoAdapter } from './tauri-runtime-info-adapter'

const repoRoot = resolve(__dirname, '../../..')

describe('TauriRuntimeInfoAdapter (RuntimeInfoPort — tauri, stub da Fase 2)', () => {
  it('exposes the triple versioning and the tauri environment', () => {
    const info = new TauriRuntimeInfoAdapter().getInfo()

    expect(info).toEqual({
      appVersion: JSON.parse(
        readFileSync(resolve(repoRoot, 'package.json'), 'utf-8'),
      ).version,
      databaseSchemaVersion: 4,
      backupSchemaVersion: 2,
      environment: 'tauri',
    })
  })
})
