import type { BackupData } from './backup-service'
import { BackupError } from './errors'
import { ResetError } from './errors'
import type { BackupFilePort } from '../runtime/ports'
import type { BackupService } from './backup-service'
import type { ResetCounts, ResetImpact, ResetRepository, ResetScope } from './ports'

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
    const warning = this.buildWarning(scope, counts)
    return { scope, counts, warning }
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

  private buildWarning(scope: ResetScope, counts: ResetCounts): string {
    const label = RESET_SCOPE_LABELS[scope]
    const parts: string[] = []

    if (scope === 'general') {
      parts.push('Esta operação apagará **todos os dados** do aplicativo,')
      parts.push('incluindo Fontes de Saldo, Receitas, Envelopes, Movimentações')
      parts.push('e **Notas da Toolbox**, devolvendo ao estado de fábrica.')
    } else if (scope === 'envelopes') {
      parts.push(`Esta operação apagará **todos os ${label}**`)
      if (counts.cascade > 0) {
        parts.push(
          `e **${counts.cascade} Movimentação(ões) vinculada(s)** em cascata.`,
        )
      } else {
        parts.push('.')
      }
    } else if (scope === 'incomeCategories') {
      parts.push(`Esta operação apagará **todas as ${label}**`)
      if (counts.cascade > 0) {
        parts.push(
          `e **${counts.cascade} Movimentação(ões) vinculada(s)** em cascata.`,
        )
      } else {
        parts.push('.')
      }
    } else if (scope === 'periodPlanning') {
      parts.push(
        `Esta operação zerará o **Valor Previsto** de todas as Receitas e Envelopes`
          + ` (${counts.direct} entidade(s) com valor ≠ 0).`,
      )
      parts.push('As próprias Receitas e Envelopes **não** serão apagadas.')
      parts.push('Movimentações **não** são afetadas.')
    } else if (scope === 'movements') {
      parts.push(`Esta operação apagará **todas as ${label}** (${counts.direct}).`)
      parts.push('Fontes de Saldo, Receitas e Envelopes **não** são afetados.')
    }

    parts.push('')
    parts.push('**A ação não poderá ser desfeita.**')
    return parts.join('\n')
  }
}