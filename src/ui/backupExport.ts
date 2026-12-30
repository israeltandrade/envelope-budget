import type { BackupService } from '../application/backup-service'
import { isoDate } from '../domain/period'
import type { BackupFilePort, FileOperationResult } from '../runtime/ports'

/**
 * Fluxo compartilhado de exportação do backup completo em JSON: serializa o
 * estado atual e entrega o arquivo pelo port (picker/diálogo ou fallback
 * honesto). O chamador decide a mensagem/timestamp conforme `delivery`.
 */
export async function exportBackupJson(
  service: BackupService,
  backupFile: BackupFilePort,
): Promise<FileOperationResult> {
  const json = await service.exportJson()
  return backupFile.saveTextFile({
    suggestedName: `envelope-budget-backup-${isoDate()}.json`,
    content: json,
    mimeType: 'application/json',
  })
}
