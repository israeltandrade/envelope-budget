/**
 * Guarda estática de fronteira — zero Tauri no frontend (ticket #187, spec #185).
 *
 * Função pura: recebe (caminho, conteúdo) e devolve violações. Nenhuma API do
 * Tauri pode aparecer no código do app: nem import `@tauri-apps/*`, nem
 * referências ao global `window.__TAURI__`. O runtime Tauri fica na Fase 2 e,
 * quando existir, só o composition root poderá importá-lo.
 */

/**
 * Fase 2 (evolução da regra, spec #185 / ADRs 0015–0021): quando o runtime
 * Tauri for criado, o import de `@tauri-apps/*` passa a ser permitido **apenas
 * no composition root** (`src/main.tsx`), que injeta a API na infra (envelope
 * do runtime). A regra muda de "zero ocorrências" para "zero ocorrências fora
 * de uma allowlist de um caminho" — o scanner continua puro; quem muda é a
 * política passada a ele, e a guarda testa a política vigente.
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
 * via `globalThis`), reservado ao runtime Tauri.
 */
const TAURI_GLOBAL = /__TAURI__/

export function scanTauriBoundary(
  files: readonly BoundaryFile[],
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = []
  for (const file of files) {
    const lines = file.content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (line === undefined) continue
      const kind = TAURI_IMPORT.test(line)
        ? 'tauri-import'
        : TAURI_GLOBAL.test(line)
          ? 'tauri-global'
          : undefined
      if (!kind) continue
      violations.push({
        path: file.path,
        line: i + 1,
        kind,
        snippet: line.trim(),
      })
    }
  }
  return violations
}
