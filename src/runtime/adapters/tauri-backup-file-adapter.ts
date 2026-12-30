/**
 * Adaptador Tauri do BackupFilePort (F2-T4, ticket #201 — decisão Q11, ADR-0018).
 *
 * Fluxo por operação:
 * 1. Diálogo nativo do plugin `dialog` escolhe o caminho — `null` significa
 *    cancelamento do usuário e vira `{ status: 'cancelled' }` (nunca erro).
 *    Erros do diálogo/IPC (AbortError incluso) NÃO são cancelamento: falham
 *    como erro operacional (o usuário não disse "não").
 * 2. O I/O é feito exclusivamente por comandos Rust próprios
 *    (`save_backup_file` / `read_backup_file` em `src-tauri/src/backup_io.rs`)
 *    — o WebView NÃO recebe capability de filesystem (ADR-0020). O comando
 *    grava atomicamente (temporário no mesmo diretório + rename) e lê com
 *    teto de tamanho.
 * 3. Antes de invocar o comando de escrita, o payload recebe validação
 *    estrutural mínima no lado TS (JSON válido quando o conteúdo é JSON) —
 *    nome/extensão/MIME nunca servem de validação de conteúdo (ADR-0020).
 *    Zero regra financeira aqui (ADR-0016): validação de backup de verdade
 *    fica no parser estrito da aplicação.
 */

import { invoke } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'

import type { BackupFilePort, FileOperationResult } from '../ports'

/**
 * Teto de tamanho para leitura (importação) no comando Rust.
 * Backup de orçamento pessoal é texto: 16 MiB cobre anos de lançamentos
 * diários com folga; acima disso, erro operacional honesto (user story 27).
 * O valor é espelhado no comando Rust (MAX_BACKUP_FILE_BYTES).
 */
export const BACKUP_READ_SIZE_LIMIT_BYTES = 16 * 1024 * 1024

/** Erro operacional de I/O de backup — distinto de cancelamento. */
export class BackupFileIoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupFileIoError'
  }
}

function isJsonMime(mimeType: string): boolean {
  return mimeType.split(';')[0]!.trim().toLowerCase() === 'application/json'
}

/**
 * Validação estrutural mínima do payload ANTES de invocar o comando Rust:
 * o conteúdo é JSON de verdade quando declara ser JSON. Nome/extensão/MIME
 * não validam conteúdo — o payload em si é inspecionado (ADR-0020).
 */
function validatePayloadStructure(options: {
  content: string
  mimeType: string
}): void {
  if (options.content.length === 0) {
    throw new BackupFileIoError('conteúdo vazio: nada a salvar')
  }
  if (isJsonMime(options.mimeType)) {
    try {
      JSON.parse(options.content) as unknown
    } catch {
      throw new BackupFileIoError(
        'payload JSON inválido: conteúdo não é um documento JSON válido',
      )
    }
  }
}

/** Nome do arquivo a partir do caminho (aceita separador / e \). */
function basename(path: string): string {
  const normalized = path.replaceAll('\\', '/')
  const lastSlash = normalized.lastIndexOf('/')
  return lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1)
}

/** Extensão (sem ponto) a partir do nome sugerido, para o filtro do diálogo. */
function extensionOf(suggestedName: string): string | undefined {
  const name = basename(suggestedName)
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return undefined
  return name.slice(dot + 1)
}

export class TauriBackupFileAdapter implements BackupFilePort {
  async saveTextFile(options: {
    suggestedName: string
    content: string
    mimeType: string
  }): Promise<FileOperationResult> {
    // Diálogo nativo de salvar: null = usuário cancelou → cancelled (sem erro).
    let path: string | null
    try {
      const ext = extensionOf(options.suggestedName)
      path = await save({
        defaultPath: options.suggestedName,
        filters: ext ? [{ name: 'Backup', extensions: [ext] }] : undefined,
      })
    } catch (err) {
      // Erro do diálogo/IPC ≠ cancelamento: falha operacional honesta.
      throw new BackupFileIoError(
        `falha no diálogo de salvar: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
    if (path === null) {
      return { status: 'cancelled' }
    }

    // Validação estrutural mínima do payload no lado TS, antes do transporte.
    validatePayloadStructure(options)

    try {
      await invoke('save_backup_file', {
        path,
        content: options.content,
      })
    } catch (err) {
      throw new BackupFileIoError(
        `falha ao gravar backup: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
    return { status: 'completed', delivery: 'confirmed' }
  }

  async openTextFile(options: {
    accept: { description?: string; accept: Record<string, string[]> }[]
  }): Promise<
    FileOperationResult & {
      content?: string
      filename?: string
    }
  > {
    // Diálogo nativo de abrir: null = usuário cancelou → cancelled (sem erro).
    let path: string | null
    try {
      const firstAccept = options.accept[0]?.accept
      const mime = Object.keys(firstAccept ?? {})[0]
      const extensions = mime ? (firstAccept?.[mime] ?? []) : []
      path = await open({
        multiple: false,
        directory: false,
        filters:
          extensions.length > 0
            ? [
                {
                  name: options.accept[0]?.description ?? 'Arquivos',
                  // Filtro por extensão sem o ponto inicial (formato plugin-dialog).
                  extensions: extensions.map((e) => e.replace(/^\./, '')),
                },
              ]
            : undefined,
      })
    } catch (err) {
      // Erro do diálogo/IPC ≠ cancelamento: falha operacional honesta.
      throw new BackupFileIoError(
        `falha no diálogo de abrir: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
    if (path === null) {
      return { status: 'cancelled' }
    }
    if (Array.isArray(path)) {
      // multiple: false — defensivo; nunca deveria ocorrer.
      throw new BackupFileIoError('diálogo retornou múltiplos arquivos')
    }

    try {
      const content = await invoke<string>('read_backup_file', { path })
      return {
        status: 'completed',
        delivery: 'confirmed',
        content,
        filename: basename(path),
      }
    } catch (err) {
      // Inclui o teto de tamanho: erro operacional honesto (user story 27).
      throw new BackupFileIoError(
        `falha ao ler backup: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }
}
