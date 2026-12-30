#!/usr/bin/env node
/**
 * Script de verificação: o build web de produção NÃO pode conter referências
 * a @tauri-apps. Execute após `npm run build` (CI/local); sai com código 1 se
 * encontrar qualquer import @tauri-apps/*.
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
