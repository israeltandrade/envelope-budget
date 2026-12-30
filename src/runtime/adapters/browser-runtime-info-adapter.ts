/**
 * Adaptador browser do RuntimeInfoPort.
 * Expõe o triplo versionamento com fonte única:
 * - APP_VERSION: constante única (build web)
 * - DATABASE_SCHEMA_VERSION: espelha a declaração do banco (fonte única)
 * - BACKUP_SCHEMA_VERSION: intocado = 2
 * environment: 'web'
 */

import { BACKUP_SCHEMA_VERSION } from '../../application/backup-constants'
import { DATABASE_SCHEMA_VERSION } from '../../infra/database'
import type { RuntimeInfoPort, RuntimeInfo } from '../ports'

/**
 * Fonte única da versão do app — a mesma constante alimenta o build web
 * e é conferida com o manifesto nativo (sanity check no ticket de validação).
 * O Vite injeta `import.meta.env.PACKAGE_VERSION` do package.json (vite.config.ts).
 */
const APP_VERSION: string = import.meta.env.PACKAGE_VERSION

export class BrowserRuntimeInfoAdapter implements RuntimeInfoPort {
  getInfo(): RuntimeInfo {
    return {
      appVersion: APP_VERSION,
      databaseSchemaVersion: DATABASE_SCHEMA_VERSION,
      backupSchemaVersion: BACKUP_SCHEMA_VERSION,
      environment: 'web',
    }
  }
}
