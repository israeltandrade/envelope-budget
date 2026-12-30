/**
 * Guarda estática de fronteira — Tauri apenas no composition root (Fase 2, spec #185 / #197).
 *
 * Função pura: recebe (caminho, conteúdo) e devolve violações.
 * - Imports `@tauri-apps/*` são permitidos **apenas** no composition root
 *   (`src/runtime/runtime-detection.ts`) e nos adaptadores Tauri
 *   (`src/runtime/adapters/tauri-*`). Declarações de tipo (`tauri-types.d.ts`)
 *   são isentas explicitamente (não geram código em runtime).
 * - Referências ao global `__TAURI__` (inclui `window.__TAURI__`) são **proibidas em todo o código** —
 *   a detecção de runtime usa a API oficial `isTauri()` de `@tauri-apps/api/core`.
 */

export interface BoundaryFile {
  /** Caminho relativo ao repo, ex.: `src/ui/BackupPage.tsx` (só para relatório). */
  path: string
  content: string
}

export type ViolationKind = 'tauri-import' | 'tauri-global'

export interface BoundaryViolation {
  path: string
  line: number
  kind: ViolationKind
  snippet: string
}

/** Qualquer specifier `@tauri-apps/*` (import estático, dinâmico ou side-effect). */
const TAURI_IMPORT = /@tauri-apps\//
/**
 * O identificador global `__TAURI__` (inclui `window.__TAURI__` e variantes
 * via `globalThis`), reservado ao runtime Tauri — **proibido em todo o código**.
 */
const TAURI_GLOBAL = /__TAURI__/

/**
 * Caminhos permitidos para imports `@tauri-apps/*`:
 * - Composition root: `src/runtime/runtime-detection.ts`
 * - Adaptadores Tauri: `src/runtime/adapters/tauri-*`
 * - Declarações de tipo (sem código em runtime): `src/runtime/tauri-types.d.ts`
 */
const TAURI_ALLOWED_FILES = new Set(['src/runtime/runtime-detection.ts'])
const TAURI_ALLOWED_PREFIXES = ['src/runtime/adapters/tauri-']
const TAURI_ALLOWED_TYPE_DECLARATIONS = new Set([
  'src/runtime/tauri-types.d.ts',
])

function isTauriImportAllowed(filePath: string): boolean {
  if (TAURI_ALLOWED_FILES.has(filePath)) return true
  if (TAURI_ALLOWED_TYPE_DECLARATIONS.has(filePath)) return true
  return TAURI_ALLOWED_PREFIXES.some((prefix) => filePath.startsWith(prefix))
}

export function scanTauriBoundary(
  files: readonly BoundaryFile[],
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = []
  for (const file of files) {
    const lines = file.content.split('\n')
    const importAllowed = isTauriImportAllowed(file.path)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (line === undefined) continue
      // Import Tauri: permitido apenas no composition root e adaptadores Tauri
      if (TAURI_IMPORT.test(line)) {
        if (!importAllowed) {
          violations.push({
            path: file.path,
            line: i + 1,
            kind: 'tauri-import',
            snippet: line.trim(),
          })
        }
        continue
      }
      // Global __TAURI__: proibido em todo o código
      if (TAURI_GLOBAL.test(line)) {
        violations.push({
          path: file.path,
          line: i + 1,
          kind: 'tauri-global',
          snippet: line.trim(),
        })
      }
    }
  }
  return violations
}
