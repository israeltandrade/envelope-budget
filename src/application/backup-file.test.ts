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
} from './backup-file'
import { parseBackupJson } from './backup-schema'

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
})
