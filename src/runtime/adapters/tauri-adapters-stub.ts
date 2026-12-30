/**
 * Stub vazio para adaptadores Tauri no build web.
 * Este arquivo é usado via alias no vite.config.ts para substituir os adaptadores
 * Tauri reais durante o build web, garantindo que zero código Tauri vá para o bundle web.
 */

import type { BackupFilePort, FileOperationResult } from '../ports'
import type { RuntimeInfoPort, RuntimeInfo } from '../ports'

export class TauriBackupFileAdapterStub implements BackupFilePort {
  async saveTextFile(): Promise<FileOperationResult> {
    throw new Error('TauriBackupFileAdapter não disponível no build web')
  }

  async openTextFile(): Promise<FileOperationResult & { content?: string }> {
    throw new Error('TauriBackupFileAdapter não disponível no build web')
  }
}

export class TauriRuntimeInfoAdapterStub implements RuntimeInfoPort {
  getInfo(): RuntimeInfo {
    throw new Error('TauriRuntimeInfoAdapter não disponível no build web')
  }
}
