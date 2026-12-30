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
 * Em produção, o Vite injeta `import.meta.env.PACKAGE_VERSION` do package.json.
 */
const APP_VERSION = (() => {
  // Em build: import.meta.env.PACKAGE_VERSION vem do package.json via Vite
  // Em dev: fallback para versão do package.json ou '0.0.0-dev'
  if (import.meta.env?.PACKAGE_VERSION) {
    return import.meta.env.PACKAGE_VERSION
  }
  return '0.0.0-dev'
})()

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
