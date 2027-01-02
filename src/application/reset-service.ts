import { BackupError } from './errors'
import { ResetError } from './errors'
import type { BackupFilePort } from '../runtime/ports'
import type { BackupService } from './backup-service'
import type {
  ResetCounts,
  ResetImpact,
  ResetRepository,
  ResetScope,
  ResetWarningSegment,
} from './ports'

/**
 * Human labels for Reset scopes (used in modal and tests).
 */
export const RESET_SCOPE_LABELS: Record<ResetScope, string> = {
  general: 'Geral',
  envelopes: 'Envelopes',
  incomeCategories: 'Categorias de Receita',
  periodPlanning: 'Planejamento por Período',
  movements: 'Movimentações',
}

function plain(text: string): ResetWarningSegment {
  return { text, emphasis: false }
}

function strong(text: string): ResetWarningSegment {
  return { text, emphasis: true }
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * Seam A: application service for granular Reset (ADR-0022).
 * Owns scope logic, impact counts, and safeguards; delegates the atomic
 * wipe to ResetRepository (Seam C). Multi-runtime: identical in web and Tauri.
 */
export class ResetService {
  constructor(
    private readonly resetRepository: ResetRepository,
    private readonly backupService: BackupService,
  ) {}

  /**
   * Preview the impact of a Reset for the given scope.
   * Returns direct + cascade counts and a warning message.
   * Read-only — no mutation.
   */
  async preview(scope: ResetScope): Promise<ResetImpact> {
    const counts = await this.resetRepository.countScope(scope)
    const warningSegments = this.buildWarningSegments(scope, counts)
    const warning = warningSegments.map((segment) => segment.text).join('')
    return { scope, counts, warning, warningSegments }
  }

  /**
   * Execute the Reset for the given scope.
   * Atomic wipe in a single transaction (via ResetRepository).
   * Throws ResetError on operational failure — never returns false success.
   */
  async execute(scope: ResetScope): Promise<void> {
    try {
      await this.resetRepository.wipeScope(scope)
    } catch (error) {
      if (error instanceof ResetError) {
        throw error
      }
      const detail = error instanceof Error ? error.message : String(error)
      throw new ResetError(`Não foi possível executar o Reset: ${detail}`)
    }
  }

  /**
   * Optional safeguard: export a backup JSON via BackupFilePort before Reset.
   * Non-blocking — caller decides whether to await or fire-and-forget.
   * Returns the FileOperationResult so UI can surface the honest delivery status.
   */
  async exportBackupBeforeReset(
    backupFilePort: BackupFilePort,
  ): Promise<
    | { status: 'completed'; delivery: 'confirmed' | 'unconfirmed' }
    | { status: 'cancelled' }
  > {
    try {
      const json = await this.backupService.exportJson()
      const result = await backupFilePort.saveTextFile({
        suggestedName: `envelope-budget-backup-${new Date().toISOString().split('T')[0]}.json`,
        content: json,
        mimeType: 'application/json',
      })
      return result
    } catch (error) {
      if (error instanceof BackupError) {
        throw error
      }
      const detail = error instanceof Error ? error.message : String(error)
      throw new BackupError(`Não foi possível exportar o backup: ${detail}`)
    }
  }

  private buildWarningSegments(
    scope: ResetScope,
    counts: ResetCounts,
  ): ResetWarningSegment[] {
    const label = RESET_SCOPE_LABELS[scope]
    const segments: ResetWarningSegment[] = []

    if (scope === 'general') {
      segments.push(
        plain('Esta operação apagará '),
        strong('todos os dados'),
        plain(
          ' do aplicativo, incluindo Fontes de Saldo, Receitas, Envelopes, Movimentações e ',
        ),
        strong('Notas da Toolbox'),
        plain(', devolvendo ao estado de fábrica.'),
      )
    } else if (scope === 'envelopes' || scope === 'incomeCategories') {
      const article = scope === 'envelopes' ? 'todos os' : 'todas as'
      segments.push(
        plain('Esta operação apagará '),
        strong(`${article} ${label}`),
      )
      if (counts.cascade > 0) {
        segments.push(
          plain(' e '),
          strong(
            plural(
              counts.cascade,
              'Movimentação vinculada',
              'Movimentações vinculadas',
            ),
          ),
          plain(' em cascata.'),
        )
      } else {
        segments.push(plain('.'))
      }
    } else if (scope === 'periodPlanning') {
      segments.push(
        plain('Esta operação zerará o '),
        strong('Valor Previsto'),
        plain(' de todas as Receitas e Envelopes'),
      )
      if (counts.direct > 0) {
        segments.push(
          plain(
            ` (${plural(counts.direct, 'entidade com valor previsto', 'entidades com valor previsto')}).`,
          ),
        )
      } else {
        segments.push(plain('.'))
      }
      segments.push(
        plain(' As próprias Receitas e Envelopes '),
        strong('não serão apagadas'),
        plain('. Movimentações '),
        strong('não são afetadas'),
        plain('.'),
      )
    } else if (scope === 'movements') {
      segments.push(
        plain('Esta operação apagará '),
        strong(`todas as ${label}`),
        plain(` (${counts.direct}). Fontes de Saldo, Receitas e Envelopes `),
        strong('não'),
        plain(' são afetados.'),
      )
    }

    segments.push(plain(' '), strong('A ação não poderá ser desfeita.'))
    return segments
  }
}
