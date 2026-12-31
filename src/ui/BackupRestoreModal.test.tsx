import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import {
  BackupService,
  type RestoreSummary,
} from '../application/backup-service'
import { BACKUP_SCHEMA_VERSION } from '../application/backup-schema'
import type { BackupData } from '../application/ports'
import { isoDate } from '../domain/period'
import { createBackupFilePort as createBackupFilePortBase } from '../test/backup-file-port-mock'
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import { BackupRestoreModal } from './BackupRestoreModal'
import type {
  BackupFilePort,
  CompletedFileOperation,
  FileOperationResult,
} from '../runtime/ports'

const EXPORTED_AT = '2026-12-10T18:00:00.000Z'

/**
 * Expectativa de "Gerado em" derivada por um pipeline INDEPENDENTE do
 * helper de produção (Intl/ICU em vez dos getters de Date), sob o mesmo
 * contrato de fuso local do SUT: valida a matemática de data (18:00Z =
 * 15:00 em America/Sao_Paulo) e o formato `dd/mm/aaaa às HH:mm` sem ser
 * tautológica e sem depender de um TZ fixo — mutar `TZ` em runtime não é
 * respeitado pelo Node do CI (v22), então o teste passa em QUALQUER fuso.
 */
function expectedGeradoEm(iso: string): string {
  const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)!.value
  return `${part('day')}/${part('month')}/${part('year')} às ${part('hour')}:${part('minute')}`
}

function summaryFrom(
  data: BackupData,
  overrides: Record<string, unknown> = {},
) {
  return JSON.stringify({
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: EXPORTED_AT,
    ...data,
    ...overrides,
  })
}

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
  let savedFiles: Array<{
    suggestedName: string
    content: string
    mimeType: string
  }> = []
  let onCancel: Mock<() => void>
  let onConfirm: Mock<() => void>
  let onDownloadSuccess: Mock<(result: CompletedFileOperation) => Promise<void>>

  beforeEach(() => {
    repository = new InMemoryBackupRepository()
    repository.seed(sampleData())
    service = new BackupService(repository)
    savedFiles = []
    onCancel = vi.fn<() => void>()
    onConfirm = vi.fn<() => void>()
    onDownloadSuccess =
      vi.fn<(result: CompletedFileOperation) => Promise<void>>()
  })

  function createBackupFilePort(
    overrides: Partial<BackupFilePort> = {},
  ): BackupFilePort {
    return createBackupFilePortBase({
      async saveTextFile(options) {
        savedFiles.push(options)
        return { status: 'completed', delivery: 'confirmed' }
      },
      ...overrides,
    })
  }

  function createBackupFilePortWithTracking(
    saveImpl: (options: {
      suggestedName: string
      content: string
      mimeType: string
    }) => Promise<FileOperationResult>,
  ): BackupFilePort {
    return createBackupFilePortBase({
      async saveTextFile(options) {
        savedFiles.push(options)
        return saveImpl(options)
      },
    })
  }

  function renderModal(
    props: Partial<{
      isOpen: boolean
      isBusy: boolean
      summary: RestoreSummary
      filename: string
      backupFile: BackupFilePort
    }> = {},
  ) {
    return render(
      <BackupRestoreModal
        service={service}
        backupFile={props.backupFile ?? createBackupFilePort()}
        isOpen={props.isOpen ?? true}
        isBusy={props.isBusy ?? false}
        summary={props.summary}
        filename={props.filename}
        onCancel={onCancel}
        onConfirm={onConfirm}
        onDownloadSuccess={onDownloadSuccess}
      />,
    )
  }

  it('renders nothing when isOpen is false', () => {
    renderModal({ isOpen: false })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the confirmation title and two-line lead', () => {
    renderModal()

    expect(
      screen.getByRole('heading', { name: 'Restaurar backup?' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Esta operação substituirá todos os dados atuais do dispositivo pelos dados contidos no arquivo.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('A ação não poderá ser desfeita.'),
    ).toBeInTheDocument()
    // No dry-run preview without a summary.
    expect(
      screen.queryByLabelText('Resumo do backup importado'),
    ).not.toBeInTheDocument()
    // Largura/respiro do modal: max-w-2xl com p-8; lead alinhado à
    // esquerda (text-left, text-pretty) acompanhando o bloco de resumo.
    expect(screen.getByRole('dialog')).toHaveClass('max-w-2xl', 'p-8')
    expect(
      screen.getByText(
        'Esta operação substituirá todos os dados atuais do dispositivo pelos dados contidos no arquivo.',
      ),
    ).toHaveClass('text-left', 'text-pretty')
  })

  it('shows the key-value resumo when a summary is provided', () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))

    renderModal({ summary, filename: 'backup.json' })

    const preview = screen.getByLabelText('Resumo do backup importado')
    expect(preview).toHaveTextContent('Arquivo:')
    expect(preview).toHaveTextContent('backup.json')
    expect(preview).toHaveTextContent('Gerado em:')
    // Expectativa derivada por pipeline independente (Intl/ICU), válida em
    // qualquer fuso — ver doc de expectedGeradoEm acima.
    expect(preview).toHaveTextContent(expectedGeradoEm(EXPORTED_AT))
    // A versão do schema NÃO aparece na UI do modal: a validação de
    // compatibilidade fica no fluxo de leitura/importação.
    expect(preview).not.toHaveTextContent('Versão do schema')
    // Conteúdo: um item por linha, com a linha de Período (W > 0).
    expect(preview).toHaveTextContent('1 Fontes de Saldo')
    expect(preview).toHaveTextContent('1 Receitas')
    expect(preview).toHaveTextContent('1 Envelopes')
    expect(preview).toHaveTextContent('1 Movimentações')
    expect(preview).toHaveTextContent('Período: 09/12/2026 a 09/12/2026')
    // sampleData has no archived items -> no "Arquivados" line.
    expect(screen.queryByText(/Arquivados:/)).not.toBeInTheDocument()

    // Grelha chave-valor alinhada à esquerda: coluna de rótulo com largura
    // fixa (w-28 shrink-0, text-slate-500), coluna de valor text-left e
    // tokens de contagem em linha própria (block) e whitespace-nowrap (a
    // quebra nunca separa o número da unidade).
    expect(within(preview).getByText('Gerado em:')).toHaveClass(
      'w-28',
      'shrink-0',
      'text-slate-500',
    )
    expect(within(preview).getByText('1 Fontes de Saldo')).toHaveClass(
      'block',
      'whitespace-nowrap',
    )
    // O container dl tem space-y-1 (gap vertical entre linhas).
    const dl = preview.querySelector('dl')
    expect(dl).toHaveClass('space-y-1')
  })

  it('shows "Arquivados" only when archived items exist', () => {
    const summary = service.getRestoreSummary(
      summaryFrom({
        ...sampleData(),
        balanceSources: [
          {
            id: 'src-1',
            name: 'Carteira',
            initialBalance: 100_000,
            minimumBalance: 20_000,
            isArchived: false,
          },
          {
            id: 'src-2',
            name: 'Antiga',
            initialBalance: 50_000,
            minimumBalance: 10_000,
            isArchived: true,
          },
        ],
      }),
    )

    renderModal({ summary })

    expect(screen.getByText(/Arquivados:/)).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
  })

  it('shows the destructive warning banner', () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary })

    // The warning banner is the rose-colored div with the specific warning text
    expect(
      screen.getByText(
        'Esta operação substituirá todos os dados atuais do dispositivo. Para guardá-los, baixe o backup atual antes de confirmar.',
      ),
    ).toBeInTheDocument()
    // No error alert should be present
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('renders three action buttons: Cancelar, Baixar backup atual, Restaurar e substituir', () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary })

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Restaurar e substituir' }),
    ).toBeInTheDocument()
  })

  it('focuses the Cancel button on mount', () => {
    renderModal()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
  })

  it('calls onCancel when Cancelar is clicked', async () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary })

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('calls onCancel when Escape is pressed', async () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary })

    const user = userEvent.setup()
    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('calls onConfirm when Restaurar e substituir is clicked', async () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary })

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Restaurar e substituir' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('disables all buttons when isBusy is true', () => {
    const summary = service.getRestoreSummary(summaryFrom(sampleData()))
    renderModal({ summary, isBusy: true })

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Restaurar e substituir' }),
    ).toBeDisabled()
  })

  describe('download current backup (Baixar backup atual)', () => {
    it('downloads the current backup JSON with correct filename and content', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      renderModal({ summary })

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Baixar backup atual' }))

      await waitFor(() => expect(savedFiles).toHaveLength(1))
      expect(savedFiles[0]).toBeDefined()
      expect(savedFiles[0]!.suggestedName).toBe(
        `envelope-budget-backup-${isoDate()}.json`,
      )
      expect(savedFiles[0]!.mimeType).toBe('application/json')
      const file = JSON.parse(savedFiles[0]!.content)
      expect(file.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
      expect(file.balanceSources).toHaveLength(1)
      expect(file.transactions).toHaveLength(1)
    })

    it('shows loading label while downloading and prevents duplicate clicks', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      let resolveSave: (result: FileOperationResult) => void
      const pendingSave = new Promise<FileOperationResult>((resolve) => {
        resolveSave = resolve
      })

      renderModal({
        summary,
        backupFile: createBackupFilePortWithTracking(async () => pendingSave),
      })

      const user = userEvent.setup()
      const downloadBtn = screen.getByRole('button', {
        name: 'Baixar backup atual',
      })
      await user.click(downloadBtn)

      // Button shows loading label and is disabled
      expect(downloadBtn).toHaveTextContent('Baixando…')
      expect(downloadBtn).toBeDisabled()

      // Click again while loading - should not trigger another save
      await user.click(downloadBtn)

      // Resolve the save
      resolveSave!({ status: 'completed', delivery: 'confirmed' })
      await waitFor(() => expect(savedFiles).toHaveLength(1))

      // Button re-enabled with original label
      expect(
        screen.getByRole('button', { name: 'Baixar backup atual' }),
      ).not.toBeDisabled()
    })

    it('remains silent when exportJson download is cancelled', async () => {
      renderModal({
        summary: service.getRestoreSummary(summaryFrom(sampleData())),
        backupFile: createBackupFilePortWithTracking(async () => ({
          status: 'cancelled',
        })),
      })

      const user = userEvent.setup()
      await user.click(
        screen.getByRole('button', { name: 'Baixar backup atual' }),
      )

      await waitFor(() => expect(savedFiles).toHaveLength(1))
      // No success notice should appear
      expect(screen.queryByText('Backup JSON exportado.')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      // onDownloadSuccess should not be called for cancelled
      expect(onDownloadSuccess).not.toHaveBeenCalled()
    })

    it('calls onDownloadSuccess with the confirmed result when the download succeeds', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      renderModal({ summary })

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Baixar backup atual' }))

      await waitFor(() => expect(savedFiles).toHaveLength(1))
      await waitFor(() => expect(onDownloadSuccess).toHaveBeenCalledTimes(1))
      expect(onDownloadSuccess).toHaveBeenCalledWith({
        status: 'completed',
        delivery: 'confirmed',
      })
    })

    it('calls onDownloadSuccess with the unconfirmed result on anchor fallback', async () => {
      renderModal({
        summary: service.getRestoreSummary(summaryFrom(sampleData())),
        backupFile: createBackupFilePortWithTracking(async () => ({
          status: 'completed',
          delivery: 'unconfirmed',
        })),
      })

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Baixar backup atual' }))

      await waitFor(() => expect(savedFiles).toHaveLength(1))
      await waitFor(() => expect(onDownloadSuccess).toHaveBeenCalledTimes(1))
      expect(onDownloadSuccess).toHaveBeenCalledWith({
        status: 'completed',
        delivery: 'unconfirmed',
      })
    })

    it('does not call onDownloadSuccess when the download fails', async () => {
      renderModal({
        summary: service.getRestoreSummary(summaryFrom(sampleData())),
        backupFile: createBackupFilePortWithTracking(async () => {
          throw new Error('Falha de I/O')
        }),
      })

      const user = userEvent.setup()
      await user.click(
        screen.getByRole('button', { name: 'Baixar backup atual' }),
      )

      await waitFor(() => expect(savedFiles).toHaveLength(1))
      expect(onDownloadSuccess).not.toHaveBeenCalled()
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /Falha de I\/O/,
      )
    })

    it('shows error alert for operational errors (not cancellation)', async () => {
      renderModal({
        summary: service.getRestoreSummary(summaryFrom(sampleData())),
        backupFile: createBackupFilePortWithTracking(async () => {
          throw new Error('Sem permissão de escrita')
        }),
      })

      const user = userEvent.setup()
      await user.click(
        screen.getByRole('button', { name: 'Baixar backup atual' }),
      )

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /Sem permissão de escrita/,
      )
    })
  })

  describe('keyboard focus trap (Tab/Shift+Tab)', () => {
    it('cycles focus from last to first on Shift+Tab', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      renderModal({ summary })

      const user = userEvent.setup()
      const cancelBtn = screen.getByRole('button', { name: 'Cancelar' })
      const downloadBtn = screen.getByRole('button', {
        name: 'Baixar backup atual',
      })
      const confirmBtn = screen.getByRole('button', {
        name: 'Restaurar e substituir',
      })

      // Focus starts on Cancel
      expect(cancelBtn).toHaveFocus()

      // Shift+Tab from first -> last
      await user.keyboard('{Shift>}{Tab}{/Shift}')
      expect(confirmBtn).toHaveFocus()

      // Shift+Tab from last -> middle
      await user.keyboard('{Shift>}{Tab}{/Shift}')
      expect(downloadBtn).toHaveFocus()

      // Shift+Tab from middle -> first
      await user.keyboard('{Shift>}{Tab}{/Shift}')
      expect(cancelBtn).toHaveFocus()
    })

    it('cycles focus from first to last on Tab', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      renderModal({ summary })

      const user = userEvent.setup()
      const cancelBtn = screen.getByRole('button', { name: 'Cancelar' })
      const downloadBtn = screen.getByRole('button', {
        name: 'Baixar backup atual',
      })
      const confirmBtn = screen.getByRole('button', {
        name: 'Restaurar e substituir',
      })

      // Focus starts on Cancel
      expect(cancelBtn).toHaveFocus()

      // Tab from first -> middle
      await user.keyboard('{Tab}')
      expect(downloadBtn).toHaveFocus()

      // Tab from middle -> last
      await user.keyboard('{Tab}')
      expect(confirmBtn).toHaveFocus()

      // Tab from last -> first
      await user.keyboard('{Tab}')
      expect(cancelBtn).toHaveFocus()
    })
  })

  describe('backdrop click closes modal', () => {
    it('calls onCancel when backdrop is clicked', async () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))
      renderModal({ summary })

      // Backdrop is the sibling button with absolute inset-0 inside the testId container
      const backdrop = screen.getByTestId('modal-backdrop')
      const backdropButton = within(backdrop).getByRole('button', {
        name: 'Fechar modal de confirmação de restauração',
      })
      await userEvent.setup().click(backdropButton)

      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })
})
