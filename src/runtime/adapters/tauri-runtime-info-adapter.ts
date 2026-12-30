/**
 * Adaptador Tauri do RuntimeInfoPort.
 * Expõe o triplo versionamento com fonte única:
 * - APP_VERSION: constante injetada pelo Vite a partir do package.json
 *   (conferida com o manifesto nativo pelo sanity check nos testes)
 * - DATABASE_SCHEMA_VERSION: espelha a declaração do banco (fonte única)
 * - BACKUP_SCHEMA_VERSION: intocado = 2
 * environment: 'tauri'
 */

import { BACKUP_SCHEMA_VERSION } from '../../application/backup-constants'
import { DATABASE_SCHEMA_VERSION } from '../../infra/database'
import type { RuntimeInfoPort, RuntimeInfo } from '../ports'

/**
 * Fonte única da versão do app — injetada pelo Vite a partir do package.json
 * (vite.config.ts) e conferida com o manifesto nativo (src-tauri/tauri.conf.json)
 * pelo sanity check nos testes.
 */
const APP_VERSION: string = import.meta.env.PACKAGE_VERSION

export class TauriRuntimeInfoAdapter implements RuntimeInfoPort {
  getInfo(): RuntimeInfo {
    return {
      appVersion: APP_VERSION,
      databaseSchemaVersion: DATABASE_SCHEMA_VERSION,
      backupSchemaVersion: BACKUP_SCHEMA_VERSION,
      environment: 'tauri',
    }
  }
}
