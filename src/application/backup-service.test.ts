import { beforeEach, describe, expect, it } from 'vitest'

import { toEntityCsv } from './backup-csv'
import { BACKUP_SCHEMA_VERSION } from './backup-schema'
import { BackupError, ValidationError } from './errors'
import { BackupService } from './backup-service'
import type { BackupData } from './ports'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'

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
    ],
    incomeCategories: [
      {
        id: 'cat-1',
        name: 'Salário',
        plannedAmount: 300_000,
        isArchived: false,
      },
    ],
    expenseEnvelopes: [
      {
        id: 'env-1',
        name: 'Mercado',
        plannedAmount: 150_000,
        isArchived: false,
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
    ],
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

describe('BackupService (Seam A)', () => {
  let repository: InMemoryBackupRepository
  let service: BackupService

  beforeEach(() => {
    repository = new InMemoryBackupRepository()
    repository.seed(sampleData())
    service = new BackupService(repository, {
      now: () => new Date('2026-12-10T18:00:00.000Z'),
    })
  })

  describe('exportJson', () => {
    it('produces a versioned JSON file with all four entities', async () => {
      const file = JSON.parse(await service.exportJson())

      expect(file.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
      expect(file.exportedAt).toBe('2026-12-10T18:00:00.000Z')
      expect(file.balanceSources).toHaveLength(1)
      expect(file.incomeCategories).toHaveLength(1)
      expect(file.expenseEnvelopes).toHaveLength(1)
      expect(file.transactions).toHaveLength(1)
    })

    it('includes archived records in the export', async () => {
      repository.seed({
        ...sampleData(),
        expenseEnvelopes: [
          {
            id: 'old',
            name: 'Antigo',
            plannedAmount: 0,
            isArchived: true,
          },
        ],
      })

      const file = JSON.parse(await service.exportJson())

      expect(file.expenseEnvelopes).toEqual([
        { id: 'old', name: 'Antigo', plannedAmount: 0, isArchived: true },
      ])
    })

    it('exposes no metadata besides schemaVersion and exportedAt', async () => {
      const file = JSON.parse(await service.exportJson())

      expect(Object.keys(file).sort()).toEqual([
        'balanceSources',
        'expenseEnvelopes',
        'exportedAt',
        'incomeCategories',
        'schemaVersion',
        'transactions',
      ])
    })
  })

  describe('readBackup / restoreBackup', () => {
    it('reads and restores a valid backup end to end', async () => {
      const data = service.readBackup(validJson())

      expect(data.balanceSources[0]).toMatchObject({ id: 'src-1' })
      await service.restoreBackup(data)

      const restored = await repository.exportAll()
      expect(restored).toEqual(data)
    })

    it('rejects a corrupted backup before touching persistence', async () => {
      const corrupted = validJson({ schemaVersion: 2 })

      expect(() => service.readBackup(corrupted)).toThrow(ValidationError)
      expect(repository.importCalls).toEqual([])
    })

    it('wraps persistence failures in a BackupError', async () => {
      repository.failOnImport = true

      await expect(
        service.restoreBackup(service.readBackup(validJson())),
      ).rejects.toThrow(BackupError)
    })
  })

  describe('importJson', () => {
    it('validates and persists in one call', async () => {
      const before = await repository.exportAll()

      await service.importJson(validJson())

      expect(await repository.exportAll()).toEqual(before)
      expect(repository.importCalls).toHaveLength(1)
    })

    it('fails schema validation without persisting', async () => {
      await expect(
        service.importJson(JSON.stringify({ schemaVersion: 1 })),
      ).rejects.toThrow(ValidationError)

      expect(repository.importCalls).toEqual([])
    })
  })

  describe('exportCsv', () => {
    it('serializes one entity per call using the live data', async () => {
      const csv = await service.exportCsv('transactions')

      expect(csv).toBe(toEntityCsv('transactions', sampleData()))
      expect(csv).toContain('"tx-1","2026-12-09","Supermercado","EXPENSE"')
    })

    it('covers all four entity kinds', async () => {
      for (const entity of [
        'balanceSources',
        'incomeCategories',
        'expenseEnvelopes',
        'transactions',
      ] as const) {
        const csv = await service.exportCsv(entity)
        expect(csv.startsWith('id,')).toBe(true)
      }
    })
  })
})
