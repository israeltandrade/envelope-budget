/**
 * Stub para adaptadores Tauri no build web.
 *
 * O Vite redireciona os imports dinâmicos de `./adapters/tauri-backup-file-adapter`
 * e `./adapters/tauri-runtime-info-adapter` para este módulo no build web
 * (vite.config.ts), garantindo que zero código @tauri-apps vá para o bundle.
 * As classes mantêm os nomes reais porque o composition root as importa pelos
 * nomes `TauriBackupFileAdapter` e `TauriRuntimeInfoAdapter`; este caminho só
 * seria alcançado em um bug de detecção de runtime, nunca no build web normal.
 */

import type {
  BackupFilePort,
  FileOperationResult,
  OpenTextFileOptions,
  OpenTextFileResult,
  RuntimeInfo,
  RuntimeInfoPort,
  SaveTextFileOptions,
} from '../ports'

export class TauriBackupFileAdapter implements BackupFilePort {
  async saveTextFile(
    _options: SaveTextFileOptions,
  ): Promise<FileOperationResult> {
    throw new Error('TauriBackupFileAdapter não disponível no build web')
  }

  async openTextFile(
    _options: OpenTextFileOptions,
  ): Promise<OpenTextFileResult> {
    throw new Error('TauriBackupFileAdapter não disponível no build web')
  }
}

export class TauriRuntimeInfoAdapter implements RuntimeInfoPort {
  getInfo(): RuntimeInfo {
    throw new Error('TauriRuntimeInfoAdapter não disponível no build web')
  }
}
