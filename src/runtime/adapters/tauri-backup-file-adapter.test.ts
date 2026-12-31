import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Suíte de contrato do BackupFilePort (R4, spec #197) exercitada pelo
 * adaptador Tauri — os mesmos cenários da suíte do adaptador browser
 * (sucesso, cancelamento e falha em salvar/abrir), com a camada de
 * diálogo/IPC **simulada**: o diálogo nativo e o transporte IPC são
 * dublês; as asserções são sobre o comportamento externo do contrato
 * (resultado tipado, conteúdo entregue no destino escolhido) — nunca
 * sobre detalhes de implementação (ex.: "chamou invoke"). O Rust real
 * (escrita atômica temp+rename, teto de tamanho) é validado no `.deb`
 * (ticket #202, humano).
 */

const { invokeMock, openMock, saveMock } = vi.hoisted(() => ({
  invokeMock:
    vi.fn<(cmd: string, args?: Record<string, unknown>) => Promise<unknown>>(),
  openMock: vi.fn<(options?: Record<string, unknown>) => Promise<unknown>>(),
  saveMock: vi.fn<(options?: Record<string, unknown>) => Promise<unknown>>(),
}))

vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: openMock, save: saveMock }))

import { TauriBackupFileAdapter } from './tauri-backup-file-adapter'

describe('BackupFilePort — contrato (TauriBackupFileAdapter)', () => {
  /** Filesystem simulado do lado nativo: o que o "comando Rust" gravou/leria. */
  let filesystem: Map<string, string>
  let adapter: TauriBackupFileAdapter

  beforeEach(() => {
    filesystem = new Map()
    // Falso backend IPC: simula os comandos Rust de I/O de backup.
    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd === 'save_backup_file') {
          const { path, content } = args as { path: string; content: string }
          filesystem.set(path, content)
          return null
        }
        if (cmd === 'read_backup_file') {
          const { path } = args as { path: string }
          if (!filesystem.has(path)) {
            throw new Error('arquivo não encontrado')
          }
          return filesystem.get(path)
        }
        throw new Error(`comando inesperado: ${cmd}`)
      },
    )
    adapter = new TauriBackupFileAdapter()
  })

  describe('salvar', () => {
    it('diálogo confirmado: concluído com delivery confirmed e conteúdo gravado no destino escolhido', async () => {
      saveMock.mockResolvedValue(
        '/home/usuario/envelope-budget-backup-2026-12-30.json',
      )

      const result = await adapter.saveTextFile({
        suggestedName: 'envelope-budget-backup-2026-12-30.json',
        content: '{"schemaVersion":2}',
        mimeType: 'application/json',
      })

      expect(result).toEqual({ status: 'completed', delivery: 'confirmed' })
      expect(saveMock).toHaveBeenCalledTimes(1)
      expect(saveMock.mock.calls[0]?.[0]).toMatchObject({
        defaultPath: 'envelope-budget-backup-2026-12-30.json',
        filters: [{ name: 'Backup', extensions: ['json'] }],
      })
      // O conteúdo chegou ao destino escolhido pelo usuário — comportamento
      // externo observable do salvar (o fs simulado é o "disco" nativo).
      expect(
        filesystem.get('/home/usuario/envelope-budget-backup-2026-12-30.json'),
      ).toBe('{"schemaVersion":2}')
    })

    it('diálogo cancelado (null): cancelled — sem erro, sem sucesso falso, sem escrita', async () => {
      saveMock.mockResolvedValue(null)

      const result = await adapter.saveTextFile({
        suggestedName: 'backup.json',
        content: '{}',
        mimeType: 'application/json',
      })

      expect(result).toEqual({ status: 'cancelled' })
      expect(filesystem.size).toBe(0)
    })

    it('falha de escrita no comando nativo: erro operacional lançado — nunca cancelled', async () => {
      saveMock.mockResolvedValue('/home/usuario/backup.json')
      invokeMock.mockRejectedValue(new Error('disco cheio'))

      await expect(
        adapter.saveTextFile({
          suggestedName: 'backup.json',
          content: '{}',
          mimeType: 'application/json',
        }),
      ).rejects.toThrow('disco cheio')
      // Nenhum arquivo parcial "gravado" no fs simulado.
      expect(filesystem.size).toBe(0)
    })

    it('payload JSON estruturalmente inválido: erro antes de qualquer escrita (validação mínima no lado TS, sem confiar em nome/extensão)', async () => {
      saveMock.mockResolvedValue('/home/usuario/backup.json')

      await expect(
        adapter.saveTextFile({
          suggestedName: 'backup.json',
          content: '{"schemaVersion":2', // JSON truncado/quebrado
          mimeType: 'application/json',
        }),
      ).rejects.toThrow()
      expect(filesystem.size).toBe(0)
    })

    it('payload CSV não-JSON: validação estrutural mínima não rejeita por extensão/MIME', async () => {
      saveMock.mockResolvedValue('/home/usuario/movimentos.csv')

      const result = await adapter.saveTextFile({
        suggestedName: 'movimentos.csv',
        content: 'data;valor\n2026-12-30;100',
        mimeType: 'text/csv',
      })

      expect(result).toEqual({ status: 'completed', delivery: 'confirmed' })
      expect(filesystem.get('/home/usuario/movimentos.csv')).toBe(
        'data;valor\n2026-12-30;100',
      )
    })
  })

  describe('abrir', () => {
    const ACCEPT = [
      { description: 'Backup', accept: { 'application/json': ['.json'] } },
    ]

    it('diálogo confirmado: concluído com conteúdo lido e nome do arquivo', async () => {
      openMock.mockResolvedValue('/home/usuario/backup-importado.json')
      filesystem.set(
        '/home/usuario/backup-importado.json',
        '{"schemaVersion":2}',
      )

      const result = await adapter.openTextFile({ accept: ACCEPT })

      expect(result).toEqual({
        status: 'completed',
        delivery: 'confirmed',
        content: '{"schemaVersion":2}',
        filename: 'backup-importado.json',
      })
      expect(openMock).toHaveBeenCalledTimes(1)
      expect(openMock.mock.calls[0]?.[0]).toMatchObject({
        multiple: false,
        filters: [{ name: 'Backup', extensions: ['json'] }],
      })
    })

    it('diálogo cancelado (null): cancelled — sem erro, sem sucesso falso, sem leitura', async () => {
      openMock.mockResolvedValue(null)

      const result = await adapter.openTextFile({ accept: ACCEPT })

      expect(result).toEqual({ status: 'cancelled' })
      expect(invokeMock).not.toHaveBeenCalled()
    })

    it('falha de leitura no comando nativo: erro operacional lançado — nunca cancelled', async () => {
      openMock.mockResolvedValue('/home/usuario/backup.json')
      invokeMock.mockRejectedValue(new Error('permissão negada'))

      await expect(adapter.openTextFile({ accept: ACCEPT })).rejects.toThrow(
        'permissão negada',
      )
    })

    it('arquivo acima do teto de tamanho: erro operacional honesto (user story 27) — nunca cancelled', async () => {
      openMock.mockResolvedValue('/home/usuario/backup-gigante.json')
      invokeMock.mockRejectedValue(
        new Error('arquivo maior que o teto de leitura (16 MiB)'),
      )

      await expect(adapter.openTextFile({ accept: ACCEPT })).rejects.toThrow(
        'arquivo maior que o teto',
      )
    })
  })
})
