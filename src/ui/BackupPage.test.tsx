import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BackupService } from '../application/backup-service'
import { BACKUP_SCHEMA_VERSION } from '../application/backup-schema'
import type { BackupData } from '../application/ports'
import { isoDate } from '../domain/period'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import {
  DownloadCancelledError,
  type DownloadMethod,
  type DownloadOptions,
} from './download'
import { BackupPage } from './BackupPage'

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

describe('BackupPage (UI smoke)', () => {
  let repository: InMemoryBackupRepository
  let service: BackupService
  let downloads: DownloadOptions[]

  beforeEach(() => {
    repository = new InMemoryBackupRepository()
    repository.seed(sampleData())
    service = new BackupService(repository)
    downloads = []
    localStorage.clear()
    vi.clearAllMocks()
  })

  function renderPage() {
    return render(
      <BackupPage
        service={service}
        download={async (options) => {
          downloads.push(options)
        }}
      />,
    )
  }

  function fileInput(container: HTMLElement): HTMLInputElement {
    return container.querySelector('input[type="file"]') as HTMLInputElement
  }

  it('downloads a versioned JSON backup', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

    expect(downloads).toHaveLength(1)
    const download = downloads[0]
    expect(download).toBeDefined()
    expect(download!.filename).toBe(`envelope-budget-backup-${isoDate()}.json`)
    expect(download!.mimeType).toBe('application/json')
    const file = JSON.parse(download!.content)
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
    const view = renderPage()

    const empty: BackupData = {
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
      toolboxNotes: [],
    }
    const file = new File([backupFile(empty)], 'backup.json', {
      type: 'application/json',
    })
    await user.upload(fileInput(view.container), file)

    // The gate opens with a dry-run preview; no native confirm() anymore.
    const dialog = await screen.findByRole('dialog')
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
    const view = renderPage()

    const file = new File([backupFile(sampleData())], 'backup.json', {
      type: 'application/json',
    })
    await user.upload(fileInput(view.container), file)

    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
    )

    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(downloads[0]).toBeDefined()
    expect(downloads[0]!.filename).toBe(
      `envelope-budget-backup-${isoDate()}.json`,
    )
    // The gate stays open and the current data is untouched.
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(await repository.exportAll()).toEqual(sampleData())
    expect(localStorage.getItem('envelope-budget.lastExport')).not.toBeNull()
    expect(
      await screen.findByText('Backup JSON exportado.'),
    ).toBeInTheDocument()
  })

  it('aborts the import when the modal is cancelled', async () => {
    const user = userEvent.setup()
    const view = renderPage()

    const file = new File([backupFile(sampleData())], 'backup.json', {
      type: 'application/json',
    })
    await user.upload(fileInput(view.container), file)

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText(/Backup importado/)).not.toBeInTheDocument()
    expect(await repository.exportAll()).toEqual(sampleData())
  })

  it('rejects an invalid backup without opening the modal', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    const view = renderPage()

    const bad = new File(['{"schemaVersion": 99}'], 'bad.json', {
      type: 'application/json',
    })
    await user.upload(fileInput(view.container), bad)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Backup inválido/,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(await repository.exportAll()).toEqual(sampleData())
  })

  it('downloads one CSV per entity with a UTF-8 BOM', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

    expect(downloads).toHaveLength(1)
    const download = downloads[0]
    expect(download).toBeDefined()
    expect(download!.filename).toBe(
      `envelope-budget-balanceSources-${isoDate()}.csv`,
    )
    expect(download!.mimeType).toBe('text/csv;charset=utf-8')
    expect(download!.content).toContain(
      '\uFEFFid,name,initialBalance,minimumBalance,isArchived',
    )
    expect(
      await screen.findByText(/CSV de Fontes de saldo exportado/),
    ).toBeInTheDocument()
  })

  describe('download method feedback (picker vs anchor)', () => {
    function renderWithMethod(method: DownloadMethod) {
      return render(
        <BackupPage
          service={service}
          download={async (options) => {
            downloads.push(options)
            return method
          }}
        />,
      )
    }

    it('JSON anchor: shows started notice and does not update last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithMethod('anchor')

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      expect(
        await screen.findByText('Download do backup JSON iniciado.'),
      ).toBeInTheDocument()
      expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('CSV anchor: shows started notice and does not update last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithMethod('anchor')

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      expect(
        await screen.findByText(
          'Download do CSV de Fontes de saldo iniciado.',
        ),
      ).toBeInTheDocument()
      expect(
        screen.queryByText(/CSV de Fontes de saldo exportado/),
      ).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('CSV picker: shows exported notice and does not update last export timestamp', async () => {
      const user = userEvent.setup()
      renderWithMethod('picker')

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      expect(
        await screen.findByText('CSV de Fontes de saldo exportado.'),
      ).toBeInTheDocument()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('Modal "Baixar backup atual" anchor: shows started notice and does not update last export timestamp', async () => {
      const user = userEvent.setup()
      const view = renderWithMethod('anchor')

      const file = new File([backupFile(sampleData())], 'backup.json', {
        type: 'application/json',
      })
      await user.upload(fileInput(view.container), file)

      const dialog = await screen.findByRole('dialog')
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      expect(
        await screen.findByText('Download do backup JSON iniciado.'),
      ).toBeInTheDocument()
      expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('Modal "Baixar backup atual" picker: shows exported notice and updates last export timestamp', async () => {
      const user = userEvent.setup()
      const view = renderWithMethod('picker')

      const file = new File([backupFile(sampleData())], 'backup.json', {
        type: 'application/json',
      })
      await user.upload(fileInput(view.container), file)

      const dialog = await screen.findByRole('dialog')
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      expect(
        await screen.findByText('Backup JSON exportado.'),
      ).toBeInTheDocument()
      expect(localStorage.getItem('envelope-budget.lastExport')).not.toBeNull()
    })
  })

  describe('cancelled save dialog (DownloadCancelledError)', () => {
    function renderCancelledPage() {
      return render(
        <BackupPage
          service={service}
          download={async () => {
            throw new DownloadCancelledError()
          }}
        />,
      )
    }

    it('JSON: stays silent and does not update the last export timestamp', async () => {
      const user = userEvent.setup()
      renderCancelledPage()

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      await vi.waitFor(() => {
        expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('Baixar backup atual (Modal): stays silent and does not update last export timestamp when cancelled', async () => {
      const user = userEvent.setup()
      const view = renderCancelledPage()

      const file = new File([backupFile(sampleData())], 'backup.json', {
        type: 'application/json',
      })
      await user.upload(fileInput(view.container), file)

      const dialog = await screen.findByRole('dialog')
      await user.click(
        within(dialog).getByRole('button', { name: 'Baixar backup atual' }),
      )

      await vi.waitFor(() => {
        expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(localStorage.getItem('envelope-budget.lastExport')).toBeNull()
    })

    it('CSV: stays silent with no success or error message', async () => {
      const user = userEvent.setup()
      renderCancelledPage()

      await user.click(screen.getByRole('button', { name: 'Fontes de saldo' }))

      await vi.waitFor(() => {
        expect(
          screen.queryByText(/CSV de Fontes de saldo exportado/),
        ).toBeNull()
      })
      expect(screen.queryByRole('alert')).toBeNull()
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
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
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
      await waitFor(() => expect(downloads).toHaveLength(1))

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
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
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
      await waitFor(() => expect(downloads).toHaveLength(1))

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
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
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

      // Upload a valid backup file to open the modal
      const file = new File(
        [
          JSON.stringify({
            schemaVersion: 1,
            balanceSources: [],
            incomeCategories: [],
            expenseEnvelopes: [],
            transactions: [],
          }),
        ],
        'backup.json',
        { type: 'application/json' },
      )
      await user.upload(screen.getByLabelText('Arquivo de backup JSON'), file)

      // Modal should be open
      const dialog = await screen.findByRole('dialog')
      const confirmBtn = within(dialog).getByRole('button', {
        name: 'Restaurar e substituir',
      })

      // Click confirm - starts async restore (modal closes first, then isBusy becomes true)
      await user.click(confirmBtn)

      // Modal should be closed now
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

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
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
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

      await waitFor(() => expect(downloads).toHaveLength(1))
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
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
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

      await waitFor(() => expect(downloads).toHaveLength(0))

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

      render(
        <BackupPage
          service={spyService}
          download={async (options) => {
            downloads.push(options)
          }}
        />,
      )

      // Upload a valid backup file to open the modal
      const file = new File(
        [
          JSON.stringify({
            schemaVersion: 1,
            balanceSources: [],
            incomeCategories: [],
            expenseEnvelopes: [],
            transactions: [],
          }),
        ],
        'backup.json',
        { type: 'application/json' },
      )
      await user.upload(screen.getByLabelText('Arquivo de backup JSON'), file)

      // Modal should be open
      const dialog = await screen.findByRole('dialog')
      expect(dialog).toBeInTheDocument()

      // Now start a separate busy operation (export JSON) while modal is open
      let resolveExport: (value: string) => void
      const pendingExport = new Promise<string>((resolve) => {
        resolveExport = resolve
      })
      spyService.exportJson = vi.fn(() => pendingExport)

      await user.click(screen.getByRole('button', { name: 'Exportar JSON' }))

      // Modal should still be open and accessible
      expect(await screen.findByRole('dialog')).toBeInTheDocument()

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
      await waitFor(() => expect(downloads).toHaveLength(1))

      // Modal should still be open after busy completes
      expect(await screen.findByRole('dialog')).toBeInTheDocument()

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
        'Compatível com planilhas, valores em centavos.',
      )
      expect(csvCard).toHaveTextContent('O CSV não restaura dados.')
    })

    it('mantém o wrapper space-y-6 e adiciona uma camada aninhada space-y-10 entre os cartões JSON e CSV', () => {
      renderPage()
      const jsonCard = screen.getByRole('region', {
        name: 'Backup completo (JSON)',
      })
      const csvCard = screen.getByRole('region', { name: 'Exportar CSV' })
      const breathing = jsonCard.closest('.space-y-10')
      expect(breathing).not.toBeNull()
      expect(breathing!.contains(csvCard)).toBe(true)
      expect(jsonCard.closest('.space-y-6')).not.toBeNull()
    })
  })
})
