import type { BackupData, EntityKind } from './ports'

/**
 * CSV export (Q8/#10): one file per entity, RFC 4180. Text fields are
 * quoted (embedded quotes doubled); numbers and booleans are bare;
 * missing optional references become empty cells. CRLF row endings.
 */

const HEADERS: Record<EntityKind, readonly string[]> = {
  balanceSources: [
    'id',
    'name',
    'initialBalance',
    'minimumBalance',
    'isArchived',
  ],
  incomeCategories: ['id', 'name', 'plannedAmount', 'isArchived'],
  expenseEnvelopes: ['id', 'name', 'plannedAmount', 'isArchived'],
  transactions: [
    'id',
    'date',
    'description',
    'type',
    'amount',
    'sourceId',
    'destinationSourceId',
    'incomeCategoryId',
    'envelopeId',
    'isArchived',
  ],
}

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
  const headers = HEADERS[entity]
  const rows = data[entity] as unknown as readonly Record<string, unknown>[]

  const lines = [headers.join(',')]
  for (const row of rows) {
    lines.push(headers.map((key) => escapeCell(row[key])).join(','))
  }

  return `${lines.join('\r\n')}\r\n`
}
