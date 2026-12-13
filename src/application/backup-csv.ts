import type { BackupData, EntityKind } from './ports'
import { csvHeaders } from './backup-file'

/**
 * CSV export (Q8/#10): one file per entity, RFC 4180. Text fields are
 * quoted (embedded quotes doubled); numbers and booleans are bare;
 * missing optional references become empty cells. CRLF row endings.
 *
 * The column headers come from the single source of truth (backup-file),
 * so a CSV column can never drift from the JSON field set it mirrors.
 */

function escapeCell(value: unknown): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value === 'string') {
    return `"${value.replaceAll('"', '""')}"`
  }
  return String(value)
}

export function toEntityCsv(entity: EntityKind, data: BackupData): string {
  const headers = csvHeaders(entity)
  const rows = data[entity] as unknown as readonly Record<string, unknown>[]

  const lines = [headers.join(',')]
  for (const row of rows) {
    lines.push(headers.map((key) => escapeCell(row[key])).join(','))
  }

  return `${lines.join('\r\n')}\r\n`
}
