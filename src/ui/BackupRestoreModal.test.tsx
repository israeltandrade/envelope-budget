import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { BackupService } from '../application/backup-service'
import { BACKUP_SCHEMA_VERSION } from '../application/backup-schema'
import type { BackupData } from '../application/ports'
import { isoDate } from '../domain/period'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import { BackupRestoreModal } from './BackupRestoreModal'
import type { DownloadOptions } from './BackupPage'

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

describe('BackupRestoreModal', () => {
  let repository: InMemoryBackupRepository
  let service: BackupService
  let downloads: DownloadOptions[]
  let onCancel: Mock<() => void>
  let onConfirm: Mock<() => void>

  beforeEach(() => {
    repository = new InMemoryBackupRepository()
    repository.seed(sampleData())
    service = new BackupService(repository)
    downloads = []
    onCancel = vi.fn<() => void>()
    onConfirm = vi.fn<() => void>()
  })

  function renderModal(
    props: Partial<{
      isOpen: boolean
      isBusy: boolean
    }> = {},
  ) {
    return render(
      <BackupRestoreModal
        service={service}
        download={(options) => downloads.push(options)}
        isOpen={props.isOpen ?? true}
        isBusy={props.isBusy ?? false}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    )
  }

  it('renders nothing when isOpen is false', () => {
    renderModal({ isOpen: false })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the confirmation title and warning text', () => {
    renderModal()

    expect(
      screen.getByRole('heading', { name: 'Restaurar backup?' }),
    ).toBeInTheDocument()
    const warning = screen
      .getByText(/Importar o backup substituirá/)
      .closest('p')
    expect(warning).toBeInTheDocument()
    expect(warning).toHaveTextContent(/substituirá TODOS os dados atuais/)
    expect(warning).toHaveTextContent(/baixar um backup do estado atual/)
    // No dry-run preview without a summary.
    expect(
      screen.queryByLabelText('Resumo do backup importado'),
    ).not.toBeInTheDocument()
  })

  it('shows the dry-run preview when a summary is provided', () => {
    const json = JSON.stringify({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      ...sampleData(),
    })
    const summary = service.getRestoreSummary(json)

    render(
      <BackupRestoreModal
        service={service}
        download={(options) => downloads.push(options)}
        isOpen={true}
        isBusy={false}
        summary={summary}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    )

    const preview = screen.getByLabelText('Resumo do backup importado')
    expect(preview).toHaveTextContent('4 itens no total, 0 arquivados')
    expect(preview).toHaveTextContent(
      'Movimentações de 09/12/2026 a 09/12/2026',
    )
    expect(preview).toHaveTextContent(/substituirá todos os dados atuais/)
  })

  it('renders three buttons in correct order: Cancelar, Baixar backup atual, Restaurar e substituir', () => {
    renderModal()

    const dialog = screen.getByRole('dialog')
    const buttons = within(dialog).getAllByRole('button')

    expect(buttons).toHaveLength(3)
    expect(buttons[0]).toHaveTextContent('Cancelar')
    expect(buttons[1]).toHaveTextContent('Baixar backup atual')
    expect(buttons[2]).toHaveTextContent('Restaurar e substituir')
  })

  it('download button has the same outline style as Cancelar', () => {
    renderModal()

    const dialog = screen.getByRole('dialog')
    const buttons = within(dialog).getAllByRole('button')
    const cancelBtn = buttons[0]!
    const downloadBtn = buttons[1]!

    expect(downloadBtn.className).toBe(cancelBtn.className)
  })

  it('downloads the current backup JSON with correct filename and content', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(downloads).toHaveLength(1)
    const download = downloads[0]
    expect(download).toBeDefined()
    expect(download!.filename).toBe(`envelope-budget-backup-${isoDate()}.json`)
    expect(download!.mimeType).toBe('application/json')
    const file = JSON.parse(download!.content)
    expect(file.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(file.balanceSources).toHaveLength(1)
    expect(file.transactions).toHaveLength(1)
  })

  it('shows loading label while downloading and prevents duplicate clicks', async () => {
    const user = userEvent.setup()
    let resolveExport: (value: string) => void
    const pendingExport = new Promise<string>((resolve) => {
      resolveExport = resolve
    })

    const spyService = {
      exportJson: vi.fn(() => pendingExport),
    } as unknown as BackupService

    render(
      <BackupRestoreModal
        service={spyService}
        download={(options) => downloads.push(options)}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
      />,
    )

    const downloadBtn = screen.getByRole('button', {
      name: 'Baixar backup atual',
    })

    // First click starts the download
    await user.click(downloadBtn)
    expect(downloadBtn).toHaveTextContent('Baixando…')
    expect(downloadBtn).toBeDisabled()

    // Second click on disabled button should not trigger another export
    await user.click(downloadBtn)
    expect(spyService.exportJson).toHaveBeenCalledTimes(1)

    // Resolve the export and verify download happens
    resolveExport!('{}')
    await waitFor(() => expect(downloads).toHaveLength(1))

    expect(downloadBtn).toHaveTextContent('Baixar backup atual')
    expect(downloadBtn).not.toBeDisabled()
  })

  it('disables all buttons when isBusy is true', () => {
    renderModal({ isBusy: true })

    const dialog = screen.getByRole('dialog')
    const buttons = within(dialog).getAllByRole('button')

    buttons.forEach((btn) => {
      expect(btn).toBeDisabled()
    })
  })

  it('download button is disabled when isBusy is true (independently)', () => {
    renderModal({ isBusy: true })

    const downloadBtn = screen.getByRole('button', {
      name: 'Baixar backup atual',
    })
    expect(downloadBtn).toBeDisabled()
  })

  it('shows error alert when exportJson fails', async () => {
    const user = userEvent.setup()
    const errorService = {
      exportJson: vi.fn().mockRejectedValue(new Error('Falha ao exportar')),
    } as unknown as BackupService

    render(
      <BackupRestoreModal
        service={errorService}
        download={(options) => downloads.push(options)}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Falha ao exportar/,
    )
    expect(downloads).toHaveLength(0)
  })

  it('calls onCancel when Cancelar is clicked', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('calls onConfirm when Restaurar e substituir is clicked', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(
      screen.getByRole('button', { name: 'Restaurar e substituir' }),
    )

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('calls onCancel when Escape key is pressed', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('calls onCancel when backdrop (overlay) is clicked', async () => {
    const user = userEvent.setup()
    renderModal()

    // Click the overlay (the fixed inset-0 div) — target the backdrop behind the dialog
    const backdrop = screen.getByTestId('modal-backdrop')
    // If no test-id, click the overlay via container
    await user.click(screen.getByRole('dialog').parentElement!)

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('traps focus: Tab cycles from last to first focusable element', async () => {
    const user = userEvent.setup()
    renderModal()

    // Focus starts on Cancelar button
    const cancelBtn = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancelBtn).toHaveFocus()

    // Tab forward through all buttons
    await user.tab()
    expect(screen.getByRole('button', { name: 'Baixar backup atual' })).toHaveFocus()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Restaurar e substituir' })).toHaveFocus()

    // Tab again should wrap to first
    await user.tab()
    expect(cancelBtn).toHaveFocus()
  })

  it('traps focus: Shift+Tab cycles from first to last focusable element', async () => {
    const user = userEvent.setup()
    renderModal()

    const cancelBtn = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancelBtn).toHaveFocus()

    // Shift+Tab from first should wrap to last
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Restaurar e substituir' })).toHaveFocus()
  })
})
