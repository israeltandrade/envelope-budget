/**
 * Mock para BackupFilePort compartilhado em testes de UI.
 */
import type {
  BackupFilePort,
  FileOperationResult,
  OpenTextFileOptions,
  OpenTextFileResult,
  SaveTextFileOptions,
} from '../runtime/ports'

export function createBackupFilePort(
  overrides: Partial<BackupFilePort> = {},
): BackupFilePort {
  return {
    async saveTextFile(
      _options: SaveTextFileOptions,
    ): Promise<FileOperationResult> {
      return { status: 'completed', delivery: 'confirmed' }
    },
    async openTextFile(
      _options: OpenTextFileOptions,
    ): Promise<OpenTextFileResult> {
      return { status: 'cancelled' }
    },
    ...overrides,
  }
}
