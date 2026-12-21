import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import type { ReferenceKind } from './referenceKind'
import { movementDescriptionText } from './movementText'

/** The rótulo of a Movimentação: Entrada / Saída / Transferência. */
export function movementTypeLabel(type: FinancialTransaction['type']): string {
  if (type === 'INCOME') return 'Entrada'
  if (type === 'EXPENSE') return 'Saída'
  return 'Transferência'
}

export interface MovementReference {
  /** FNT / REC / ENV — which kind of reference the Movimentação carries. */
  label: ReferenceKind | ''
  name: string
}

export interface MovementReferenceOptions {
  /**
   * Full lists, archived included: a reference archived after the fact
   * still names the Movimentação — the intent the load comments already
   * state, now guaranteed in one place instead of per page.
   */
  sources: readonly BalanceSource[]
  envelopes: readonly ExpenseEnvelope[]
  categories: readonly IncomeCategory[]
}

/**
 * Resolves the reference of a Movimentação: a Receita resolves to REC, an
 * Envelope to ENV and a Transferência to the destination Fonte. Built once
 * per table render, so row lookups are map reads instead of scans.
 */
export function referenceResolver(
  options: MovementReferenceOptions,
): (movement: FinancialTransaction) => MovementReference {
  const sourceNames = new Map(
    options.sources.map((source) => [source.id, source.name]),
  )
  const categoryNames = new Map(
    options.categories.map((category) => [category.id, category.name]),
  )
  const envelopeNames = new Map(
    options.envelopes.map((envelope) => [envelope.id, envelope.name]),
  )

  return (movement) => {
    if (movement.incomeCategoryId !== undefined) {
      return {
        label: 'REC',
        name: categoryNames.get(movement.incomeCategoryId) ?? '',
      }
    }
    if (movement.envelopeId !== undefined) {
      return {
        label: 'ENV',
        name: envelopeNames.get(movement.envelopeId) ?? '',
      }
    }
    if (movement.type === 'TRANSFER') {
      const destinationSourceId = movement.destinationSourceId ?? ''
      return {
        label: 'FNT',
        name: sourceNames.get(destinationSourceId) ?? destinationSourceId,
      }
    }
    return { label: '', name: '' }
  }
}

/** Date ascending; among same-day movements, the one recorded first. */
export function movementDateComparator(
  a: FinancialTransaction,
  b: FinancialTransaction,
): number {
  const dateComparison = a.date.localeCompare(b.date)
  if (dateComparison !== 0) return dateComparison
  return (a.createdAt ?? 0) - (b.createdAt ?? 0)
}

export function movementDescriptionComparator(
  a: FinancialTransaction,
  b: FinancialTransaction,
): number {
  return movementDescriptionText(a.description).localeCompare(
    movementDescriptionText(b.description),
    'pt-BR',
  )
}

export function movementTypeComparator(
  a: FinancialTransaction,
  b: FinancialTransaction,
): number {
  return movementTypeLabel(a.type).localeCompare(
    movementTypeLabel(b.type),
    'pt-BR',
  )
}

export function movementAmountComparator(
  a: FinancialTransaction,
  b: FinancialTransaction,
): number {
  return a.amount - b.amount
}

/** Orders movements by the name of their resolved reference. */
export function movementReferenceComparator(
  resolve: (movement: FinancialTransaction) => MovementReference,
): (a: FinancialTransaction, b: FinancialTransaction) => number {
  return (a, b) => resolve(a).name.localeCompare(resolve(b).name, 'pt-BR')
}

/** Labels and placeholders of the reference field in the inline editor. */
export const REFERENCE_FIELD_LABELS: Record<
  FinancialTransaction['type'],
  string
> = {
  INCOME: 'Receita',
  EXPENSE: 'Envelope',
  TRANSFER: 'Fonte de saldo (destino)',
}

export const REFERENCE_FIELD_PLACEHOLDERS: Record<
  FinancialTransaction['type'],
  string
> = {
  INCOME: 'Selecione a Receita',
  EXPENSE: 'Selecione o Envelope',
  TRANSFER: 'Selecione a fonte de saldo (destino)',
}
