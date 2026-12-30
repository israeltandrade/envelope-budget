import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { scanTauriBoundary, type BoundaryFile } from './tauri-boundary'

/**
 * A própria guarda e seu scanner contêm os padrões que detectam (`@tauri-apps/`
 * e `__TAURI__`) por necessidade; são os únicos arquivos isentos. Exclui
 * também node_modules/dist (não existem sob src/, mas a varredura se guarda).
 */
const GUARDED_EXCLUDED_DIRS = new Set(['node_modules', 'dist'])
const GUARDED_EXCLUDED_FILES = new Set([
  'src/test/arch/tauri-boundary.ts',
  'src/test/arch/tauri-boundary.test.ts',
])

function readFrontendFiles(): BoundaryFile[] {
  const root = dirname(
    dirname(dirname(dirname(fileURLToPath(import.meta.url)))),
  )
  const srcDir = join(root, 'src')
  const entries = readdirSync(srcDir, { recursive: true, withFileTypes: true })
  const files: BoundaryFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    // Dirents com `recursive` trazem `parentPath` + `name` (basename);
    // normaliza para o caminho relativo ao repo (ex.: `src/domain/money.ts`).
    const rel = relative(root, join(entry.parentPath, entry.name)).replace(
      /\\/g,
      '/',
    )
    if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) continue
    if (GUARDED_EXCLUDED_FILES.has(rel)) continue
    if (GUARDED_EXCLUDED_DIRS.has(dirname(rel))) continue
    files.push({ path: rel, content: readFileSync(join(root, rel), 'utf8') })
  }
  return files
}

describe('tauri boundary scanner (ticket #187)', () => {
  it('detects an import from @tauri-apps/* in memory', () => {
    const violations = scanTauriBoundary([
      {
        path: 'src/fake/bridge.ts',
        content: [
          "import { invoke } from '@tauri-apps/api/core'",
          '',
          'export async function ping() {',
          '  return invoke<string>("app_ping")',
          '}',
        ].join('\n'),
      },
    ])

    expect(violations).toHaveLength(1)
    expect(violations[0]).toMatchObject({
      path: 'src/fake/bridge.ts',
      line: 1,
      kind: 'tauri-import',
    })
  })

  it('flags nothing for legitimate frontend code (no false positive)', () => {
    const violations = scanTauriBoundary([
      {
        path: 'src/application/plan-service.ts',
        content: [
          "import { db } from '../infra/db'",
          '',
          'export async function fetchEnvelopes() {',
          '  return db.envelopes.orderBy("name").toArray()',
          '}',
        ].join('\n'),
      },
      {
        path: 'src/ui/BackupPage.tsx',
        content: [
          "import { useState } from 'react'",
          '',
          'export function BackupPage() {',
          '  const [busy, setBusy] = useState(false)',
          '  return <button disabled={busy}>Exportar</button>',
          '}',
        ].join('\n'),
      },
      // Menciona "tauri" em comentário/doc sem import nem global: permitido.
      {
        path: 'src/ui/README.ts',
        content: 'export const note = "ver ADR 0016 sobre Tauri desktop"\n',
      },
    ])

    expect(violations).toEqual([])
  })

  it('detects a window.__TAURI__ global reference in memory', () => {
    const violations = scanTauriBoundary([
      {
        path: 'src/fake/escape-hatch.ts',
        content: [
          'export async function ping() {',
          '  return window.__TAURI__.core.invoke("app_ping")',
          '}',
        ].join('\n'),
      },
    ])

    expect(violations).toHaveLength(1)
    expect(violations[0]).toMatchObject({
      path: 'src/fake/escape-hatch.ts',
      line: 2,
      kind: 'tauri-global',
    })
  })

  it('reports one violation per offending line, not per file', () => {
    const violations = scanTauriBoundary([
      {
        path: 'src/fake/two-kinds.ts',
        content: [
          "import { invoke } from '@tauri-apps/api/core'",
          '',
          'export async function escapeHatch() {',
          '  return window.__TAURI__.core.invoke("app_ping")',
          '}',
        ].join('\n'),
      },
    ])

    expect(violations).toHaveLength(2)
    expect(violations.map((v) => [v.line, v.kind])).toEqual([
      [1, 'tauri-import'],
      [4, 'tauri-global'],
    ])
  })
})

describe('frontend boundary guard: zero Tauri no app (ticket #187)', () => {
  it('varre src/** e encontra zero import @tauri-apps/* e zero window.__TAURI__', () => {
    const files = readFrontendFiles()
    expect(files.length).toBeGreaterThan(0)
    expect(scanTauriBoundary(files)).toEqual([])
  })
})
