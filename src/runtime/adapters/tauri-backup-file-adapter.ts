/**
 * Adaptador Tauri do BackupFilePort — STUB para Fase 2 (ticket #198).
 * Implementação completa (diálogo nativo + comando Rust com temp/rename, validação, teto de tamanho)
 * será feita no ticket #201 (F2-T4).
 * Este stub permite que o composition root compile e a suíte de contrato do port
 * possa ser escrita/testada contra os dois adaptadores.
 */

import type { BackupFilePort, FileOperationResult } from '../ports'

export class TauriBackupFileAdapter implements BackupFilePort {
  async saveTextFile(_options: {
    suggestedName: string
    content: string
    mimeType: string
  }): Promise<FileOperationResult> {
    // TODO(#201): Implementar com diálogo nativo Tauri + comando Rust (temp+rename atômico)
    // Por enquanto, lança erro operacional para indicar não-implementado
    throw new Error(
      'TauriBackupFileAdapter.saveTextFile: não implementado (ticket #201)',
    )
  }

  async openTextFile(_options: {
    accept: { description?: string; accept: Record<string, string[]> }[]
  }): Promise<FileOperationResult & { content?: string }> {
    // TODO(#201): Implementar com diálogo nativo Tauri + comando Rust (leitura com teto de tamanho)
    throw new Error(
      'TauriBackupFileAdapter.openTextFile: não implementado (ticket #201)',
    )
  }
}
