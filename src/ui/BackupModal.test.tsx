import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BackupService } from '../application/backup-service'
import { BACKUP_SCHEMA_VERSION } from '../application/backup-schema'
import type { BackupData } from '../application/ports'
import { isoDate } from '../domain/period'
import { createBackupFilePort as createBackupFilePortBase } from '../test/backup-file-port-mock'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import { BackupModal } from './BackupModal'
import type { BackupFilePort, FileOperationResult } from '../runtime/ports'

function sampleData(): BackupData {
  return {
    balanceSources: [
      {
        id: 'src-1',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
        isArchived: false,
      },
    ],
    incomeCategories: [
      {
        id: 'cat-1',
        name: 'Salário',
        plannedAmount: 300_000,
        isArchived: false,
      },
    ],
    expenseEnvelopes: [
      {
        id: 'env-1',
        name: 'Mercado',
        plannedAmount: 150_000,
        isArchived: false,
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        date: '2026-12-09',
        description: 'Supermercado',
        type: 'EXPENSE',
        amount: 25_000,
        sourceId: 'src-1',
        envelopeId: 'env-1',
        isArchived: false,
      },
    ],
    toolboxNotes: [],
  }
}

function backupFile(data: BackupData): string {
  return JSON.stringify({ schemaVersion: BACKUP_SCHEMA_VERSION, ...data })
}

describe('BackupModal (UI smoke)', () => {
  let repository: InMemoryBackupRepository
  let service: BackupService
  let savedFiles: Array<{
    suggestedName: string
    content: string
    mimeType: string
  }> = []
  let openedFileContent: string | null = null
  let openedFileName: string | null = null

  beforeEach(() => {
    repository = new InMemoryBackupRepository()
    repository.seed(sampleData())
    service = new BackupService(repository)
    savedFiles = []
    openedFileContent = null
    openedFileName = null
    localStorage.clear()
    vi.clearAllMocks()
  })

  function createBackupFilePort(
    overrides: Partial<BackupFilePort> = {},
  ): BackupFilePort {
    return createBackupFilePortBase({
      async saveTextFile(options) {
        savedFiles.push(options)
        return { status: 'completed', delivery: 'confirmed' }
      },
      async openTextFile() {
        if (openedFileContent !== null) {
          const content = openedFileContent
          const filename = openedFileName ?? 'backup.json'
          openedFileContent = null
          openedFileName = null
          return {
            status: 'completed',
            delivery: 'confirmed',
            content,
            filename,
          }
        }
        return { status: 'cancelled' }
      },
      ...overrides,
    })
  }

  /** Queues the file the mocked port will "open" and clicks Importar JSON. */
  async function importBackupFile(
    user: ReturnType<typeof userEvent.setup>,
    json: string,
    filename = 'backup.json',
  ): Promise<void> {
    openedFileContent = json
    openedFileName = filename
    await user.click(screen.getByRole('button', { name: 'Importar JSON' }))
  }

  function renderPage(backupFilePort?: BackupFilePort) {
    return render(
      <BackupModal
        service={service}
        backupFile={backupFilePort ?? createBackupFilePort()}
        isOpen
        onClose={() => {}}
      />,
    )
  }

  it('downloads a versioned JSON backup', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

    expect(savedFiles).toHaveLength(1)
    const saved = savedFiles[0]
    expect(saved).toBeDefined()
    expect(saved!.suggestedName).toBe(
      `envelope-budget-backup-${isoDate()}.json`,
    )
    expect(saved!.mimeType).toBe('application/json')
    const file = JSON.parse(saved!.content)
    expect(file.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(file.balanceSources).toHaveLength(1)
    expect(file.transactions).toHaveLength(1)
    expect(
      await screen.findByText('Backup JSON exportado.'),
    ).toBeInTheDocument()
  })

  it('imports a valid backup through the restore modal and replaces all data', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    renderPage()

    const empty: BackupData = {
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
      toolboxNotes: [],
    }
    await importBackupFile(user, backupFile(empty))

    // The gate opens with a dry-run preview; no native confirm() anymore.
    const dialog = await screen.findByRole('dialog', {
      name: 'Restaurar backup?',
    })
    expect(
      within(dialog).getByText('Resumo do backup importado'),
    ).toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()

    await user.click(
      within(dialog).getByRole('button', { name: 'Restaurar e substituir' }),
    )

    expect(await screen.findByText(/Backup importado/)).toBeInTheDocument()
    expect(await repository.exportAll()).toEqual(empty)
  })

  it('downloads the current backup from the modal gate without restoring, updates last export, and shows success notice', async () => {
    const user = userEvent.setup()
    renderPage()

    await importBackupFile(user, backupFile(sampleData()))

    const dialog = await screen.findByRole('dialog', {
      name: 'Restaurar backup?',
    })
    await user.click(
      within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
    )

    await waitFor(() => expect(savedFiles).toHaveLength(1))
    expect(savedFiles[0]).toBeDefined()
    expect(savedFiles[0]!.suggestedName).toBe(
      `envelope-budget-backup-${isoDate()}.json`,
    )
    // The gate stays open and the current data is untouched.
    expect(
      await screen.findByRole('dialog', { name: 'Restaurar backup?' }),
    ).toBeInTheDocument()
    expect(await repository.exportAll()).toEqual(sampleData())
    expect(localStorage.getItem('envelope-budget.lastExport')).not.toBeNull()
    expect(
      await screen.findByText('Backup JSON exportado.'),
    ).toBeInTheDocument()
  })

  it('aborts the import when the modal is cancelled', async () => {
    const user = userEvent.setup()
    renderPage()

    await importBackupFile(user, backupFile(sampleData()))

    const dialog = await screen.findByRole('dialog', {
      name: 'Restaurar backup?',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    expect(
      screen.queryByRole('dialog', { name: 'Restaurar backup?' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Backup importado/)).not.toBeInTheDocument()
    expect(await repository.exportAll()).toEqual(sampleData())
  })

  it('rejects an invalid backup without opening the modal', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    renderPage()

    await importBackupFile(user, '{"schemaVersion": 99}', 'bad.json')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Backup inválido/,
    )
    expect(
      screen.queryByRole('dialog', { name: 'Restaurar backup?' }),
    ).not.toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(await repository.exportAll()).toEqual(sampleData())
  })

  it('downloads one CSV per entity with a UTF-8 BOM', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

    expect(savedFiles).toHaveLength(1)
    const saved = savedFiles[0]
    expect(saved).toBeDefined()
    expect(saved!.suggestedName).toBe(
      `envelope-budget-balanceSources-${isoDate()}.csv`,
    )
    expect(saved!.mimeType).toBe('text/csv;charset=utf-8')
    expect(saved!.content).toContain(
      '\uFEFFid,name,initialBalance,minimumBalance,isArchived',
    )
    expect(
      await screen.findByText(/CSV de Fontes de saldo exportado/),
    ).toBeInTheDocument()
  })

  describe('save result feedback (completed vs cancelled)', () => {
    function renderWithSaveResult(result: FileOperationResult) {
      return render(
        <BackupModal
          service={service}
          backupFile={createBackupFilePort({
            async saveTextFile() {
              return result
            },
          })}
          isOpen
          onClose={() => {}}
        />,
      )
    }

    it('JSON completed (confirmed): shows exported notice and updates last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'confirmed' })

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      expect(
        await screen.findByText('Backup JSON exportado.'),
      ).toBeInTheDocument()
      expect(localStorage.getItem('envelope-budget.lastExport')).not.toBeNull()
    })

    it('JSON completed (unconfirmed anchor): mostra aviso honesto de download iniciado sem atualizar o timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'unconfirmed' })

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      expect(
        await screen.findByText('Download do backup JSON iniciado.'),
      ).toBeInTheDocument()
      expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('JSON cancelled: stays silent and does not update the last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'cancelled' })

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      await vi.waitFor(() => {
        expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('CSV completed (confirmed): shows exported notice', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'confirmed' })

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      expect(
        await screen.findByText('CSV de Fontes de saldo exportado.'),
      ).toBeInTheDocument()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('CSV completed (unconfirmed anchor): mostra aviso honesto de download iniciado', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'unconfirmed' })

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      expect(
        await screen.findByText('Download do CSV de Fontes de saldo iniciado.'),
      ).toBeInTheDocument()
      expect(screen.queryByText('CSV de Fontes de saldo exportado.')).toBeNull()
    })

    it('CSV cancelled: stays silent with no success or error message', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'cancelled' })

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      await vi.waitFor(() => {
        expect(
          screen.queryByText(/CSV de Fontes de saldo exportado/),
        ).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('Modal "Baixar backup atual" completed (confirmed): shows exported notice and updates last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'confirmed' })

      await importBackupFile(user, backupFile(sampleData()))

      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      expect(
        await screen.findByText('Backup JSON exportado.'),
      ).toBeInTheDocument()
      expect(localStorage.getItem('envelope-budget.lastExport')).not.toBeNull()
    })

    it('Modal "Baixar backup atual" completed (unconfirmed anchor): mostra aviso honesto de download iniciado sem atualizar o timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'completed', delivery: 'unconfirmed' })

      await importBackupFile(user, backupFile(sampleData()))

      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      expect(
        await screen.findByText('Download do backup JSON iniciado.'),
      ).toBeInTheDocument()
      expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('Modal "Baixar backup atual" cancelled: stays silent and does not update last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithSaveResult({ status: 'cancelled' })

      await importBackupFile(user, backupFile(sampleData()))

      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      await vi.waitFor(() => {
        expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })
  })

  describe('openTextFile for import (import edge plugged into the port)', () => {
    async function importViaPort(
      user: ReturnType<typeof userEvent.setup>,
      result: FileOperationResult & { content?: string; filename?: string },
    ): Promise<void> {
      const openTextFile = vi.fn(async () => result)
      renderPage(createBackupFilePort({ openTextFile }))
      await user.click(screen.getByRole('button', { name: 'Importar JSON' }))
      return
    }

    it('completed: opens the modal gate with the port content and filename', async () => {
      const user = userEvent.setup()
      await importViaPort(user, {
        status: 'completed',
        delivery: 'confirmed',
        content: backupFile(sampleData()),
        filename: 'backup.json',
      })

      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      expect(
        within(dialog).getByText('Resumo do backup importado'),
      ).toBeInTheDocument()
      expect(within(dialog).getByText('backup.json')).toBeInTheDocument()
    })

    it('completed: restores after confirmation (data replaced)', async () => {
      const user = userEvent.setup()
      const empty: BackupData = {
        balanceSources: [],
        incomeCategories: [],
        expenseEnvelopes: [],
        transactions: [],
        toolboxNotes: [],
      }
      await importViaPort(user, {
        status: 'completed',
        delivery: 'confirmed',
        content: backupFile(empty),
        filename: 'backup.json',
      })

      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      await user.click(
        within(dialog).getByRole('button', { name: 'Restaurar e substituir' }),
      )

      expect(await screen.findByText(/Backup importado/)).toBeInTheDocument()
      expect(await repository.exportAll()).toEqual(empty)
    })

    it('invalid content: error alert without opening the modal', async () => {
      const user = userEvent.setup()
      await importViaPort(user, {
        status: 'completed',
        delivery: 'confirmed',
        content: '{"schemaVersion": 99}',
        filename: 'bad.json',
      })

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /Backup inválido/,
      )
      expect(
        screen.queryByRole('dialog', { name: 'Restaurar backup?' }),
      ).not.toBeInTheDocument()
    })

    it('cancelled: stays silent — no dialog, no alert, no status', async () => {
      const user = userEvent.setup()
      await importViaPort(user, { status: 'cancelled' })

      await vi.waitFor(() => {
        expect(
          screen.queryByRole('dialog', { name: 'Restaurar backup?' }),
        ).not.toBeInTheDocument()
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(await repository.exportAll()).toEqual(sampleData())
    })

    it('passes the JSON accept filter to the port', async () => {
      const user = userEvent.setup()
      const openTextFile = vi.fn(async () => ({ status: 'cancelled' }) as const)
      renderPage(createBackupFilePort({ openTextFile }))

      await user.click(screen.getByRole('button', { name: 'Importar JSON' }))

      expect(openTextFile).toHaveBeenCalledWith({
        accept: [{ accept: { 'application/json': ['.json'] } }],
      })
    })
  })

  describe('isBusy blocking behavior', () => {
    it('disables all action buttons while exportJson is running', async () => {
      const user = userEvent.setup()
      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((resolve) => {
        resolveExport = resolve
      })

      const spyService = {
        exportJson: vi.fn(() => pendingExport),
      } as unknown as BackupService

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      const exportJsonBtn = screen.getByRole('button', {
        name: 'Exportar JSON',
      })
      const importJsonBtn = screen.getByRole('button', {
        name: 'Importar JSON',
      })
      const csvButtons = screen.getAllByRole('button', {
        name: /Fontes de saldo|Receitas|Envelopes|Movimentações/,
      })

      // Click export JSON - starts async operation
      await user.click(exportJsonBtn)

      // All action buttons should be disabled while isBusy is true
      expect(exportJsonBtn).toBeDisabled()
      expect(importJsonBtn).toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).toBeDisabled()
      }

      // Resolve the export
      resolveExport!('{}')
      await waitFor(() => expect(savedFiles).toHaveLength(1))

      // Buttons should be enabled again after completion
      expect(exportJsonBtn).not.toBeDisabled()
      expect(importJsonBtn).not.toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).not.toBeDisabled()
      }
    })

    it('disables all action buttons while exportCsv is running', async () => {
      const user = userEvent.setup()
      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((resolve) => {
        resolveExport = resolve
      })

      const spyService = {
        exportCsv: vi.fn(() => pendingExport),
      } as unknown as BackupService

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      const exportJsonBtn = screen.getByRole('button', {
        name: 'Exportar JSON',
      })
      const importJsonBtn = screen.getByRole('button', {
        name: 'Importar JSON',
      })
      const csvButtons = screen.getAllByRole('button', {
        name: /Fontes de saldo|Receitas|Envelopes|Movimentações/,
      })

      // Click first CSV button - starts async operation
      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      // All action buttons should be disabled while isBusy is true
      expect(exportJsonBtn).toBeDisabled()
      expect(importJsonBtn).toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).toBeDisabled()
      }

      // Resolve the export
      resolveExport!('id,name\n1,test')
      await waitFor(() => expect(savedFiles).toHaveLength(1))

      // Buttons should be enabled again after completion
      expect(exportJsonBtn).not.toBeDisabled()
      expect(importJsonBtn).not.toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).not.toBeDisabled()
      }
    })

    it('disables all main page action buttons while restore is running (handleRestoreConfirm)', async () => {
      const user = userEvent.setup()
      let resolveRestore: (value: undefined) => void
      const pendingRestore = new Promise<void>((resolve) => {
        resolveRestore = resolve
      })

      const spyService = {
        exportJson: vi.fn().mockResolvedValue('{}'),
        readBackup: vi.fn().mockReturnValue({
          balanceSources: [],
          incomeCategories: [],
          expenseEnvelopes: [],
          transactions: [],
        }),
        getRestoreSummary: vi.fn().mockReturnValue({
          metadata: {
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            counts: {
              balanceSources: 0,
              incomeCategories: 0,
              expenseEnvelopes: 0,
              transactions: 0,
            },
            archivedCounts: {
              balanceSources: 0,
              incomeCategories: 0,
              expenseEnvelopes: 0,
              transactions: 0,
            },
            dateRange: { earliest: null, latest: null },
          },
          warning: '',
        }),
        restoreBackup: vi.fn(() => pendingRestore),
      } as unknown as BackupService

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      const exportJsonBtn = screen.getByRole('button', {
        name: 'Exportar JSON',
      })
      const importJsonBtn = screen.getByRole('button', {
        name: 'Importar JSON',
      })
      const csvButtons = screen.getAllByRole('button', {
        name: /Fontes de saldo|Receitas|Envelopes|Movimentações/,
      })

      await importBackupFile(
        user,
        JSON.stringify({
          schemaVersion: 1,
          balanceSources: [],
          incomeCategories: [],
          expenseEnvelopes: [],
          transactions: [],
        }),
      )

      // Modal should be open
      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      const confirmBtn = within(dialog).getByRole('button', {
        name: 'Restaurar e substituir',
      })

      // Click confirm - starts async restore (modal closes first, then isBusy becomes true)
      await user.click(confirmBtn)

      // Modal should be closed now
      expect(
        screen.queryByRole('dialog', { name: 'Restaurar backup?' }),
      ).not.toBeInTheDocument()

      // All action buttons in main page should be disabled while isBusy is true
      expect(exportJsonBtn).toBeDisabled()
      expect(importJsonBtn).toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).toBeDisabled()
      }

      // Resolve the restore
      resolveRestore!(undefined)
      await screen.findByText(/Backup importado/)

      // Buttons should be enabled again after completion
      expect(exportJsonBtn).not.toBeDisabled()
      expect(importJsonBtn).not.toBeDisabled()
      for (const btn of csvButtons) {
        expect(btn).not.toBeDisabled()
      }
    })

    it('shows notice message while isBusy is true (role=status not blocked)', async () => {
      const user = userEvent.setup()
      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((resolve) => {
        resolveExport = resolve
      })

      const spyService = {
        exportJson: vi.fn(() => pendingExport),
      } as unknown as BackupService

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      // Click export JSON - starts async operation
      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      // Resolve the export first - notice is set after await but before finally
      resolveExport!('{}')

      // Wait for notice to appear (it's set while isBusy is still true)
      const notice = await screen.findByRole('status')
      expect(notice).toHaveTextContent('Backup JSON exportado.')

      // Notice should be visible (isBusy becomes false in finally, but notice persists via useTransientWarning)
      expect(notice).toBeInTheDocument()

      await waitFor(() => expect(savedFiles).toHaveLength(1))
    })

    it('shows error alert while isBusy is true and keeps it visible (role=alert not blocked)', async () => {
      const user = userEvent.setup()
      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((_resolve, reject) => {
        resolveExport = () => reject(new Error('Falha ao exportar'))
      })

      const spyService = {
        exportJson: vi.fn(() => pendingExport),
      } as unknown as BackupService

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      // Click export JSON - starts async operation
      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      // Resolve the export with error first - error is set in catch while isBusy is still true
      resolveExport!('{}')

      // Wait for error to appear (it's set while isBusy is still true)
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Falha ao exportar')

      // Error should be visible
      expect(alert).toBeInTheDocument()

      await waitFor(() => expect(savedFiles).toHaveLength(0))

      // Error should remain visible after busy completes (until dismissed by next action)
      expect(alert).toBeInTheDocument()
    })

    it('modal remains accessible (can be cancelled) while isBusy is true from another operation', async () => {
      const user = userEvent.setup()

      // First, create a pending restore (modal open) without starting a busy operation
      const spyService = {
        exportJson: vi.fn(() => pendingExport),
        readBackup: vi.fn().mockReturnValue({
          balanceSources: [],
          incomeCategories: [],
          expenseEnvelopes: [],
          transactions: [],
        }),
        getRestoreSummary: vi.fn().mockReturnValue({
          metadata: {
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            counts: {
              balanceSources: 0,
              incomeCategories: 0,
              expenseEnvelopes: 0,
              transactions: 0,
            },
            archivedCounts: {
              balanceSources: 0,
              incomeCategories: 0,
              expenseEnvelopes: 0,
              transactions: 0,
            },
            dateRange: { earliest: null, latest: null },
          },
          warning: '',
        }),
        restoreBackup: vi.fn().mockResolvedValue(undefined),
      } as unknown as BackupService

      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((resolve) => {
        resolveExport = resolve
      })

      render(
        <BackupModal
          service={spyService}
          backupFile={createBackupFilePort()}
          isOpen
          onClose={() => {}}
        />,
      )

      await importBackupFile(
        user,
        JSON.stringify({
          schemaVersion: 1,
          balanceSources: [],
          incomeCategories: [],
          expenseEnvelopes: [],
          transactions: [],
        }),
      )

      // Modal should be open
      const dialog = await screen.findByRole('dialog', {
        name: 'Restaurar backup?',
      })
      expect(dialog).toBeInTheDocument()

      // Now start a separate busy operation (export JSON) while modal is open
      spyService.exportJson = vi.fn(() => pendingExport)

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      // Modal should still be open and accessible
      expect(
        await screen.findByRole('dialog', { name: 'Restaurar backup?' }),
      ).toBeInTheDocument()

      // Modal buttons should be disabled because isBusy is true (passed as prop)
      const cancelBtn = within(dialog).getByRole('button', { name: 'Cancelar' })
      const downloadCurrentBtn = within(dialog).getByRole('button', {
        name: 'Baixar backup atual',
      })
      const confirmBtn = within(dialog).getByRole('button', {
        name: 'Restaurar e substituir',
      })
      expect(cancelBtn).toBeDisabled()
      expect(downloadCurrentBtn).toBeDisabled()
      expect(confirmBtn).toBeDisabled()

      // Resolve the export
      resolveExport!('{}')
      await waitFor(() => expect(savedFiles).toHaveLength(1))

      // Modal should still be open after busy completes
      expect(
        await screen.findByRole('dialog', { name: 'Restaurar backup?' }),
      ).toBeInTheDocument()

      // Now modal buttons should be enabled again
      expect(cancelBtn).not.toBeDisabled()
      expect(downloadCurrentBtn).not.toBeDisabled()
      expect(confirmBtn).not.toBeDisabled()
    })
  })

  describe('UI/UX (T5, T6)', () => {
    it('T5: "Importar JSON" sem classe âmbar (padrão neutro slate) e tooltip de atenção', () => {
      renderPage()

      const importBtn = screen.getByRole('button', { name: 'Importar JSON' })
      // O sinal de risco migrou para o modal; o botão fica neutro.
      expect(importBtn.className).not.toContain('amber')
      // Tooltip restaurado: o aviso destrutivo fica a um hover de distância.
      expect(importBtn).toHaveAttribute(
        'title',
        'Atenção: importar substitui todos os dados atuais',
      )
    })

    it('T6: card JSON com 2 frases (uma por linha) e sem "Versão do arquivo"', () => {
      renderPage()

      const jsonCard = screen.getByRole('region', {
        name: 'Backup completo (JSON)',
      })
      expect(jsonCard).toHaveTextContent(
        'Exportar salva todo o estado da aplicação em um arquivo.',
      )
      expect(jsonCard).toHaveTextContent(
        'Importar substitui todos os dados atuais por um arquivo de backup previamente salvo.',
      )
      expect(jsonCard).not.toHaveTextContent('Versão do arquivo')
    })

    it('T6: card CSV com 3 frases (uma por linha)', () => {
      renderPage()

      const csvCard = screen.getByRole('region', { name: 'Exportar CSV' })
      expect(csvCard).toHaveTextContent(
        'Um arquivo por grupo, com todos os registros, inclusive arquivados.',
      )
      expect(csvCard).toHaveTextContent(
        'Compatível com planilhas, valores em reais (ex.: 1.234,56).',
      )
      expect(csvCard).toHaveTextContent('O CSV não restaura dados.')
    })

    it('mantém o wrapper space-y-8 entre os cartões JSON e CSV no modal', () => {
      renderPage()
      const jsonCard = screen.getByRole('region', {
        name: 'Backup completo (JSON)',
      })
      const csvCard = screen.getByRole('region', { name: 'Exportar CSV' })
      const breathing = jsonCard.closest('.space-y-8')
      expect(breathing).not.toBeNull()
      expect(breathing!.contains(csvCard)).toBe(true)
    })
  })
})
