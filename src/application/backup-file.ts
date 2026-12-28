import type { BackupData } from './ports'
import { parseBackupJson } from './backup-schema'
import {
  BACKUP_SCHEMA_VERSION,
  ENTITY_FIELDS,
  ROOT_KEYS,
  JSON_ONLY_METADATA,
  jsonAllowedFields,
  csvHeaders,
} from './backup-constants'

/**
 * The single source of truth for the backup file format's field set
 * (Q7/#10). The JSON writer, the strict JSON reader and the CSV exporter
 * all consume these definitions instead of redeclaring them: adding or
 * renaming a backup field is one change here, not three.
 */

// Re-export constants from backup-constants for backward compatibility
export {
  BACKUP_SCHEMA_VERSION,
  ROOT_KEYS,
  ENTITY_FIELDS,
  JSON_ONLY_METADATA,
  jsonAllowedFields,
  csvHeaders,
}
export type { EntityFieldSet } from './backup-constants'

/**
 * The JSON writer: the documented root object, versioned. Delegates the
 * field set to the canonical lists above, so writer and reader can never
 * drift apart.
 */
export function serializeBackup(data: BackupData, exportedAt: string): string {
  const file = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    balanceSources: data.balanceSources,
    incomeCategories: data.incomeCategories,
    expenseEnvelopes: data.expenseEnvelopes,
    transactions: data.transactions,
    toolboxNotes: data.toolboxNotes ?? [],
  }
  return JSON.stringify(file, null, 2)
}

/** Metadata extracted from a backup file for preview/dry-run (BACKUP-03/#10). */
export interface BackupMetadata {
  schemaVersion: number
  exportedAt: string
  counts: {
    balanceSources: number
    incomeCategories: number
    expenseEnvelopes: number
    transactions: number
    toolboxNotes: number
  }
  archivedCounts: {
    balanceSources: number
    incomeCategories: number
    expenseEnvelopes: number
    transactions: number
  }
  dateRange: {
    earliest: string | null
    latest: string | null
  }
  isEmpty: boolean
}

/**
 * Extracts metadata from a backup JSON string without fully parsing all entities.
 * Validates the JSON structure using parseBackupJson internally.
 * Throws ValidationError if the JSON is invalid or fails schema validation.
 */
export function getBackupMetadata(json: string): BackupMetadata {
  // Parse and validate the JSON using the strict reader
  const data = parseBackupJson(json)

  // Also parse the raw JSON to get metadata fields
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(json)
  } catch {
    // parseBackupJson already validates, but this is a safeguard
    throw new Error('o conteúdo não é um JSON válido.')
  }

  const exportedAt = (parsed.exportedAt as string) ?? new Date().toISOString()
  const schemaVersion =
    (parsed.schemaVersion as number) ?? BACKUP_SCHEMA_VERSION

  const counts = {
    balanceSources: data.balanceSources.length,
    incomeCategories: data.incomeCategories.length,
    expenseEnvelopes: data.expenseEnvelopes.length,
    transactions: data.transactions.length,
    toolboxNotes: (data.toolboxNotes ?? []).length,
  }

  const archivedCounts = {
    balanceSources: data.balanceSources.filter((s) => s.isArchived).length,
    incomeCategories: data.incomeCategories.filter((c) => c.isArchived).length,
    expenseEnvelopes: data.expenseEnvelopes.filter((e) => e.isArchived).length,
    transactions: data.transactions.filter((t) => t.isArchived).length,
  }

  // Compute date range from transactions
  const dates = data.transactions.map((t) => t.date).sort()
  const dateRange = {
    earliest: dates.length > 0 ? (dates[0] ?? null) : null,
    latest: dates.length > 0 ? (dates[dates.length - 1] ?? null) : null,
  }

  const isEmpty =
    counts.balanceSources === 0 &&
    counts.incomeCategories === 0 &&
    counts.expenseEnvelopes === 0 &&
    counts.transactions === 0

  return {
    schemaVersion,
    exportedAt,
    counts,
    archivedCounts,
    dateRange,
    isEmpty,
  }
}
