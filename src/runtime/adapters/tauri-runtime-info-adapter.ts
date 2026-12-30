/**
 * Adaptador Tauri do RuntimeInfoPort — STUB para Fase 2 (ticket #198).
 * Implementação completa (sanity check com manifesto nativo) será feita no ticket #201.
 */

import { BACKUP_SCHEMA_VERSION } from '../../application/backup-constants'
import { DATABASE_SCHEMA_VERSION } from '../../infra/database'
import type { RuntimeInfoPort, RuntimeInfo } from '../ports'

/**
 * Fonte única da versão do app — a mesma constante alimenta o build web
 * e é conferida com o manifesto nativo (sanity check).
 * No Tauri, em produção, virá do tauri.conf.json / Cargo.toml via plugin tauri.
 */
const APP_VERSION = (() => {
  // Placeholder: no build Tauri real, isso virá do manifesto nativo
  if (import.meta.env?.PACKAGE_VERSION) {
    return import.meta.env.PACKAGE_VERSION
  }
  return '0.0.0-dev'
})()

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
