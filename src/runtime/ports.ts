/**
 * Ports de infraestrutura Fase 2 — fronteira única entre aplicação e runtime.
 * O composition root escolhe o adaptador; a aplicação nunca importa Tauri.
 */

/**
 * Resultado tipado de operações de arquivo do BackupFilePort.
 * - `completed`: operação concluiu com sucesso (arquivo salvo/aberto)
 * - `cancelled`: usuário cancelou o diálogo (sem erro, sem sucesso falso)
 * Falhas operacionais (I/O, permissão, tamanho) são **erros lançados**, nunca `cancelled`.
 *
 * `delivery` (apenas quando `completed`):
 * - `confirmed`: entrega confirmada pelo adaptador (picker nativo, diálogo Tauri)
 * - `unconfirmed`: fallback honesto (anchor download) — não detecta conclusão/cancelamento
 */
export type FileOperationResult =
  | { status: 'completed'; delivery: 'confirmed' | 'unconfirmed' }
  | { status: 'cancelled' }

/** Resultado de uma operação de arquivo concluída com sucesso. */
export type CompletedFileOperation = Extract<
  FileOperationResult,
  { status: 'completed' }
>

/**
 * Opções de `saveTextFile`: nome sugerido, conteúdo textual e MIME type.
 */
export interface SaveTextFileOptions {
  suggestedName: string
  content: string
  mimeType: string
}

/**
 * Opções de `openTextFile`: lista de filtros de aceitação (describe + MIME → extensões).
 */
export interface OpenTextFileOptions {
  accept: { description?: string; accept: Record<string, string[]> }[]
}

/**
 * Resultado de `openTextFile`: além do status, carrega o conteúdo lido e o
 * nome do arquivo escolhido (presentes quando `completed`).
 */
export type OpenTextFileResult = FileOperationResult & {
  content?: string
  /** Nome do arquivo escolhido (presente quando `completed`). */
  filename?: string
}

/**
 * Port de entrega de arquivos de backup (exportar/restaurar).
 * Dois adaptadores por runtime: browser (picker/fallback honesto) e Tauri (diálogo nativo + comando Rust).
 * O erro de cancelamento do picker do browser é mapeado **dentro** do adaptador → `cancelled`.
 */
export interface BackupFilePort {
  /**
   * Salva conteúdo de texto (JSON ou CSV) via diálogo nativo de salvar.
   * Retorna `completed` se o usuário confirmou, `cancelled` se cancelou.
   * Lança erro operacional se a escrita falhar (ex.: permissão, disco cheio).
   *
   * Semântica honesta do adaptador browser: com picker nativo disponível a
   * entrega é `confirmed`; no fallback anchor (Blob URL + `<a download>`) a
   * conclusão e o cancelamento **não são detectáveis** — o resultado é
   * `completed` com `delivery: 'unconfirmed'`, nunca um sucesso falso
   * confirmado.
   */
  saveTextFile(options: SaveTextFileOptions): Promise<FileOperationResult>

  /**
   * Abre um arquivo de texto (JSON de backup) via diálogo nativo de abrir.
   * Retorna `{ status: 'completed', content, filename }` se o usuário escolheu
   * um arquivo.
   * Retorna `{ status: 'cancelled' }` se cancelou — sem erro, sem sucesso
   * falso. Semântica honesta do adaptador browser: `AbortError` do picker de
   * abrir mapeado para `cancelled` e, no fallback `<input type="file">`,
   * **seleção vazia = `cancelled`** (o input não detecta cancelamento de
   * outra forma).
   * Lança erro operacional se a leitura falhar (ex.: arquivo muito grande,
   * permissão) — nunca `cancelled`.
   */
  openTextFile(options: OpenTextFileOptions): Promise<OpenTextFileResult>
}

/**
 * Metadados de runtime expostos pela aplicação (triplo versionamento).
 * `BACKUP_SCHEMA_VERSION = 2` permanece intocado no payload do backup.
 * `DATABASE_SCHEMA_VERSION = 4` nasce ao lado da declaração do banco (fonte única).
 * `APP_VERSION` tem fonte única (build web + manifesto nativo com sanity check).
 */
export interface RuntimeInfo {
  appVersion: string
  databaseSchemaVersion: number
  backupSchemaVersion: number
  environment: 'web' | 'tauri'
}

/**
 * Port mínimo de informações de runtime — sem painel de UI (Fase 3).
 */
export interface RuntimeInfoPort {
  getInfo(): RuntimeInfo
}

/**
 * Contrato que o composition root expõe para a aplicação (main.tsx).
 * Todos os serviços já injetados com dependências resolvidas para o runtime atual.
 */
export interface RuntimeModule {
  /** Serviços de aplicação já instanciados com adapters corretos. */
  services: {
    backupService: import('../application/backup-service').BackupService
    resetService: import('../application/reset-service').ResetService
    planService: import('../application/plan-service').PlanService
    dashboardService: import('../application/dashboard-service').DashboardService
    movementsService: import('../application/movements-service').MovementsService
    deletionService: import('../application/deletion-service').DeletionService
    balanceSourcesService: import('../application/balance-sources-service').BalanceSourcesService
    toolboxNotesService: import('../application/toolbox-notes-service').ToolboxNotesService
  }
  /** Ports de infraestrutura para bordas de UI (BackupModal, BackupRestoreModal). */
  ports: {
    backupFile: BackupFilePort
    runtimeInfo: RuntimeInfoPort
  }
}
