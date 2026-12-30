#!/usr/bin/env node
/**
 * Verification script: web production build must NOT contain @tauri-apps references.
 * Run after `npm run build` in CI/local. Exits 1 if any @tauri-apps/* import is found.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const distDir = join(process.cwd(), 'dist')
const jsFiles = readdirSync(distDir, { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .map((f) => join(distDir, f))

let violations = 0
for (const file of jsFiles) {
  const content = readFileSync(file, 'utf8')
  const matches = content.match(/@tauri-apps\//g)
  if (matches) {
    console.error(
      `❌  ${file}: ${matches.length} referência(s) a @tauri-apps/ encontrada(s)`,
    )
    violations += matches.length
  }
}

if (violations > 0) {
  console.error(
    `\n🚫 FALHA: ${violations} referência(s) a @tauri-apps/ no build web.`,
  )
  console.error('   O build web (npm run build) NÃO deve conter módulos Tauri.')
  console.error(
    '   Use npm run build:tauri para o build que inclui @tauri-apps/*.',
  )
  process.exit(1)
}

console.log('✅ Build web limpo: zero referências a @tauri-apps/')
