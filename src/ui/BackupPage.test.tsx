import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BackupService } from '../application/backup-service'
import { BACKUP_SCHEMA_VERSION } from '../application/backup-schema'
import type { BackupData } from '../application/ports'
import { isoDate } from '../domain/period'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import { BackupPage, type DownloadOptions } from './BackupPage'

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
  })

  function renderPage() {
    return render(
      <BackupPage
        service={service}
        download={(options) => downloads.push(options)}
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

  it('downloads the current backup from the modal gate without restoring', async () => {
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

    await user.click(screen.getByRole('button', { name: 'Fontes de Saldo' }))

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
      await screen.findByText(/CSV de Fontes de Saldo exportado/),
    ).toBeInTheDocument()
  })
})
