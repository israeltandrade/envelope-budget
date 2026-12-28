import { describe, expect, it } from 'vitest'

import type { BackupData } from './ports'
import {
  BACKUP_SCHEMA_VERSION,
  ENTITY_FIELDS,
  JSON_ONLY_METADATA,
  ROOT_KEYS,
  csvHeaders,
  jsonAllowedFields,
  serializeBackup,
  getBackupMetadata,
} from './backup-file'
import { parseBackupJson } from './backup-schema'

function sampleData(): BackupData {
  return {
    balanceSources: [
      {
        id: 'src-1',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
        isArchived: false,
      },
      {
        id: 'src-2',
        name: 'Banco',
        initialBalance: 50_000,
        minimumBalance: 10_000,
        isArchived: true,
      },
    ],
    incomeCategories: [
      {
        id: 'cat-1',
        name: 'Salário',
        plannedAmount: 300_000,
        isArchived: false,
      },
      {
        id: 'cat-2',
        name: 'Freelance',
        plannedAmount: 50_000,
        isArchived: true,
      },
    ],
    expenseEnvelopes: [
      {
        id: 'env-1',
        name: 'Mercado',
        plannedAmount: 150_000,
        isArchived: false,
      },
      {
        id: 'env-2',
        name: 'Transporte',
        plannedAmount: 80_000,
        isArchived: true,
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        date: '2026-12-09',
        description: 'Supermercado',
        type: 'EXPENSE',
        amount: 25_000,
        sourceId: 'src-1',
        envelopeId: 'env-1',
        isArchived: false,
      },
      {
        id: 'tx-2',
        date: '2026-12-10',
        description: 'Salário dezembro',
        type: 'INCOME',
        amount: 300_000,
        sourceId: 'src-1',
        incomeCategoryId: 'cat-1',
        isArchived: false,
      },
      {
        id: 'tx-3',
        date: '2026-12-08',
        description: 'Transferência antiga',
        type: 'TRANSFER',
        amount: 10_000,
        sourceId: 'src-1',
        destinationSourceId: 'src-2',
        isArchived: true,
      },
    ],
    toolboxNotes: [{ key: 'general', text: 'Lembrete geral' }],
  }
}

function validJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-10T18:00:00.000Z',
    ...sampleData(),
    ...overrides,
  })
}

describe('backup-file (single source of truth for the field set)', () => {
  it('uses the canonical fields verbatim as the CSV headers', () => {
    for (const entity of Object.keys(ENTITY_FIELDS) as Array<
      keyof typeof ENTITY_FIELDS
    >) {
      expect(csvHeaders(entity)).toEqual([...ENTITY_FIELDS[entity].fields])
    }
  })

  it('exposes the JSON-only metadata as a separate, per-entity set', () => {
    expect(JSON_ONLY_METADATA.transactions).toEqual(['createdAt'])
    expect(JSON_ONLY_METADATA.balanceSources).toEqual([])
    expect(JSON_ONLY_METADATA.incomeCategories).toEqual([])
    expect(JSON_ONLY_METADATA.expenseEnvelopes).toEqual([])
  })

  it('computes JSON allowed fields as fields + JSON-only metadata', () => {
    expect(jsonAllowedFields('transactions')).toEqual([
      ...ENTITY_FIELDS.transactions.fields,
      ...JSON_ONLY_METADATA.transactions,
    ])
    // No metadata for the others: allowed equals the canonical fields.
    expect(jsonAllowedFields('balanceSources')).toEqual(
      ENTITY_FIELDS.balanceSources.fields,
    )
  })

  it('keeps `createdAt` out of the CSV columns for transactions', () => {
    expect(csvHeaders('transactions')).not.toContain('createdAt')
    expect(jsonAllowedFields('transactions')).toContain('createdAt')
  })

  it('round-trips a Backup through the writer and the strict reader', () => {
    const data: BackupData = {
      balanceSources: [
        {
          id: 'b1',
          name: 'Carteira',
          initialBalance: 100_000,
          minimumBalance: 20_000,
          isArchived: false,
        },
      ],
      incomeCategories: [
        {
          id: 'i1',
          name: 'Salário',
          plannedAmount: 500_000,
          isArchived: false,
        },
      ],
      expenseEnvelopes: [
        {
          id: 'e1',
          name: 'Mercado',
          plannedAmount: 100_000,
          isArchived: false,
        },
      ],
      transactions: [
        {
          id: 't1',
          date: '2026-12-05',
          description: 'Compras',
          type: 'EXPENSE',
          amount: 4_000,
          sourceId: 'b1',
          envelopeId: 'e1',
          isArchived: false,
        },
      ],
      toolboxNotes: [
        { key: 'general', text: 'Nota geral' },
        { key: 'tab/plan', text: 'Nota da aba' },
      ],
    }

    const roundTripped = parseBackupJson(
      serializeBackup(data, '2026-12-13T00:00:00.000Z'),
    )

    expect(roundTripped).toEqual(data)
    expect(
      JSON.parse(serializeBackup(data, '2026-12-13T00:00:00.000Z'))
        .schemaVersion,
    ).toBe(BACKUP_SCHEMA_VERSION)
    expect(Object.keys(JSON.parse(serializeBackup(data, 'x'))).sort()).toEqual(
      [...ROOT_KEYS].sort(),
    )
  })

  it('always emits toolboxNotes in the writer even when data omits it', () => {
    const data: BackupData = {
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
    }

    const file = JSON.parse(serializeBackup(data, '2026-12-13T00:00:00.000Z'))

    expect(file.schemaVersion).toBe(2)
    expect(file.toolboxNotes).toEqual([])
  })
})

describe('getBackupMetadata', () => {
  it('extracts metadata from a valid backup JSON', () => {
    const json = validJson()
    const meta = getBackupMetadata(json)

    expect(meta.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(meta.exportedAt).toBe('2026-12-10T18:00:00.000Z')
    expect(meta.counts.balanceSources).toBe(2)
    expect(meta.counts.incomeCategories).toBe(2)
    expect(meta.counts.expenseEnvelopes).toBe(2)
    expect(meta.counts.transactions).toBe(3)
    expect(meta.counts.toolboxNotes).toBe(1)
    expect(meta.archivedCounts.balanceSources).toBe(1)
    expect(meta.archivedCounts.incomeCategories).toBe(1)
    expect(meta.archivedCounts.expenseEnvelopes).toBe(1)
    expect(meta.archivedCounts.transactions).toBe(1)
    expect(meta.dateRange.earliest).toBe('2026-12-08')
    expect(meta.dateRange.latest).toBe('2026-12-10')
    expect(meta.isEmpty).toBe(false)
  })

  it('returns isEmpty true when all entity arrays are empty', () => {
    const emptyJson = JSON.stringify({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-12-10T18:00:00.000Z',
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
    })
    const meta = getBackupMetadata(emptyJson)

    expect(meta.isEmpty).toBe(true)
    expect(meta.counts.balanceSources).toBe(0)
    expect(meta.counts.incomeCategories).toBe(0)
    expect(meta.counts.expenseEnvelopes).toBe(0)
    expect(meta.counts.transactions).toBe(0)
    expect(meta.counts.toolboxNotes).toBe(0)
    expect(meta.archivedCounts.balanceSources).toBe(0)
    expect(meta.archivedCounts.incomeCategories).toBe(0)
    expect(meta.archivedCounts.expenseEnvelopes).toBe(0)
    expect(meta.archivedCounts.transactions).toBe(0)
    expect(meta.dateRange.earliest).toBeNull()
    expect(meta.dateRange.latest).toBeNull()
  })

  it('throws ValidationError for invalid JSON', () => {
    expect(() => getBackupMetadata('not valid json')).toThrow()
  })

  it('throws ValidationError for invalid schema (future version)', () => {
    const json = validJson({ schemaVersion: 3 })
    expect(() => getBackupMetadata(json)).toThrow()
  })

  it('throws ValidationError for missing required fields', () => {
    const json = JSON.stringify({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      // missing exportedAt and entities
    })
    expect(() => getBackupMetadata(json)).toThrow()
  })
})
