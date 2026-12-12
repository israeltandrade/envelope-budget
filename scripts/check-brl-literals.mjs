/**
 * Deterministic check (retro post-#17): test expectations on BRL amounts
 * must derive the expected string with formatBRL(cents) instead of
 * hand-computed "R$ ..." literals — hand math drifts (an off-by-100
 * literal was caught by the suite during #9).
 *
 * Bans numeric BRL literals in test files. src/domain/money.test.ts is
 * exempt: it tests the formatter itself, so literals are the subject.
 *
 * Run: npm run check:brl
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

// Numeric BRL literal: "R$" followed by digits (optionally separated by
// spaces, dots, commas). Plain "R$" mentions (e.g. docs in comments) pass.
const PATTERN = /R\$\s*\d/

const exemptFiles = new Set([path.join('src', 'domain', 'money.test.ts')])

const tracked = execFileSync('git', ['ls-files'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\n')
  .filter(
    (file) =>
      /\.test\.(ts|tsx)$/.test(file) && !exemptFiles.has(path.normalize(file)),
  )

const offenders = []
for (const file of tracked) {
  const contents = await import('node:fs').then((fs) =>
    fs.promises.readFile(path.join(root, file), 'utf8'),
  )
  contents.split('\n').forEach((line, index) => {
    if (PATTERN.test(line)) {
      offenders.push(`${file}:${index + 1}: ${line.trim()}`)
    }
  })
}

if (offenders.length > 0) {
  console.error(
    [
      'BRL literals found in test expectations.',
      'Derive the expected string with formatBRL(cents) (src/domain/money.ts)',
      'instead of hand-computed "R$ ..." literals:',
      '',
      ...offenders.map((entry) => `  ${entry}`),
      '',
    ].join('\n'),
  )
  process.exit(1)
}

console.log(`check:brl OK (${tracked.length} test files scanned)`)
