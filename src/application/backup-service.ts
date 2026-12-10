import { toEntityCsv } from './backup-csv'
import {
  BACKUP_SCHEMA_VERSION,
  parseBackupJson,
} from './backup-schema'
import { BackupError } from './errors'
import type { BackupData, BackupRepository, EntityKind } from './ports'

export interface BackupServiceDependencies {
  /** Clock for the `exportedAt` audit field (defaults to `new Date()`). */
  now?: () => Date
}

/**
 * Seam A: application service behind the "Backup" screen. Owns the file
 * format — versioned JSON (Q7) with strict validation (Q4) and per-entity
 * CSV (Q8) — and delegates persistence to the BackupRepository port,
 * whose transactional wipe+load makes import all-or-nothing (Q13).
 */
export class BackupService {
  private readonly now: () => Date

  constructor(
    private readonly backupRepository: BackupRepository,
    dependencies: BackupServiceDependencies = {},
  ) {
    this.now = dependencies.now ?? (() => new Date())
  }

  /** The complete Backup (Q2): every entity, archived included. */
  async exportJson(): Promise<string> {
    const data = await this.backupRepository.exportAll()

    const file = {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      balanceSources: data.balanceSources,
      incomeCategories: data.incomeCategories,
      expenseEnvelopes: data.expenseEnvelopes,
      transactions: data.transactions,
    }

    return JSON.stringify(file, null, 2)
  }

  /**
   * Validates the file schema without touching persistence — the UI flow
   * confirms with the user only after this passes (Q10).
   */
  readBackup(json: string): BackupData {
    return parseBackupJson(json)
  }

  /** Persists a validated Backup: transactional wipe+load (Q3). */
  async restoreBackup(data: BackupData): Promise<void> {
    try {
      await this.backupRepository.importAll(data)
    } catch (error) {
      if (error instanceof BackupError) {
        throw error
      }
      const detail = error instanceof Error ? error.message : String(error)
      throw new BackupError(`Não foi possível restaurar o backup: ${detail}`)
    }
  }

  /** Validate + persist in one call. */
  async importJson(json: string): Promise<void> {
    await this.restoreBackup(this.readBackup(json))
  }

  /** One entity per CSV file, RFC 4180 (Q8). */
  async exportCsv(entity: EntityKind): Promise<string> {
    const data = await this.backupRepository.exportAll()
    return toEntityCsv(entity, data)
  }
}
