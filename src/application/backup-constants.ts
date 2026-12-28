import type { EntityKind } from './ports'

/** Versioned: an unknown version is rejected on import instead of silently misread. */
export const BACKUP_SCHEMA_VERSION = 2

/** Root object keys of a backup file (metadata + the four entity lists + optional notes). */
export const ROOT_KEYS = [
  'schemaVersion',
  'exportedAt',
  'balanceSources',
  'incomeCategories',
  'expenseEnvelopes',
  'transactions',
  'toolboxNotes',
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
    fields: ['id', 'name', 'initialBalance', 'minimumBalance', 'isArchived'],
    required: ['id', 'name', 'initialBalance', 'minimumBalance', 'isArchived'],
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
