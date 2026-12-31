import type { BackupData, EntityKind } from './ports'
import { csvHeaders } from './backup-file'

/**
 * CSV export (Q8/#10): one file per entity, RFC 4180. Text fields are
 * quoted (embedded quotes doubled); booleans are bare; missing optional
 * references become empty cells. Monetary fields are converted from the
 * canonical integer cents to reais with two decimal places in pt-BR
 * notation (`1.234,56`), quoted so the decimal comma does not collide
 * with the column delimiter. CRLF row endings.
 *
 * The column headers come from the single source of truth (backup-file),
 * so a CSV column can never drift from the JSON field set it mirrors.
 */

const MONETARY_FIELDS = new Set([
  'initialBalance',
  'minimumBalance',
  'plannedAmount',
  'amount',
])

const csvMoneyFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function escapeCell(value: unknown): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value === 'string') {
    return `"${value.replaceAll('"', '""')}"`
  }
  return String(value)
}

function formatCsvCell(key: string, value: unknown): string {
  if (MONETARY_FIELDS.has(key) && typeof value === 'number') {
    return escapeCell(csvMoneyFormatter.format(value / 100))
  }
  return escapeCell(value)
}

export function toEntityCsv(entity: EntityKind, data: BackupData): string {
  const headers = csvHeaders(entity)
  const rows = data[entity] as unknown as readonly Record<string, unknown>[]

  const lines = [headers.join(',')]
  for (const row of rows) {
    lines.push(headers.map((key) => formatCsvCell(key, row[key])).join(','))
  }

  return `${lines.join('\r\n')}\r\n`
}
