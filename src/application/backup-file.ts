import type { BackupData, EntityKind } from './ports'

/**
 * The single source of truth for the backup file format's field set
 * (Q7/#10). The JSON writer, the strict JSON reader and the CSV exporter
 * all consume these definitions instead of redeclaring them: adding or
 * renaming a backup field is one change here, not three.
 */

/** Versioned: an unknown version is rejected on import instead of silently misread. */
export const BACKUP_SCHEMA_VERSION = 1

/** Root object keys of a backup file (metadata + the four entity lists). */
export const ROOT_KEYS = [
  'schemaVersion',
  'exportedAt',
  'balanceSources',
  'incomeCategories',
  'expenseEnvelopes',
  'transactions',
] as const

export interface EntityFieldSet {
  /**
   * The canonical fields of the entity: serialized to JSON and used as
   * the CSV headers. Income and Envelope planned items share the same set.
   */
  fields: readonly string[]
  /** The subset that must always be present in the JSON. */
  required: readonly string[]
}

export const ENTITY_FIELDS: Record<EntityKind, EntityFieldSet> = {
  balanceSources: {
    fields: [
      'id',
      'name',
      'initialBalance',
      'minimumBalance',
      'isArchived',
    ],
    required: [
      'id',
      'name',
      'initialBalance',
      'minimumBalance',
      'isArchived',
    ],
  },
  incomeCategories: {
    fields: ['id', 'name', 'plannedAmount', 'isArchived'],
    required: ['id', 'name', 'plannedAmount', 'isArchived'],
  },
  expenseEnvelopes: {
    fields: ['id', 'name', 'plannedAmount', 'isArchived'],
    required: ['id', 'name', 'plannedAmount', 'isArchived'],
  },
  transactions: {
    fields: [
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
    required: [
      'id',
      'date',
      'description',
      'type',
      'amount',
      'sourceId',
      'isArchived',
    ],
  },
}

/**
 * Optional metadata the JSON reader accepts but that is never a CSV
 * column and is never required: `createdAt` on a Movimentação.
 */
export const JSON_ONLY_METADATA: Record<EntityKind, readonly string[]> = {
  balanceSources: [],
  incomeCategories: [],
  expenseEnvelopes: [],
  transactions: ['createdAt'],
}

/**
 * The keys a backup JSON object may carry for an entity: the canonical
 * fields plus any JSON-only metadata.
 */
export function jsonAllowedFields(entity: EntityKind): readonly string[] {
  return [...ENTITY_FIELDS[entity].fields, ...JSON_ONLY_METADATA[entity]]
}

/** The CSV column headers of an entity: the canonical fields, verbatim. */
export function csvHeaders(entity: EntityKind): readonly string[] {
  return ENTITY_FIELDS[entity].fields
}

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
  }
  return JSON.stringify(file, null, 2)
}
