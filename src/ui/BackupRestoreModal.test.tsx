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
import { InMemoryBackupRepository } from '../test/in-memory-repositories'
import {
  DownloadCancelledError,
  type DownloadMethod,
  type DownloadOptions,
} from './download'
import { BackupRestoreModal } from './BackupRestoreModal'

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
      summary: RestoreSummary
      filename: string
    }> = {},
  ) {
    return render(
      <BackupRestoreModal
        service={service}
        download={async (options) => {
          downloads.push(options)
        }}
        isOpen={props.isOpen ?? true}
        isBusy={props.isBusy ?? false}
        summary={props.summary}
        filename={props.filename}
        onCancel={onCancel}
        onConfirm={onConfirm}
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
    // fixa (w-36 shrink-0, text-slate-500), coluna de valor text-left e
    // tokens de contagem em linha própria (block) e whitespace-nowrap (a
    // quebra nunca separa contagem de unidade, ex. "12" / "Envelopes").
    const geradoLabel = screen.getByText('Gerado em:')
    expect(geradoLabel).toHaveClass('w-28', 'shrink-0', 'text-slate-500')
    expect(geradoLabel.closest('div')!.querySelector('dd')).toHaveClass(
      'text-left',
    )
    expect(screen.getByText('1 Envelopes')).toHaveClass(
      'block',
      'whitespace-nowrap',
    )
    expect(screen.getByText('1 Movimentações')).toHaveClass(
      'block',
      'whitespace-nowrap',
    )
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

  it('T5: hierarquia de botões e Cancelar ghost (sem borda)', () => {
    renderModal()

    const dialog = screen.getByRole('dialog')
    const buttons = within(dialog).getAllByRole('button')
    // Ordem: Cancelar → Baixar backup atual → Restaurar e substituir.
    expect(buttons[0]).toHaveTextContent('Cancelar')
    expect(buttons[1]).toHaveTextContent('Baixar backup atual')
    expect(buttons[2]).toHaveTextContent('Restaurar e substituir')
    // Cancelar é ghost: sem classe de borda; texto e hover neutros (D7).
    expect(buttons[0]!.className).not.toContain('border')
    expect(buttons[0]).toHaveClass('text-slate-600', 'hover:bg-slate-100')
    // Baixar backup atual permanece outline slate; Restaurar e substituir
    // permanece sólido rose-600 sem borda.
    expect(buttons[1]).toHaveClass('border-slate-300')
    expect(buttons[2]).toHaveClass('bg-rose-600')
    expect(buttons[2]!.className).not.toContain('border')
    // Rodapé: cada botão do rodapé carrega whitespace-nowrap, para que a
    // quebra em telas estreitas nunca divida o rótulo de um botão.
    expect(buttons[0]).toHaveClass('whitespace-nowrap')
    expect(buttons[1]).toHaveClass('whitespace-nowrap')
    expect(buttons[2]).toHaveClass('whitespace-nowrap')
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
        download={async (options) => {
          downloads.push(options)
        }}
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
        download={async (options) => {
          downloads.push(options)
        }}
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

  it('remains silent when exportJson download is cancelled', async () => {
    const user = userEvent.setup()
    const service = {
      exportJson: vi.fn().mockResolvedValue('{}'),
    } as unknown as BackupService
    const onDownloadSuccess = vi.fn<(method: DownloadMethod) => void>()

    render(
      <BackupRestoreModal
        service={service}
        download={async () => {
          throw new DownloadCancelledError()
        }}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
        onDownloadSuccess={onDownloadSuccess}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(screen.queryByRole('alert')).toBeNull()
    expect(downloads).toHaveLength(0)
    expect(onDownloadSuccess).not.toHaveBeenCalled()
  })

  it('calls onDownloadSuccess with "picker" when the download uses the picker', async () => {
    const user = userEvent.setup()
    const service = {
      exportJson: vi.fn().mockResolvedValue('{}'),
    } as unknown as BackupService
    const onDownloadSuccess = vi.fn<(method: DownloadMethod) => void>()

    render(
      <BackupRestoreModal
        service={service}
        download={async (): Promise<DownloadMethod> => 'picker'}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
        onDownloadSuccess={onDownloadSuccess}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(onDownloadSuccess).toHaveBeenCalledWith('picker')
  })

  it('calls onDownloadSuccess with "anchor" when the download falls back to the anchor', async () => {
    const user = userEvent.setup()
    const service = {
      exportJson: vi.fn().mockResolvedValue('{}'),
    } as unknown as BackupService
    const onDownloadSuccess = vi.fn<(method: DownloadMethod) => void>()

    render(
      <BackupRestoreModal
        service={service}
        download={async (): Promise<DownloadMethod> => 'anchor'}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
        onDownloadSuccess={onDownloadSuccess}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(onDownloadSuccess).toHaveBeenCalledWith('anchor')
  })

  it('does not call onDownloadSuccess when the download fails', async () => {
    const user = userEvent.setup()
    const service = {
      exportJson: vi.fn().mockResolvedValue('{}'),
    } as unknown as BackupService
    const onDownloadSuccess = vi.fn<(method: DownloadMethod) => void>()

    render(
      <BackupRestoreModal
        service={service}
        download={async () => {
          throw new Error('disco cheio')
        }}
        isOpen={true}
        isBusy={false}
        onCancel={vi.fn<() => void>()}
        onConfirm={vi.fn<() => void>()}
        onDownloadSuccess={onDownloadSuccess}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/disco cheio/)
    expect(onDownloadSuccess).not.toHaveBeenCalled()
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

    // O backdrop é o botão irmão posicionado atrás do diálogo
    // (absolute inset-0) — clicar nele cancela sem efeitos colaterais.
    await user.click(
      screen.getByRole('button', {
        name: 'Fechar modal de confirmação de restauração',
      }),
    )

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
    expect(
      screen.getByRole('button', { name: 'Baixar backup atual' }),
    ).toHaveFocus()

    await user.tab()
    expect(
      screen.getByRole('button', { name: 'Restaurar e substituir' }),
    ).toHaveFocus()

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
    expect(
      screen.getByRole('button', { name: 'Restaurar e substituir' }),
    ).toHaveFocus()
  })

  describe('UI/UX (T1, T2, T4)', () => {
    it('T1: lead em linhas separadas e sem o texto antigo (TODOS)', () => {
      renderModal()

      expect(
        screen.getByText(
          'Esta operação substituirá todos os dados atuais do dispositivo pelos dados contidos no arquivo.',
        ),
      ).toBeInTheDocument()
      expect(
        screen.getByText('A ação não poderá ser desfeita.'),
      ).toBeInTheDocument()
      // The old phrasing ("Importar o backup substituirá TODOS…") is gone.
      expect(screen.queryByText(/TODOS/)).not.toBeInTheDocument()
    })

    it('T2: banner de escape hatch presente sempre que há resumo (mesmo sem arquivados)', () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))

      renderModal({ summary, filename: 'backup.json' })

      const banner = screen.getByText(
        'Esta operação substituirá todos os dados atuais do dispositivo. Para guardá-los, baixe o backup atual antes de confirmar.',
      )
      expect(banner).toBeInTheDocument()
      // Largura total do container interno do modal: o banner é filho direto
      // do diálogo, NÃO recuado dentro da caixa slate do resumo. Tom rose
      // suave com texto centralizado e respiro (px-4/py-3).
      expect(banner.closest('section')).toBeNull()
      expect(banner.parentElement).toHaveAttribute('role', 'dialog')
      expect(banner).toHaveClass('text-center')
    })

    it('T4: "Arquivados: N" ausente quando o total é zero', () => {
      const summary = service.getRestoreSummary(summaryFrom(sampleData()))

      renderModal({ summary, filename: 'backup.json' })

      expect(screen.queryByText(/Arquivados:/)).not.toBeInTheDocument()
    })

    it('T4: "Arquivados: N" presente com o total quando há itens arquivados', () => {
      const data: BackupData = {
        ...sampleData(),
        incomeCategories: [
          {
            id: 'cat-1',
            name: 'Salário',
            plannedAmount: 300_000,
            isArchived: false,
          },
          {
            id: 'cat-2',
            name: 'Freelance',
            plannedAmount: 50_000,
            isArchived: true,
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
          {
            id: 'tx-2',
            date: '2026-12-08',
            description: 'Antiga',
            type: 'EXPENSE',
            amount: 10_000,
            sourceId: 'src-1',
            envelopeId: 'env-1',
            isArchived: true,
          },
        ],
      }
      const summary = service.getRestoreSummary(summaryFrom(data))

      renderModal({ summary, filename: 'backup.json' })

      // 1 arquivada em incomeCategories + 1 arquivada em transactions = 2,
      // como dt/dd dentro do dl (dt "Arquivados:", dd com o total).
      const archivedRow = screen.getByText('Arquivados:').closest('div')!
      expect(archivedRow).toHaveTextContent('2')
      // O destaque discreto fica apenas no valor da linha Arquivados.
      expect(within(archivedRow).getByText('2')).toHaveClass(
        'font-medium',
        'text-amber-700',
      )
      // O banner rose do escape hatch é incondicional sempre que há resumo.
      expect(
        screen.getByText(
          'Esta operação substituirá todos os dados atuais do dispositivo. Para guardá-los, baixe o backup atual antes de confirmar.',
        ),
      ).toBeInTheDocument()
    })

    it('T4: "0 Movimentações" sem intervalo quando não há movimentações', () => {
      const empty: BackupData = {
        balanceSources: [],
        incomeCategories: [],
        expenseEnvelopes: [],
        transactions: [],
      }
      const summary = service.getRestoreSummary(summaryFrom(empty))

      renderModal({ summary, filename: 'backup.json' })

      const preview = screen.getByLabelText('Resumo do backup importado')
      expect(preview).toHaveTextContent('0 Movimentações')
      // Sem movimentações: a linha de Período é omitida.
      expect(preview).not.toHaveTextContent('Período:')
      expect(preview).not.toHaveTextContent('(de ')
      expect(preview).not.toHaveTextContent('Arquivados:')
    })
  })

  it('tema escuro: overlay, painel e botão destrutivo com tokens escuros', () => {
    renderModal()

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveClass(
      'dark:bg-[#111827]',
      'dark:border',
      'dark:border-[#334155]',
    )
    expect(dialog.parentElement).toHaveClass(
      'bg-slate-900/50',
      'dark:bg-[#0B1120]/80',
    )

    const buttons = within(dialog).getAllByRole('button')
    expect(buttons[2]).toHaveTextContent('Restaurar e substituir')
    expect(buttons[2]).toHaveClass(
      'bg-rose-600',
      'dark:bg-[#FB7185]',
      'dark:text-[#0B1120]',
      'dark:hover:bg-[#FDA4AF]',
    )
  })
})
